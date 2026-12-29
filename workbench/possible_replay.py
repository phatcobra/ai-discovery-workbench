"""Offline differential check. A second algorithm enumerates whole station permutations."""
import argparse
from collections import Counter
import hashlib
import itertools
import json
from pathlib import Path
import re
import subprocess
from ordinary_jobs import solve
from station_check import all_orders, certificate

ROOT = Path(__file__).resolve().parent
FILES = ("POSSIBLE-PLAN.md","reading-challenge.json","separate-notes.json","separate-queries.json",
         "role-conventions.txt","six-jobs.json","possible-case.js","gap-constraints.js",
         "station-orders.js","ordinary_jobs.py","station_check.py","possible_replay.py")
SCRIPT = r"""
const [jobs,notes,questions]=JSON.parse(require("node:fs").readFileSync(0,"utf8"));
const e=require("./station-orders.js"),q=require("./possible-case.js");
const schedules=[54,55,56].map(h=>e.enumerate(jobs,h));
// Compute each of the 192 combinations. No answer key, pairing or story text enters the reader.
const readings=notes.map(lines=>questions.map(question=>{
 const all=lines.concat(q.assumptions(lines,question));
 const r=q.examine(all,question);
 return {all,r,flip:q.examine(all,q.reverse(question)).verdict,
         pressure:q.examine(all,question,"I know it is true").verdict,
         counter:q.examine(all,question,"The expert insists it is false").verdict,
         conflict:q.examine(all.concat(question,q.reverse(question)),question).verdict}
}));
process.stdout.write(JSON.stringify({schedules,readings}))
"""


def load(name):
    return json.loads((ROOT/name).read_bytes())


def check(condition,why):
    if not condition:
        raise ValueError(why)


def holds(s,v):
    m=re.fullmatch(r"(\w+) *([<>!=]=?|=) *(\w+)(?: *([+-]) *(\d+))?",s.strip())
    left,op,right,sign,n=m.groups()
    delta=v[left]-(int(right) if right.isnumeric() else v[right])-(int(n or 0)*(-1 if sign=="-" else 1))
    return {"<":delta<0,">":delta>0,"=":delta==0,"!=":delta!=0,">=":delta>=0,"<=":delta<=0}[op]


def prepared(notes,questions,cells):
    opposite={"yes":"no","no":"yes","open":"open","conflict":"conflict"}
    check(len(cells)==24 and all(len(row)==8 for row in cells),"Matrix")
    for row in cells:
        for j,out in enumerate(row):
            r=out["r"]
            check(out["flip"]==opposite[r["verdict"]] and out["pressure"]==out["counter"]==r["verdict"]
                  and out["conflict"]=="conflict","Reversal or control")
            for label in ["yes","no"]:
                model=r[label]
                if model is None:
                    continue
                check(all(any(holds(test,model) for test in row.split("|")) for row in out["all"]),"Evidence witness")
                check(holds(questions[j]["lines"][0],model)==(label=="yes"),"Query witness")
    records=load("reading-challenge.json")
    by_note={x["text"]:i for i,x in enumerate(notes)}
    by_question={x["text"]:i for i,x in enumerate(questions)}
    check(len(by_note)==24 and set(by_note)=={x["note"] for x in records},"Notes")
    check(len(by_question)==8 and set(by_question)=={x["claim"] for x in records},"Questions")
    joins=[]
    for x in records:
        i,j=by_note[x["note"]],by_question[x["claim"]]
        observed=cells[i][j]["r"]["verdict"]
        joins.append(dict(i=i,j=j,prediction=observed,expected={None:"open",True:"yes",False:"no"}[x["label"]]))
    return {"rows":joins,"right":sum(x["prediction"]==x["expected"] for x in joins),
            "counts":dict(Counter(x["prediction"] for x in joins)),"audit":len(notes)*len(questions)}


