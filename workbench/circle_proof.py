"""Check timing classes, executable signal rule and all common report partitions."""
from collections import Counter
from fractions import Fraction
from functools import lru_cache
from itertools import permutations, product
from pathlib import Path
import hashlib
import json
import subprocess
import sys

ROOT=Path(__file__).resolve().parent
OUT=ROOT/"circle-proof.json"
W=range(64)


def require(condition):
    if not condition:
        raise ValueError("Dispatch proof mismatch")


def ratios():
    loads=[(i,j) for i in range(7) for j in range(7-i)]
    ties=sorted({Fraction(i-a,b-j) for (i,j),(a,b) in product(loads,repeat=2)
                 if b!=j and Fraction(i-a,b-j)>1})
    prev=Fraction(1)
    for v in ties:
        yield (prev+v)/2
        yield v
        prev=v
    yield prev+1


def bound(n,s,l):
    if n<=2:
        return 2*s
    if n==3:
        return min(l+s,max(l,3*s))
    if n==4:
        return s+l
    return 2*l


def optimum(times):
    def subtotal(subset):
        return sum(subset)-max(subset,default=0)
    return min(max(subtotal([t for j,t in enumerate(times) if (m>>j&1)==b])
                   for b in range(2)) for m in W)


def last(times):
    x=y=0
    for t in times:
        start=min(x,y)
        if x<=y:
            x+=t
        else:
            y+=t
    return start


def verify_orders():
    code="""const a=require('./circle-dispatch'),p=require('./peek-search');
const cases=Array.from({length:64},(_,m)=>a.order(m));
const grid=JSON.parse(require('fs').readFileSync(0,'utf8'));
console.log(JSON.stringify({cases,grid:grid.map(([short,long])=>cases.map(({order},m)=>
 p.schedule({n:6,short,long,target:1},m,order).maxWait))}))"""
    grid=[(r.denominator,r.numerator) for r in ratios()]
    js=json.loads(subprocess.run(["node","-e",code],cwd=ROOT,check=True,text=True,
                                 capture_output=True,input=json.dumps(grid),timeout=30).stdout)
    ok=set(W)
    for (s,l),checks in zip(grid,js["grid"],strict=True):
        for m in W:
            times=[l if m>>i&1 else s for i in range(6)]
            best=optimum(times)
            require(best==bound(m.bit_count(),s,l))
            row=js["cases"][m]
            o=[x-1 for x in row["order"]]
            require(sorted(o)==list(range(6)) and checks[m]==last(times[i] for i in o)==best)
            if last(times)!=best:
                ok.discard(m)
    for i,j in product(W,repeat=2):
        a,b=js["cases"][i],js["cases"][j]
        require(a["code"].startswith(a["prefix"]))
        if i%8==j%8:
            require(a["left"]==b["left"])
        if i//8==j//8:
            require(a["right"]==b["right"])
        if (a["left"],a["right"])==(b["left"],b["right"]):
            require(a["prefix"]==b["prefix"])
            if not ((i^j)>>(a["order"][0]-1)&1):
                require(a["code"]==b["code"])
    return ok,grid,js["cases"]


def partitions(groups=(),bit=1):
    if bit==256:
        yield groups
        return
    for i in range(len(groups)):
        yield from partitions(groups[:i]+(groups[i]|bit,)+groups[i+1:],2*bit)
    yield from partitions(groups+(bit,),2*bit)


def synthesize(ok):
    # Reject a prefix only if some world has no successful completion.
    prefixes={}
    ordered={}
    for o in permutations(range(6)):
        vector=sum(1<<m for m in W if sum((m>>x&1)<<i for i,x in enumerate(o)) in ok)
        ordered["".join("ABCDEF"[x] for x in o)]=f"{vector:016x}"
        for n in range(7):
            prefixes[o[:n]]=prefixes.get(o[:n],0)|vector
    long=[sum(1<<m for m in W if m>>i&1) for i in range(6)]

    @lru_cache(None)
    def possible(worlds,prefix=()):
        if worlds & ~prefixes[prefix]:
            return False
        if not worlds or len(prefix)==6:
            return True
        return any(possible(worlds&long[i],prefix+(i,)) and possible(worlds&~long[i],prefix+(i,))
                   for i in range(6) if i not in prefix)

    @lru_cache(None)
    def cell(a,b):
        w=sum(1<<m for m in W if (a>>(m%8)&1) and (b>>(m//8)&1))
        return possible(w)

    def failure(p):
        for i,a in enumerate(p):
            if not cell(a,a):
                return [a,a]
            for b in p[:i]:
                if not cell(a,b):
                    return [a,b]
        return None

    counts=Counter()
    wins=Counter()
    rows=[]
    for p in partitions():
        fail=failure(p)
        counts[len(p)]+=1
        if fail is None:
            wins[len(p)]+=1
        rows.append([list(p),fail])
    require(len(rows)==4140)
    return dict(orders=ordered,partitions=rows,counts=dict(counts),wins=dict(wins))


def check():
    ok,grid,cases=verify_orders()
    result=synthesize(ok)
    blocks=sorted(sum(1<<i for i in range(8) if cases[i]["left"]==k) for k in range(4))
    require(any(sorted(p)==blocks and bad is None for p,bad in result["partitions"]))
    result.update(grid=grid,optimalStrings=sorted(ok),cases=cases,blocks=blocks)
    result["pins"]={n:hashlib.sha256((ROOT/n).read_bytes()).hexdigest() for n in
                    ["circle-dispatch.js","circle_proof.py","signal-study.json","signal-lock.json",
                     "signal-study.cjs","signal-search.js","queue-search.js","peek-search.js","queue-signal.js"]}
    return json.loads(json.dumps(result))


if __name__=="__main__":
    result=check()
    if "--record" in sys.argv:
        with OUT.open("xb") as f:
            f.write((json.dumps(result,separators=(",",":"))+"\n").encode())
    else:
        require(result==json.loads(OUT.read_bytes()))
    print(result["counts"],result["wins"],result["blocks"],len(result["grid"]))
