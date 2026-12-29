"""Checks following the first frozen replay. No downloaded code executes."""
import argparse
from fractions import Fraction as F
import json
import math
import subprocess

import archive_task_oracle as ref
import rescue_repairs as fix
from rescue_replay import corpus, save, ROOT, check, sha

LIMIT = F(1,10000)
STREAMS = (109,118,132,134)


def bracket_proof(xs, x):
    """No binary64 number in an expanded local interval meets the absolute limit."""
    margin = F(1,1000) + abs(F(x))/1000000
    low, high = F(x)-margin, F(x)+margin
    check(low > 0, "Need positive endpoints")
    derivative = [i*c for i,c in enumerate(xs) if i]
    a = sum(c*(low if c>0 else high)**i for i,c in enumerate(derivative))
    b = sum(c*(high if c>0 else low)**i for i,c in enumerate(derivative))
    check(a*b > 0 and a<=b, "No monotonicity certificate")
    for pair in ((x,math.nextafter(x,math.inf)),(math.nextafter(x,-math.inf),x)):
        left,right = pair
        p,q = [fix.certificate(xs,v) for v in pair]
        if p*q < 0 and min(abs(p),abs(q))>LIMIT:
            check(low < left < right < high, "Outside derivative bounds")
            return dict(bounds=[str(a),str(b)], interval=[str(low),str(high)],
                        points=[left,right], errors=[str(p),str(q)])
    raise ValueError("No adjacent pair")


def polynomial(rows):
    points = []
    counts = dict(exact=0, rounded=0, naive=0, reference=0, zeroHigh=0,
                  zeroPoly=0, trimmedEven=0, compatible=0)
    fractions = []
    for j,(xs,) in enumerate(rows):
        x = ref.expected(32,[xs])
        v = fix.certified_zero(xs)
        check(v is not None, "No bracket")
        e = fix.certificate(xs,v)
        counts["exact"] += abs(e)<=F(1,10**8)
        counts["rounded"] += abs(fix.certificate(xs,float(v))) <= LIMIT
        counts["naive"] += ref.root_ok([xs],float(v))
        counts["reference"] += abs(fix.certificate(xs,x)) <= LIMIT
        counts["compatible"] += abs(float(v)-x)<=1e-4+1e-7*abs(x) and ref._poly(xs,float(v))<=1e-4
        counts["zeroHigh"] += xs[-1]==0
        counts["zeroPoly"] += not any(xs)
        counts["trimmedEven"] += xs[-1]==0 and any(xs) and max(k for k,c in enumerate(xs) if c)%2==0
        fractions.append(str(v))
        if abs(fix.certificate(xs,x))>LIMIT:
            points.append(dict(index=j,x=x,computed=ref._poly(xs,x),coefficients=xs,
                               fraction=str(v),error=str(e),**bracket_proof(xs,x)))
    return dict(n=len(rows),**counts,proofs=points,fractions=fractions)


def streams(data):
    run = subprocess.run(["node","rescue_streams.cjs"],cwd=ROOT,timeout=60,check=True,
                         capture_output=True,input=json.dumps({str(i):[v[0] for v in data[i]]
                                                              for i in STREAMS}).encode())
    report = json.loads(run.stdout)
    for i in STREAMS:
        r = report[str(i)]
        truth = [ref.expected(i,x) for x in data[i]]
        outside = r.pop("unseen")
        answers = r.pop("answers")
        check(len(outside)==len(truth) and len(r["fits"])==len(answers)>0, "Missing answers")
        r["tested"] = len(truth)
        r["outside"] = sum(outside)
        for rule,vals in zip(r["fits"],answers):
            check(len(vals)==len(truth), "Lost a row")
            bits = [v==y and type(v)==type(y) for v,y in zip(vals,truth)]
            rule.update(correct=sum(bits),newCorrect=sum(b and o for b,o in zip(bits,outside)),
                        bits="".join("1" if b else "0" for b in bits))
    return report


def audit():
    data = {i:r["base_input"]+r["plus_input"] for i,r in corpus().items()}
    files = {k:sha((ROOT/k).read_bytes()) for k in
             ("rescue-study.json","rescue_replay.py","rescue_extended.py",
              "rescue_repairs.py","rescue_streams.cjs","rescue-lock.json")}
    check(files["rescue-study.json"]=="cdd102f7000d3f23192a101e6c808da580ae9df72023e7bc3e1b6e80413f2e65",
          "Changed initial results")
    fixes = {}
    for i,fn in [(91,fix.sentence_literal),(132,fix.nested_contiguous),(151,fix.odd_including_booleans)]:
        fixes[str(i)] = dict(n=len(data[i]),passed=sum(fn(*args)==ref.expected(i,args) for args in data[i]))
    return dict(files=files,streams=streams(data),polynomial=polynomial(data[32]),fixes=fixes)


if __name__=="__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--record",action="store_true")
    result=audit()
    save(result,ROOT/"rescue-extra.json",cli.parse_args().record)
    print(result["fixes"])
    print({k:v for k,v in result["polynomial"].items() if isinstance(v,int)})
    for i,r in result["streams"].items():
        print(i,r["tested"],r["outside"],[(t["correct"],t["newCorrect"]) for t in r["fits"]])

