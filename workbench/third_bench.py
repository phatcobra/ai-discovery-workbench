"""Enumerate synthetic mechanisms separately from the JS search. No model or test holdout."""
import json
import operator
import sys
from collections import Counter
from itertools import permutations, product
from pathlib import Path

from node_runner import run_node

ROOT=Path(__file__).resolve().parent
# Full grid covers every witness the search can query plus the prediction tasks.
TASKS=[[(3,4,5),(6,9,5)], [(2,2,2),(9,4,7)], [(2,5,1),(3,6,4)]]
GRID=sorted(set(product(range(1,9),repeat=3))|{x for task in TASKS for x in task})


def mechanisms():
    funcs=[operator.add,operator.sub,operator.mul,min,max]
    for i,j,k in permutations(range(3)):
        for f,g in product(funcs,repeat=2):
            yield tuple(f(x[i],g(x[j],x[k])) for x in GRID)
            yield tuple(g(f(x[i],x[j]),x[k]) for x in GRID)


def dataset():
    signals=sorted(set(mechanisms()))
    return {"inputs": GRID,"tasks": TASKS,"values": signals}


def run():
    raw=dataset()
    result=run_node(["third-bench.cjs"],stdin_data=json.dumps(raw),text=True,cwd=ROOT,
                          check=True,capture_output=True,timeout=180)
    cases=json.loads(result.stdout)
    by_group={}
    for r in cases:
        group,idx,task,offset,active,steps=r
        x=TASKS[task][1]
        gold=raw["values"][idx][GRID.index(x)]+(3 if group=="offset" else 7*int(group=="threshold" and x[0]>=6))
        key="/".join([group,"free" if offset else "fixed","active" if active else "ordinary"])
        score=by_group.setdefault(key,[Counter() for _ in range(3)])
        if not (len(steps) == 3):
            raise ValueError('Expected three steps')
        for i,answers in enumerate(steps):
            score[i]["none" if not answers else "many" if len(answers)>1 else "right" if answers==[gold] else "wrong"]+=1
    if not (len({tuple(r[:5]) for r in cases}) == len(cases) == len(raw['values']) * len(TASKS) * 12):
        raise ValueError('Missing or duplicate benchmark case')
    return {"behaviors": len(raw["values"]),"tasks": TASKS,"results": by_group}


if __name__=="__main__":
    out=run()
    body=(json.dumps(out,sort_keys=True,separators=(",",":"))+"\n").encode()
    p=ROOT/"third-bench.json"
    if sys.argv[1:]==["--write"]:
        with p.open("xb") as f:
            f.write(body)
    if p.read_bytes()!=body:
        raise ValueError("Synthetic replay changed")
    print("Distinct functions",out["behaviors"])
    for group,stats in out["results"].items():
        print(group," / ".join(str((s["right"],s["wrong"],s["many"],s["none"])) for s in stats))
