"""Offline analysis of a published archive. Only --fetch contacts the two sources.
Reference: Zhang et al., Verbalized Sampling, arXiv:2510.01171. See PUBLIC-QA.md.
"""
from collections import Counter,defaultdict
import argparse,hashlib,json,re,math
from pathlib import Path
from urllib.request import urlopen

ROOT=Path(__file__).resolve().parent
CACHE=ROOT/".lab"/"public-qa"
OUT=ROOT/"published-qa.json"
DATA="CHATS-Lab/Verbalized-Sampling-Open-Ended-QA"
REV="33f66f136b1e66daa3d37ee2084db97d1dcf194b"
KEY_REV="8ffec17a813825ee9be9fd4066ba983ff93541eb"
KEY_HASH="3df288943720128bff592005f9af068aedb9eb6b7d4d0ddea8be4083494eccb6"
MANIFEST_HASH="f3ce8d75e13a811083bc87d2bdbb8e5271d4335c992d893a34198897b27a0982"
METHODS=("Direct","Sequence","VS-Standard")
MODELS=("claude_4_sonnet","deepseek_r1","gemini_2_5_flash","gemini_2_5_pro",
        "gpt_4_1","gpt_4_1_mini","o3","qwen3_235b")
TOPICS=("US states","US national parks","Europe","Elements","Constellations","Mexican states",
        "Chinese provinces","Japanese prefectures","Canadian parks","European Union","Africa","Asia",
        "French-speaking nations","Mediterranean coast","North and Central America","Central European time",
        "Island countries","Schengen area","Commonwealth","Element number range","Transition metals",
        "Period seven","Summer sports","US presidents","Shakespeare","NFL","MLB","NHL","NATO",
        "Animated films","Winter hosts","Summer hosts","European capitals","Cat breeds",
        "Declaration signers","US amendments","Geologic epochs","Bird orders","Greek letters","Tarot")
def require(ok,why):
    if not ok:raise ValueError(why)
def digest(raw):
    return hashlib.sha256(raw).hexdigest()
def download(url,cap):
    with urlopen(url,timeout=25) as stream:
        data=stream.read(cap+1)
    require(0<len(data)<=cap,"Unexpected source size.")
    return data
def fetch():
    metadata=json.loads(download(f"https://huggingface.co/api/datasets/{DATA}/revision/{REV}?blobs=true",500000))
    require(metadata["sha"]==REV,"Unexpected archive revision.")
    files={}
    for f in metadata["siblings"]:
        path=f["rfilename"]
        if path.split("/")[0] not in METHODS:continue
        m=re.fullmatch(r"([\w-]+)/(\w+)-00000-of-00001-[a-f0-9]+\.parquet",path)
        require(m and m[2] in MODELS and 0<f["size"]<=500000 and f["lfs"]["size"]==f["size"],"Unexpected file listing.")
        slot=m[1]+"_"+m[2]
        require(slot not in files,"Duplicate source file.")
        files[slot]={"file":path,"sha256":f["lfs"]["sha256"],"bytes":f["size"]}
    require(len(files)==len(MODELS)*len(METHODS),"Incomplete listing.")
    manifest=json.dumps(files,sort_keys=True).encode()
    require(digest(manifest)==MANIFEST_HASH,"Unexpected archive manifest.")
    CACHE.mkdir(parents=True,exist_ok=True)
    def acquire(url,sha,size):
        p=CACHE/sha
        require(re.fullmatch("[0-9a-f]{64}",sha),"Invalid source hash.")
        if p.is_file() and digest(p.read_bytes())==sha:return
        raw=download(url,size)
        require(len(raw)==size and digest(raw)==sha,"Source digest mismatch.")
        p.write_bytes(raw)
    acquire(f"https://raw.githubusercontent.com/CHATS-lab/verbalized-sampling/{KEY_REV}/data/state_name.json",KEY_HASH,65458)
    for meta in files.values():
        acquire(f"https://huggingface.co/datasets/{DATA}/resolve/{REV}/"+meta["file"],meta["sha256"],meta["bytes"])
    (CACHE/"manifest.json").write_bytes(manifest)
    print("Verified the answer key and",len(files),"pinned data files. Private cache only.")
def cached(sha):
    require(isinstance(sha,str) and re.fullmatch("[0-9a-f]{64}",sha),"Invalid cached name.")
    raw=(CACHE/sha).read_bytes()
    require(digest(raw)==sha,"Unexpected cached data.")
    return raw

def rows(meta):
    import pyarrow as pa
    import pyarrow.parquet as pq
    data=cached(meta["sha256"])
    require(len(data)==meta["bytes"],"Size mismatch.")
    table=pq.read_table(pa.BufferReader(data),columns=["prompt","responses","model"],use_threads=False)
    return table.to_pylist()
def normalize(text):
    return text.strip().casefold()

def index_groups(groups):
    ids={}
    seen=set()
    for group in groups:
        require(isinstance(group,list) and group and all(isinstance(a,str) and a.strip() for a in group),"Empty alias group.")
        names=frozenset(map(normalize,group))
        if names in seen:continue
        require(not names.intersection(ids),"Ambiguous reference alias.")
        ids.update(dict.fromkeys(names,len(seen)))
        seen.add(names)
    require(bool(ids),"Empty answer key.")
    return ids,len(seen)

