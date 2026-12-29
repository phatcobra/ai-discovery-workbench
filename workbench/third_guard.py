"""After observing the miss on hidden shifts, check larger rule space with paired probes."""
import json
import sys
from collections import Counter
from itertools import product

from node_runner import run_node
from third_bench import GRID, ROOT, TASKS, mechanisms


def run():
    common=sorted(set(mechanisms()))
    points=set(GRID)
    for start,target in TASKS:
        anchor=[a if a!=b else 1 if b!=1 else 2 for a,b in zip(start,target)]
        points.update(product(*zip(anchor,target)))
    # Evaluate representatives at additional points without changing task weights.
    import third_bench
    probes=sorted(points)
    try:
        old=list(mechanisms())
        third_bench.GRID=probes
        expanded=list(mechanisms())
    finally:
        third_bench.GRID=GRID
    mapping=dict(zip(old,expanded))
    if not (len(set(expanded)) == len(mapping)):
        raise ValueError('Duplicate expanded mechanism')
    raw={'inputs': probes,'tasks': TASKS,'values': [mapping[f] for f in common]}
    run=run_node(["third-guard.cjs"],stdin_data=json.dumps(raw),text=True,cwd=ROOT,
                       check=True,capture_output=True,timeout=120)
    data=json.loads(run.stdout)
    if not (len(data) == len(common) * len(TASKS) * 4 == len({tuple(v[:3]) for v in data})):
        raise ValueError('Missing or repeated probe')
    counts={}
    for kind,idx,k,plan,*steps in data:
        given,x=TASKS[k]
        if not (len(plan) <= 7 and list(x) not in plan and (list(given) not in plan)):
            raise ValueError('Plan too long or includes a held-out point')
        gold=common[idx][GRID.index(x)]
        if kind=="offset":
            gold+=3
        if kind=="threshold" and x[0]>=6 or kind=="joint" and x[0]>=6 and x[1]>=4:
            gold+=7
        for name,out in zip(["before","varied","one","allOriginal","allExpanded"],steps,strict=True):
            c=counts.setdefault(kind,{}).setdefault(name,Counter())
            c["open" if out=="open" else "none" if not out else "many" if len(out)>1 else
              "right" if out==[gold] else "wrong"]+=1
            if (kind != "joint" and name in ("before", "one", "allExpanded")
                    and out != "open" and gold not in out):
                raise ValueError('Answer missing from the feasible set')
    return counts


if __name__=="__main__":
    out=run()
    body=(json.dumps(out,sort_keys=True,separators=(",",":"))+"\n").encode()
    dest=ROOT/"third-guard.json"
    if sys.argv[1:]==["--write"]:
        with dest.open("xb") as f:
            f.write(body)
    if dest.read_bytes()!=body:
        raise ValueError("Replay differs")
    for name,group in out.items():
        print(name,dict(group))
