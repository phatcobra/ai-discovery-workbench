"""Match paired edits in the VitaminC dev release, without passing labels to the reader."""
import argparse
import collections
import hashlib
import json
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parent
DATA = ROOT.parent/"work"/"contrast-dev"/"dev.jsonl"
EXPECTED = "544934677f5d133873e6d38f4557f8966f4efa5d3d70874ffe6913f2091b86b5"
CODES = {"SUPPORTS":"S","REFUTES":"R","NOT ENOUGH INFO":"N"}


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def anonymous(rows):
    return [sorted({x[field] for x in rows}) for field in ("claim","evidence")]


def score(x):
    return "right" if x>0 else "wrong" if x<0 else "open"


def inc(cell, k):
    cell[k] = cell.get(k,0)+1


def add(out,name,v):
    cell = out.setdefault(name,{"right":0,"wrong":0,"open":0})
    inc(cell,score(v))


def classify(table):
    if table==[["S","R"],["R","S"]] or table==[["S","N"],["N","S"]]:
        return (1,table[0][1])
    if table==[["R","S"],["S","R"]] or table==[["N","S"],["S","N"]]:
        return (-1,table[0][0])
    if all(row.count("S")==1 for row in table) and table[0].index("S")!=table[1].index("S"):
        return (1 if table[0][0]=="S" else -1,"mixed")
    return (0,"ambiguous")


def aggregate(out,rows,response):
    cs,es=anonymous(rows)
    labels={(x["claim"],x["evidence"]):CODES[x["label"]] for x in rows}
    assert len({x["revision_type"] for x in rows})==1
    inc(out,"groups")
    out["rows"]=out.get("rows",0)+len(rows)
    if len(labels)!=len(rows) or len(rows)!=len(cs)*len(es) or len(es)!=2:
        inc(out,"skipped")
        return
    table=[[labels[q,e] for e in es] for q in cs]
    for y,raw in zip(table,response["singles"],strict=True):
        for label,item in zip(y,raw,strict=True):
            inc(out.setdefault("readerDirect",{}),label+str(item[0]))
        if y.count("S")==1:
            goal=1 if y[0]=="S" else -1
            family="R" if "R" in y else "N"
            for j,k in enumerate(("reader","cue","overlap")):
                add(out.setdefault("each",{}).setdefault(family,{}),k,goal*(raw[0][j]-raw[1][j]))
        else:
            inc(out,"nonUnique")
    if len(cs)!=2:
        inc(out,"single")
        return
    goal,family = classify(table)
    inc(out,"grids")
    if not goal:
        inc(out,"ambiguous")
        for k,v in response["votes"].items():
            if v:
                inc(out.setdefault("forced",{}),k)
        return
    for tag in ["all",family]+(["tie"] if response["bothTied"] else []):
        group=out.setdefault("paired",{}).setdefault(tag,{})
        votes={k:goal*v for k,v in response["votes"].items()}
        for k,v in votes.items():
            add(group,k,v)
        for baseline in ("independent","simple"):
            inc(group.setdefault("vs"+baseline,{}),score(votes[baseline])+"_"+score(votes["rich"]))


def replay():
    if sha(DATA)!=EXPECTED:
        raise ValueError("Different dev file")
    grouped=collections.defaultdict(list)
    seen=set()
    with DATA.open(encoding="utf8") as fh:
        for line in fh:
            r=json.loads(line)
            if r["unique_id"] in seen:
                raise ValueError("Duplicate row")
            grouped[r["case_id"]].append(r)
            seen.add(r["unique_id"])
    assert len(seen)==63054
    results={"source":EXPECTED,"files":{k:sha(ROOT/k) for k in
                ("EDIT-PLAN.md","edit-pairs.js","read-claim.js","edit_check.cjs","edit_replay.py")}}
    sets=list(grouped.values())
    for start in range(0,len(sets),4000):
        batch=sets[start:start+4000]
        tasks=[anonymous(group) for group in batch]
        call=subprocess.run(["node","edit_check.cjs"],input=json.dumps(tasks).encode(),
                            stdout=subprocess.PIPE,cwd=ROOT,timeout=90,check=True)
        for group,output in zip(batch,json.loads(call.stdout),strict=True):
            aggregate(results.setdefault(group[0]["revision_type"],{}),group,output)
    return results


if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--record",action="store_true")
    args=cli.parse_args()
    results=replay()
    data=(json.dumps(results,sort_keys=True,separators=(",",":"))+"\n").encode()
    dest=ROOT/"edit-study.json"
    if args.record:
        with dest.open("xb") as f:
            f.write(data)
    if dest.exists() and dest.read_bytes()!=data:
        raise ValueError("Changed paired results")
    for name in ("real","synthetic"):
        print(name,results[name]["paired"]["all"],results[name]["paired"].get("tie"))
    if dest.exists():
        print("Matched",sha(dest))
