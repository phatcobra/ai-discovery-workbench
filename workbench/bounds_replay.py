"""Post-analysis comparison of numeric range queries and textual overlap."""
import argparse
import collections
import json
import subprocess
from edit_replay import ROOT,DATA,EXPECTED,CODES,anonymous,classify,sha,add,score,inc

SCRIPT = """
const {match}=require('./edit-bounds.js'),{compare}=require('./edit-pairs.js');
const data=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
const results=data.map(([[a,b],[x,y]])=>{
 const t=compare(a,b,x,y),v=match(a,b,x,y);
 for(const [p,q,r,s,f] of [[a,b,y,x,-1],[b,a,x,y,-1],[b,a,y,x,1]]){
    const u=match(p,q,r,s);
    if(u.hard!==f*v.hard||u.soft!==f*v.soft)throw Error('Swap invariant')
 }
 return [t.independent,t.simple,t.rich,v.hard,v.soft,v.reason]
});
process.stdout.write(JSON.stringify(results));
"""


def update(out,goal,answers):
    ind,simple,rich,hard,soft,reason=answers
    inc(out.setdefault("reason",{}),reason)
    for name,v in [("independent",ind),("simple",simple),("rich",rich),("hard",hard),("soft",soft),
                   ("hybrid",hard or rich),("fallback",soft or rich),("plain",hard or simple)]:
        add(out,name,goal*v)
    for v,name in [(hard,"hard"),(soft,"soft")]:
        if ind==simple==rich and ind:
            inc(out.setdefault(name+"Consensus",{}),score(goal*ind)+"_"+score(goal*v))
        inc(out.setdefault(name+"VsRich",{}),score(goal*rich)+"_"+score(goal*v))


def replay():
    if sha(DATA)!=EXPECTED:
        raise ValueError("Changed public file")
    out={"files":{k:sha(ROOT/k) for k in
                  ("edit-pairs.js","edit-bounds.js","bounds_replay.py","BOUNDS-PLAN.md","edit-study.json")}}
    groups=collections.defaultdict(list)
    for line in DATA.read_bytes().splitlines():
        x=json.loads(line)
        groups[x["case_id"]].append(x)
    eligible=[r for r in groups.values() if len(r)==4 and all(len(t)==2 for t in anonymous(r))]
    for start in range(0,len(eligible),4000):
        batch=eligible[start:start+4000]
        inputs=list(map(anonymous,batch))
        r=subprocess.run(["node","-e",SCRIPT],input=json.dumps(inputs).encode(),stdout=subprocess.PIPE,
                         cwd=ROOT,check=True,timeout=90)
        for g,(cs,es),val in zip(batch,inputs,json.loads(r.stdout),strict=True):
            labels={(z["claim"],z["evidence"]):CODES[z["label"]] for z in g}
            assert len(labels)==4
            goal,kind=classify([[labels[q,e] for e in es] for q in cs])
            d=out.setdefault(g[0]["revision_type"],{})
            if not goal:
                inc(d,"ambiguous")
                if val[3]:
                    inc(d,"forced")
                continue
            for k in ["all",kind]:
                update(d.setdefault(k,{}),goal,val)
    frozen=json.loads((ROOT/"edit-study.json").read_bytes())
    for part in ("real","synthetic"):
        for k in frozen[part]["paired"]:
            if k!="tie":
                for method in ["independent","simple","rich"]:
                    if out[part][k][method]!=frozen[part]["paired"][k][method]:
                        raise ValueError("Baseline mismatch")
    return out


if __name__=="__main__":
    cli=argparse.ArgumentParser()
    cli.add_argument("--record",action="store_true")
    args=cli.parse_args()
    out=replay()
    data=(json.dumps(out,sort_keys=True,separators=(",",":"))+"\n").encode()
    dest=ROOT/"bounds-study.json"
    if args.record:
        with dest.open("xb") as f:
            f.write(data)
    if dest.exists():
        assert dest.read_bytes()==data
        print("Matched",sha(dest))
    for k in ["real","synthetic"]:
        print(k,out[k]["all"])
