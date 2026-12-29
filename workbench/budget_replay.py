"""Exact finite-population average for 1–4 archived lists, before inspecting any scores."""
import argparse
import json
from collections import Counter
from fractions import Fraction
from math import comb

import public_qa as qa
from selection_replay import BASE_HASH, verified_batches

OUT=qa.ROOT/"budget-counts.json"
# At most four lists from each arm. Every product of denominators divides 144.
DEN=144


def tally(a,b):
    """Count an answer once per list for the chance of missing it, repeats for slot yield."""
    qa.require(len(a)==len(b)==4 and all(len(x)<=20 for x in [*a,*b]),"Four lists per arm required.")
    hits=[Counter(k for batch in arm for k in set(batch)) for arm in (a,b)]
    size=[sum(map(len,arm)) for arm in (a,b)]
    keys=hits[0].keys()|hits[1].keys()
    budgets=[]
    for n in range(1,5):
        options=[]
        for regular in range(n+1):
            rare=n-regular
            draws=comb(4,regular)*comb(4,rare)
            missed=sum(comb(4-hits[0][key],regular)*comb(4-hits[1][key],rare) for key in keys)
            distinct=len(keys)*DEN-missed*(DEN//draws)
            eligible=(regular*size[0]+rare*size[1])*(DEN//4)
            qa.require(DEN%draws==0 and 0<=distinct<=eligible<=n*20*DEN,"Invalid yield.")
            options.append([distinct,eligible])
        budgets.append(options)
    return budgets


def calculate():
    archive=json.loads((qa.ROOT/"allocation-results.json").read_bytes())
    qa.require(archive["base"]==BASE_HASH and archive["denominator"]==DEN,"Archive summary changed.")
    rows=[]
    for ref,(a,b) in zip(archive["rows"],verified_batches(),strict=True):
        result=tally(a,b)
        for pair,key in zip(result[3],("vs","moreVS","split","moreOrdinary","ordinary"),strict=True):
            qa.require(pair==ref[key],"Four-list replay mismatch.")
        # The four-list scores are already in allocation-results.json.
        rows.append({"model": ref["model"],"topic": ref["topic"],"budgets": result[:3]})
    qa.require(len(rows)==320,"Expected 320 model-question pairs.")
    return {"schema": 1,"base": BASE_HASH,"denominator": DEN,"rows": rows}


def summary(data):
    for n in range(1,4):
        for regular in range(n+1):
            pairs=[x["budgets"][n-1][regular] for x in data["rows"]]
            print(regular,"ordinary",n-regular,"VS. Totals",*[str(Fraction(sum(col),DEN)) for col in zip(*pairs)])
        gaps=[x["budgets"][n-1][1][0]-x["budgets"][n-1][0][0] for x in data["rows"]]
        print("One ordinary vs all VS",sum(x>0 for x in gaps),gaps.count(0),sum(x<0 for x in gaps))


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--write",action="store_true",help="Replace the local aggregate.")
    args=p.parse_args()
    data=calculate()
    raw=json.dumps(data,separators=(",",":"),sort_keys=True).encode()+b"\n"
    if args.write:OUT.write_bytes(raw)
    else:qa.require(OUT.read_bytes()==raw,"Different budget result.")
    summary(data)
    print(qa.digest(raw))