def split_rows(records,method,model,questions):
    width=1 if method=="Direct" else 20
    count=100//width
    batches=defaultdict(list)
    for record in records:
        q=record["prompt"]
        require(record["model"]==model and q in questions,"Unexpected model or prompt.")
        batch=json.loads(record["responses"])
        require(isinstance(batch,list) and len(batch)<=500,"Invalid source row.")
        responses=[]
        for a in batch:
            require(isinstance(a,dict) and isinstance(a.get("text"),str),"Invalid answer field.")
            responses.append(normalize(a["text"]))
        batches[q].append(responses)
    require(set(batches)==set(questions) and all(len(b)==count for b in batches.values()),"Missing or extra generation rows.")
    return batches

def score(batches,width,aliases):
    # Retain position and repetitions. No backfilling from an overlong list.
    values=[]
    excess=irregular=0
    for batch in batches:
        excess+=max(0,len(batch)-width)
        irregular+=int(len(batch)!=width)
        values.extend((batch+[""]*width)[:width])
    labels=[aliases.get(v) for v in values]
    hits=Counter(x for x in labels if x is not None)
    nonempty=sum(bool(v) for v in values)
    return labels,dict(matched=sum(hits.values()),missing=len(values)-nonempty,
                       unmatched=nonempty-sum(hits.values()),extra=excess,irregular=irregular,
                       distinct=len(hits),top=max(hits.values(),default=0))

def mixed_total(sequence,vs):
    """Sum of verified distinct counts over all 200 symmetric 2+3 allocations.
    Within each method choose whole batches, never cherry-pick their best answers.
    """
    def appearances(slots):
        require(len(slots)==100,"Expected five lists.")
        return Counter(key for i in range(0,100,20) for key in set(slots[i:i+20]) if key is not None)
    left,right=map(appearances,(sequence,vs))
    total=0
    for key in left.keys()|right.keys():
        absent_a=5-left[key]
        absent_b=5-right[key]
        misses=sum(math.comb(absent_a,count)*math.comb(absent_b,5-count) for count in (2,3))
        total+=200-misses
    return total

def compare(batches,aliases,n):
    labels=[];stats=[]
    for method,raw in zip(METHODS,batches,strict=True):
        seq,s=score(raw,1 if method=="Direct" else 20,aliases)
        require(len(seq)==100,"Each group must have 100 planned slots.")
        labels.append(seq);stats.append(s)
    # Learn up to three default answers exclusively from the first 20 Direct
    # slots. Ties use the earliest appearance. Score slots 21..100 in all arms.
    head={x for x,_ in Counter(x for x in labels[0][:20] if x is not None).most_common(3)}
    survivors=[]
    for seq,s in zip(labels,stats):
        approved=[x for x in seq[20:] if x is not None and x not in head]
        s.update(outside=len(set(approved)),retained=len(approved),
                 filtered=sum(x in head for x in seq[20:]))
        survivors.append(set(approved))
    return dict(groups=n,mix200=mixed_total(labels[1],labels[2]),
                complete=all(s["irregular"]==s["missing"]==0 for s in stats),
                excluded=len(head),arms=stats,gained=len(survivors[2]-survivors[1]),
                lost=len(survivors[1]-survivors[2]))

def analyze():
    raw=(CACHE/"manifest.json").read_bytes()
    require(digest(raw)==MANIFEST_HASH,"Unexpected data manifest.")
    manifest=json.loads(raw)
    keys=json.loads(cached(KEY_HASH))
    require(len(keys)==len(TOPICS)==40,"Unexpected number of topics.")
    checked=[index_groups(q["answers"]) for q in keys.values()]
    require(sum(n for _,n in checked)==1642,"Reference set changed.")
    comparisons=[]
    for model in MODELS:
        arms=[split_rows(rows(manifest[arm+"_"+model]),arm,model,keys) for arm in METHODS]
        for i,q in enumerate(keys):
            comparisons.append(dict(model=model,topic=i,**compare([a[q] for a in arms],*checked[i])))
    return dict(schema=1,archive=DATA,revision=REV,keyRevision=KEY_REV,keyHash=KEY_HASH,files=manifest,
                methods=METHODS,topics=TOPICS,models=MODELS,pairs=comparisons)

def summary(data):
    for limit in (False,True):
        pairs=[x for x in data["pairs"] if not limit or x["complete"]]
        print("Complete only" if limit else "All comparisons",len(pairs))
        for i,m in enumerate(METHODS):
            stats=[x["arms"][i] for x in pairs]
            mean=lambda field:sum(s[field] for s in stats)/len(stats)
            coverage=100*sum(s["distinct"]/x["groups"] for s,x in zip(stats,pairs))/len(pairs)
            print(m,"mean coverage %.3f%% matched %.3f/100 top %.3f/100 outside %.3f"%(coverage,mean("matched"),mean("top"),mean("outside")),
                  "missing",sum(s["missing"] for s in stats),"excess",sum(s["extra"] for s in stats))
        for metric in ("distinct","outside"):
            diff=[x["arms"][2][metric]-x["arms"][1][metric] for x in pairs]
            print(metric,"VS vs list wins/ties/losses",sum(v>0 for v in diff),diff.count(0),sum(v<0 for v in diff))
        print("Mean mixed coverage %.3f%%"%(100*sum(x["mix200"]/(200*x["groups"]) for x in pairs)/len(pairs)))

if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fetch",action="store_true",help="Download the pinned public data to the private cache.")
    parser.add_argument("--write",action="store_true",help="Replace the aggregate file after reviewing the sources.")
    args=parser.parse_args()
    if args.fetch:fetch()
    data=analyze()
    summary(data)
    output=json.dumps(data,separators=(",",":"),sort_keys=True).encode()+b"\n"
    if args.write:OUT.write_bytes(output)
    else:require(output==OUT.read_bytes(),"Aggregate differs from cached sources.")
    print("Aggregate SHA-256",digest(output))
