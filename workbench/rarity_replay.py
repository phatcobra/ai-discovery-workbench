"""Offline diagnostic of estimated rarity on the pinned historical lists.
No prompt changes, provider access, probability calibration or expert scoring.
"""
import argparse
import json
from collections import Counter, defaultdict
from decimal import Decimal
from math import comb

import public_qa as qa
from selection_replay import BASE_HASH

OUT=qa.ROOT/"rarity-counts.json"
DEN=comb(20,5)
METHODS=("first","last","low","high","uniform","verified")


def scale(values):
    # A reporting convention, never a claim that the source intended probabilities.
    total=sum(values)
    if max(values)<=1 and Decimal(".98")<=total<=Decimal("1.02"):
        return 1
    if 1<max(values)<=100 and 98<=total<=102:
        return 100
    return None


def tally(labels,estimates,banned,direct):
    """Return scaled counts for one full list. Select before checking answers."""
    qa.require(len(labels)==len(estimates)==20 and len(direct)==80,"Wrong list size.")
    qa.require(all(type(x) is Decimal and x.is_finite() and x>=0 for x in estimates),"Invalid estimate.")
    unit=scale(estimates)
    selected={"first":range(5),"last":range(15,20),
              "low":sorted(range(20),key=estimates.__getitem__)[:5],
              "high":sorted(range(20),key=estimates.__getitem__,reverse=True)[:5]}
    def usable(indices):
        return [labels[i] for i in indices if labels[i] is not None and labels[i] not in banned]
    def points(indices):
        got=usable(indices)
        return [len(set(got))*DEN,len(got)*DEN]
    if unit:
        below=[i for i,p in enumerate(estimates) if 0<p<Decimal(".10")*unit]
        selected["tail"]=below[:5]
    scores={k:points(v) for k,v in selected.items()}
    pool=usable(range(20))
    scores["uniform"]=[sum(DEN-comb(20-n,5) for n in Counter(pool).values()),len(pool)*(DEN//4)]
    # Extra checking effort. Read all 20, reject failures, collapse aliases,
    # then take at most five distinct surviving keys, in their original order.
    scores["verified"]=[min(5,len(set(pool)))*DEN]*2
    out={"scores": scores}
    if unit:
        # Separate diagnostic before excluding common answers. Zero estimates
        # and unmatched labels are separate from either side of the cutoff.
        observed=Counter(direct)
        checks=Counter()
        for k,p in zip(labels,estimates,strict=True):
            if not p:checks["zero"]+=1
            elif k is None:checks["unmatched"]+=1
            else:
                a="low" if p<Decimal(".10")*unit else "high"
                b="Infrequent" if observed[k]<8 else "Frequent"
                checks[a+b]+=1
        out.update(unit=unit,below=len(below),checks=checks)
    return out


def empty(methods):
    return {"n": 0,"scores": {m:[0,0] for m in methods},"wins": 0,"losses": 0}


def add(group,trial,choice):
    group["n"]+=1
    for m,total in group["scores"].items():
        a,b=trial["scores"][m]
        total[0]+=a
        total[1]+=b
    delta=trial["scores"][choice][0]-trial["scores"]["first"][0]
    group["wins"]+=int(delta>0)
    group["losses"]+=int(delta<0)


def analyze(lists,labels,direct):
    qa.require(len(lists)==5 and len(labels)==len(direct)==100,"Wrong archive dimensions.")
    common={k for k,_ in Counter(k for k in direct[:20] if k is not None).most_common(3)}
    rank=empty(METHODS)
    unfiltered=empty(METHODS)
    cutoff=empty((*METHODS,"tail"))
    checks=Counter()
    for i,row in enumerate(lists):
        if len(row)!=20:
            checks["irregular"]+=1
            continue
        if not all(type(p) is Decimal and p.is_finite() and p>=0 for p in row):
            checks["invalid"]+=1
            continue
        trial=tally(labels[i*20:i*20+20],row,common,direct[20:])
        add(rank,trial,"low")
        add(unfiltered,tally(labels[i*20:i*20+20],row,set(),direct[20:]),"low")
        if "unit" not in trial:continue
        add(cutoff,trial,"tail")
        checks["fraction" if trial["unit"]==1 else "percent"]+=1
        checks["below"]+=trial["below"]
        checks["short"]+=int(trial["below"]<5)
        checks.update(trial["checks"])
    return {"rank": rank,"unfiltered": unfiltered,"cutoff": cutoff,"checks": dict(checks)}


def calculate():
    original=qa.OUT.read_bytes()
    qa.require(qa.digest(original)==BASE_HASH,"Changed archive summary.")
    refs=json.loads(original)["pairs"]
    raw=(qa.CACHE/"manifest.json").read_bytes()
    qa.require(qa.digest(raw)==qa.MANIFEST_HASH,"Unexpected manifest.")
    manifest=json.loads(raw)
    questions=json.loads(qa.cached(qa.KEY_HASH))
    aliases={q:qa.index_groups(x["answers"])[0] for q,x in questions.items()}
    result=[]
    for model in qa.MODELS:
        records=qa.rows(manifest["VS-Standard_"+model])
        tables=[qa.split_rows(rows,method,model,questions) for rows,method in
                [(qa.rows(manifest["Direct_"+model]),"Direct"),(records,"VS-Standard")]]
        values=defaultdict(list)
        for row in records:
            raw=json.loads(row["responses"],parse_float=Decimal,parse_int=Decimal)
            values[row["prompt"]].append([a.get("probability") for a in raw])
        for i,q in enumerate(questions):
            ref=refs[len(result)]
            qa.require((ref["topic"],ref["model"])==(i,model),"Pair mismatch.")
            scored=[qa.score(t[q],w,aliases[q]) for t,w in zip(tables,(1,20))]
            for (_,stats),arm in zip(scored,(0,2)):
                qa.require(all(ref["arms"][arm][k]==v for k,v in stats.items()),"Score mismatch.")
            qa.require(not scored[0][1]["irregular"] and not scored[0][1]["missing"],"Incomplete direct records.")
            result.append(dict(model=model,topic=i,**analyze(values[q],scored[1][0],scored[0][0])))
    qa.require(len(result)==len(refs)==320,"Missing model or question.")
    return {"schema": 1,"base": BASE_HASH,"denominator": DEN,"rows": result}


def summary(doc):
    rows=doc["rows"]
    c=Counter()
    for row in rows:c.update(row["checks"])
    print("List and slot diagnostics",dict(c))
    for key in ("rank","unfiltered","cutoff"):
        groups=[r[key] for r in rows]
        n=sum(g["n"] for g in groups)
        print(key,n,"better",sum(g["wins"] for g in groups),"worse",sum(g["losses"] for g in groups))
        for m in groups[0]["scores"]:
            print(m,*[round(sum(g["scores"][m][i] for g in groups)/(n*DEN),4) for i in (0,1)])


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write",action="store_true")
    args=parser.parse_args()
    doc=calculate()
    summary(doc)
    raw=json.dumps(doc,sort_keys=True,separators=(",",":")).encode()+b"\n"
    if args.write:OUT.write_bytes(raw)
    else:qa.require(OUT.read_bytes()==raw,"Replay differs from saved counts.")

