"""Separately enumerate the exceptional transfer case. Does not run the dashboard search."""
import hashlib
import json
from pathlib import Path

import wait_certificate as cert
from node_runner import node_output

ROOT=Path(__file__).resolve().parent


def check():
    raw=(ROOT/"wait-extra.json").read_bytes()
    if hashlib.sha256(raw).hexdigest()!="009487fbc22c8a1fdcf5495e35ac3214b731e4b481709d306704c6b91df3a5e9":
        raise ValueError("Changed follow-up")
    extra=json.loads(raw)["results"]
    prior=json.loads((ROOT/"wait-study.json").read_bytes())["results"]
    for group,rows in extra.items():
        ids=[i for i,row in enumerate(prior[group]["rows"]) if row[1]=="unknown"]
        if ids!=[r[0] for r in rows]:
            raise ValueError("Missing comparison")
    entry,=[r for r in extra["generated"] if r[2]!="unknown" and r[5]>r[4]]
    i,h,count,fixed,early,flex,ceiling=entry
    script="console.log(JSON.stringify(require('./replay_wait.cjs').cohorts().generated["+str(i)+"]))"
    jobs=json.loads(node_output(["-e",script],cwd=ROOT,timeout=30))
    if len(jobs)!=5 or any(sorted(m for m,d in row)!=list(range(4)) for row in jobs):
        raise ValueError("Different shape")
    old=cert.JOBS,cert.DEADLINE,cert.MACHINE,cert.D,cert.HEAD,cert.LAST
    try:
        cert.JOBS=jobs
        cert.MACHINE,cert.D=zip(*(op for row in jobs for op in row))
        cert.HEAD=tuple(sum(cert.D[(t//4)*4:t]) for t in cert.OPS)
        for horizon in (h-1,h):
            cert.DEADLINE=horizon
            cert.LAST=tuple(horizon-sum(cert.D[t:(t//4+1)*4]) for t in cert.OPS)
            orders=list(cert.feasible_orders())
            if len(orders)!=(0 if horizon<h else count):
                raise ValueError("Different order count")
        slack=[[v-u for u,v in zip(o.early,o.late)] for o in orders]
        if max(map(sum,slack))!=fixed or sum(map(max,zip(*slack)))!=ceiling:
            raise ValueError("Different fixed score or ceiling")
        # Verify direct feasibility and both sides of each threshold on the
        # two best witnesses. The original pilot checks every intermediate witness.
        roots=[cert.evaluate(o,orders,o.early,o.late) for o in orders]
        first=best=max((row[0] for row in roots),key=lambda w:w.score)
        pending=[(o,o.early,o.late,root) for o,root in zip(orders,roots)]
        while pending:
            order,lo,hi,(actual,upper,cut)=pending.pop()
            if actual.score>best.score:
                best=actual
            if upper>best.score:
                for a,b in cert.split(order,lo,hi,cut):
                    pending.append((order,a,b,cert.evaluate(order,orders,a,b)))
        cert.verify(first,orders)
        cert.verify(best,orders)
        if (first.score,best.score)!=(early,flex):
            raise ValueError("Different optima")
        return {"index": i,"jobs": jobs,"h": h,"orders": count,"scores": [fixed,early,flex,ceiling],
                    "first": first._asdict(),"best": best._asdict()}
    finally:
        cert.JOBS,cert.DEADLINE,cert.MACHINE,cert.D,cert.HEAD,cert.LAST=old


if __name__=="__main__":
    import sys
    data=check()
    output=ROOT/"wait-witness.json"
    if "--record" in sys.argv:
        with output.open("xb") as f:
            f.write((json.dumps(data,indent=2)+"\n").encode())
    elif data!=json.loads(output.read_bytes()) and json.loads(json.dumps(data))!=json.loads(output.read_bytes()):
        raise ValueError("Different witness")
    print(data["index"],data["orders"],data["scores"])