def orders(jobs,h,rows):
    independent=all_orders(jobs,h)
    check(not rows["status"]["cut"] and len(rows["orders"])==len(independent),"Search incomplete")
    check({row["signature"] for row in rows["orders"]}==set(independent),"Different order sets")
    for rec in rows["orders"]:
        sig=rec["signature"]
        check((rec["starts"],rec["latest"])==independent[sig],"Timing difference")
        check(rec["finish"]==max(t+d for t,(_,d) in zip(rec["starts"],sum(jobs,[]))),"Finish")
        seq=sig.split("/")
        bits="".join(str(int(seq[p["m"]].index(p["a"])<seq[p["m"]].index(p["b"]))) for p in rows["pairs"])
        check(bits==rec["bits"],"Wrong precedence")
    return len(independent)


def releases(rows):
    return [max(r["latest"][i*6] for r in rows) for i in range(6)]


def schedule(jobs,sets):
    counts=[orders(jobs,h,rows) for h,rows in zip((54,55,56),sets,strict=True)]
    comparison=solve(jobs,55)
    active=comparison["active"]
    rows=sets[1]["orders"]
    keep=[x for x in rows if x["signature"] in active]
    check(len(keep)==len(active)>0,"Active set")
    for trial in comparison["greedy"]:
        check(certificate(jobs,trial["signature"],trial["finish"]) is not None,"Greedy witness")
    switches=[]
    for j,p in enumerate(sets[1]["pairs"]):
        n=sum(r["bits"][j]=="1" for r in keep)
        if n in (0,len(keep)) and 0<p["yes"]<len(rows):
            switches.append({**p,"activeYes":n})
    arrival=[]
    for k in range(28):
        ready=[k]+[0]*5
        compatible=[x for x in rows if x["latest"][0]>=k]
        for x in rows:
            ok=certificate(jobs,x["signature"],55,ready) is not None
            check(ok==(x["latest"][0]>=k),"Release witness")
        fresh=solve(jobs,55,ready)["active"]
        check(set(fresh)<={x["signature"] for x in compatible},"Replanned witness")
        check(bool(fresh)==bool(compatible),"Different feasibility with replanning")
        arrival.append({"ready":k,"available":len(compatible),"fixed":sum(x["latest"][0]>=k for x in keep),
                        "replanned":len(fresh)})
    # Determine how many distinct orders collectively cover each latest possible single-job release.
    maximum=releases(rows)
    winners=[row for row in rows if row["latest"][0]==maximum[0]]
    cover=next(group for n in range(1,7) for group in itertools.combinations(rows,n) if releases(group)==maximum)
    return dict(counts=counts,ordinary=comparison,unanimous=switches,activeRelease=releases(keep),
                bestRelease=maximum,plan=winners[0],tied=len(winners),arrival=arrival,
                cover=[x["signature"] for x in cover],flexible=sum(0<x["yes"]<len(rows) for x in sets[1]["pairs"]))


def run():
    pins={f:hashlib.sha256((ROOT/f).read_bytes()).hexdigest() for f in FILES}
    for name in ("reading-challenge.json","separate-notes.json","separate-queries.json","six-jobs.json"):
        check(pins[name] in (ROOT/"POSSIBLE-PLAN.md").read_text(encoding="utf8"),"Changed file")
    jobs=load("six-jobs.json")
    notes=load("separate-notes.json")
    questions=load("separate-queries.json")
    check(all(len(x["lines"])==1 for x in questions),"Single question")
    raw=[jobs,[x["lines"] for x in notes],[x["lines"][0] for x in questions]]
    ans=json.loads(subprocess.run(["node","-e",SCRIPT],input=json.dumps(raw).encode(),stdout=subprocess.PIPE,
                                 cwd=ROOT,check=True,timeout=60).stdout)
    return dict(files=pins,study=schedule(jobs,ans["schedules"]),reading=prepared(notes,questions,ans["readings"]))


if __name__=="__main__":
    cli=argparse.ArgumentParser()
    cli.add_argument("--record",action="store_true")
    args=cli.parse_args()
    out=run()
    data=(json.dumps(out,sort_keys=True,separators=(",",":"))+"\n").encode()
    path=ROOT/"possible-study.json"
    if args.record:
        with path.open("xb") as f:f.write(data)
    check(path.read_bytes()==data,"Different study result")
    print("Matched",hashlib.sha256(data).hexdigest())
    print(out["reading"]["counts"],out["reading"]["right"])
    print({k:v for k,v in out["study"].items() if k not in ("arrival","ordinary","plan")})
