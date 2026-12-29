"""A finite search over 3 overlapping observations and a pass threshold."""
import hashlib
import json
import sys
from collections import Counter
from itertools import combinations, product
from pathlib import Path

from node_runner import node_output

ROOT = Path(__file__).resolve().parent
OUT = ROOT/"tally-study.json"
PINS = {"TALLY-PLAN.md":"c93239df013e8bf3a7f3d432dda5430e9e0800945f8cb76fbdfaa9b89daabef4",
        "tally.js":"4c9b4bca06c99808c9a7ffdab5a4599fa3583177752926d1a1a8e148c0e022cb"}
NAMES = "ABCDEF"
BITS = [1 << i for i in range(6)]


def patterns(predicate):
    return sum(1 << w for w in range(64) if predicate(w))


def search():
    for name, expected in PINS.items():
        if hashlib.sha256((ROOT/name).read_bytes()).hexdigest()!=expected:
            raise ValueError(name)
    flags = {i: patterns(lambda w, bit=i: w & bit) for i in BITS}
    totals = {k: patterns(lambda w, minimum=k: w.bit_count()>=minimum) for k in range(1,7)}
    groups = {g:{k:patterns(lambda w, mask=g, count=k: (w&mask).bit_count()==count) for k in range(1,g.bit_count())}
              for g in range(64) if 2<=g.bit_count()<=5}
    stats = Counter()
    distinct = {}
    best = (0,1,0)
    example = None
    for a,b,c in combinations(groups,3):
        if a|b|c != 63:
            continue
        freq = {i:sum(bool(g&i) for g in (a,b,c)) for i in BITS}
        stats["groups"] += 1
        for (x,u),(y,v),(z,w) in product(groups[a].items(),groups[b].items(),groups[c].items()):
            alive = u&v&w
            count = alive.bit_count()
            stats["countTriples"] += 1
            if count==0:
                stats["conflictTriples"] += 1
                continue
            if count==1:
                continue
            split = {i: min(t,count-t) for i,p in flags.items()
                     if (t:=(p&alive).bit_count()) not in (0,count)}
            high = max(freq[i] for i in split)
            balance = max(split.values())
            for threshold,m in totals.items():
                yes = alive&m
                if not yes or yes==alive:
                    continue
                stats["open"] += 1
                exact = [i for i in split if (flags[i]&alive) in (yes,alive^yes)]
                # Same feasible worlds can have different recorded groups.
                # Credit frequency if ANY equivalent presentation can solve.
                key = alive,threshold
                state = distinct.setdefault(key,0)
                if not exact:
                    continue
                stats["settled"] += 1
                hot = any(freq[i]==high for i in exact)
                even = any(split[i]==balance for i in exact)
                stats["frequent"] += hot
                stats["balanced"] += even
                unique = len(exact)==1
                stats["unique"] += unique
                distinct[key] = state | 1 | (int(hot)<<1) | (int(even)<<2) | (int(unique)<<3)
                if hot or even or not unique:
                    continue
                stats["missed"] += 1
                major = max(yes.bit_count(),count-yes.bit_count())
                if major*best[1] < best[0]*count or (major*best[1]==best[0]*count and count<=best[2]):
                    continue
                best = major,count,count
                inputs = {"items":" ".join(NAMES),"need":str(threshold),
                          "counts":"\n".join(" ".join(NAMES[BITS.index(i)] for i in BITS if i&g)+" = "+str(k)
                                             for g,k in [(a,x),(b,y),(c,z)])}
                example = {"inputs": inputs,"decisive": NAMES[BITS.index(exact[0])],
                               "yes": yes.bit_count(),"no": count-yes.bit_count(),
                               "mentions": [freq[i] for i in BITS],
                               "smallerBranch": [split.get(i,0) for i in BITS]}
    compressed = {"open": len(distinct),"settled": sum(bool(t&1) for t in distinct.values()),
                      "frequent": sum(bool(t&2) for t in distinct.values()),
                      "balanced": sum(bool(t&4) for t in distinct.values()),
                      "unique": sum(bool(t&8) for t in distinct.values()),
                      "missed": sum(t==9 for t in distinct.values())}
    if example:
        query = "console.log(JSON.stringify(require('./tally').solve(JSON.parse(require('fs').readFileSync(0,'utf8')))))"
        answer=json.loads(node_output(["-e",query],cwd=ROOT,
                                                  stdin_data=json.dumps(example["inputs"]).encode(),timeout=10))
        if ([x["item"] for x in answer["tests"] if x["worst"]==0]!=[example["decisive"]]
                or any(answer[k]!=example[k] for k in ("yes","no"))):
            raise ValueError("Different tally results")
        example["branches"]=answer["tests"]
    return {"pins": PINS,"all": dict(stats),"distinct": compressed,"example": example}


if __name__=="__main__":
    output = search()
    if "--write" in sys.argv:
        OUT.write_bytes((json.dumps(output,indent=2,sort_keys=True)+"\n").encode())
    elif output!=json.loads(OUT.read_bytes()):
        raise ValueError("Different search results")
    print(output)

