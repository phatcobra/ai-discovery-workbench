"""Historical, offline, grouped comparisons of list allocation rules. No API calls."""
import argparse
from collections import Counter, defaultdict
from itertools import combinations, product
from pathlib import Path
import json

import public_qa as qa
import selection_replay as selection

OUT = Path(__file__).with_name("allocation-results.json")
# Exclude every model on the target subject family AND every topic on the target model.
FAMILIES = {
    "places": (0,1,2,5,6,7,8,9,10,11,12,13,14,15,16,17,18,28,32),
    "science": (3,4,19,20,21,33,36,37),
    "sports": (22,25,26,27,30,31),
    "civics": (23,34,35),
    "culture": (24,29,38,39)
}
SIGNALS = ("ordinaryDistinct","vsDistinct","distinctGap","overlap","union",
           "ordinaryEligible","vsEligible","eligibleGap")
# Action is the allocation of the two remaining requests, not the two pilots.
ACTIONS = ("split","moreVS","moreOrdinary")
DEN = 16 * 9


def signals(a,b):
    """The decision sees only the eligible keys from the first list in each arm."""
    x,y=set(a),set(b)
    return (len(x),len(y),len(y)-len(x),len(x & y),len(x | y),len(a),len(b),len(b)-len(a))


def measure(batches):
    return len(set().union(*batches)),sum(map(len,batches))


def plus(a,b):
    return tuple(x+y for x,y in zip(a,b,strict=True))


def weighted(rows):
    """The equally likely remaining list subsets have either 3 or 9 outcomes."""
    rows=list(rows)
    qa.require(len(rows) in (3,9),"Bad number of follow-ups.")
    return tuple(sum(v)* (9//len(rows)) for v in zip(*rows,strict=True))


def histories(a,b):
    qa.require(len(a)==len(b)==4 and all(len(v)<=20 for v in a+b),"Four lists per method required.")
    for i,j in product(range(4),repeat=2):
        pilots=[a[i],b[j]]
        aa=a[:i]+a[i+1:]
        bb=b[:j]+b[j+1:]
        payouts=[]
        for take_a in (1,0,2):
            payouts.append(weighted(measure([*pilots,*s,*v])
                for s in combinations(aa,take_a) for v in combinations(bb,2-take_a)))
        yield signals(*pilots),tuple(payouts)


def learn(samples):
    """Search all single integer thresholds and all three allocations on each side.

    Objective: maximize total distinct eligible keys. Then maximize eligible
    slots. Exact ties prefer a constant, then declaration order. Both leaves
    must include >=10% of the training histories. No test-derived thresholds.
    """
    bins=[defaultdict(lambda:[0,0,0,0,0,0,0]) for _ in SIGNALS]
    total=[0]*7
    for features,payouts in samples:
        add=[1,*payouts[0],*payouts[1],*payouts[2]]
        total=[x+y for x,y in zip(total,add,strict=True)]
        for table,value in zip(bins,features,strict=True):
            row=table[value]
            for i,v in enumerate(add):row[i]+=v
    qa.require(total[0]>0,"No training data.")
    def winner(row):
        scores=[tuple(row[j:j+2]) for j in (1,3,5)]
        return max(scores),scores.index(max(scores))
    score,fixed=winner(total)
    rule={"action":fixed}
    for k,table in enumerate(bins):
        left=[0]*7
        for cut in sorted(table):
            left=[x+y for x,y in zip(left,table[cut],strict=True)]
            if min(left[0],total[0]-left[0])*10<total[0]:continue
            right=[x-y for x,y in zip(total,left,strict=True)]
            low,m=winner(left)
            high,n=winner(right)
            if plus(low,high)>score:
                score=plus(low,high)
                rule={"feature":k,"cut":cut,"low":m,"high":n}
    return {"fixed":fixed,"rule":rule,"trainingHistories":total[0]}


def act(rule,observed):
    if "action" in rule:return rule["action"]
    return rule["low"] if observed[rule["feature"]]<=rule["cut"] else rule["high"]


def training_pairs(cases,model,family):
    return [x for x in cases if x["model"]!=model and x["family"]!=family]


def evaluate(case,fit):
    rows=case["histories"]
    record={k:case[k] for k in ("model","topic","family","ordinary","vs")}
    counts=[0]*3
    for name in (*ACTIONS,"fixed","adaptive"):record[name]=(0,0)
    for observed,pay in rows:
        action=act(fit["rule"],observed)
        counts[action]+=1
        for k,name in enumerate(ACTIONS):
            record[name]=plus(record[name],pay[k])
        record["fixed"]=plus(record["fixed"],pay[fit["fixed"]])
        record["adaptive"]=plus(record["adaptive"],pay[action])
    record["decisions"]=counts
    return record


def calculate():
    qa.require(sorted(t for ids in FAMILIES.values() for t in ids)==list(range(40)),"Topic grouping changed.")
    topics={i:name for name,ids in FAMILIES.items() for i in ids}
    archive=json.loads(qa.OUT.read_bytes())
    cases=[]
    for ref,(a,b) in zip(archive["pairs"],selection.verified_batches(),strict=True):
        c=dict(model=ref["model"],topic=ref["topic"],family=topics[ref["topic"]],histories=list(histories(a,b)))
        for name,batches in [("ordinary",a),("vs",b)]:
            c[name]=tuple(n*DEN for n in measure(batches))
        cases.append(c)
    qa.require(len({(x["model"],x["topic"]) for x in cases})==len(cases)==320,"Incomplete table.")
    folds={}
    for model in qa.MODELS:
        for family in FAMILIES:
            train=training_pairs(cases,model,family)
            qa.require(len(train)==7*(40-len(FAMILIES[family])),"Incorrect training group.")
            fit=learn(h for x in train for h in x["histories"])
            folds[model+"/"+family]=fit
    rows=[evaluate(c,folds[c["model"]+"/"+c["family"]]) for c in cases]
    return dict(schema=1,base=selection.BASE_HASH,denominator=DEN,signals=SIGNALS,actions=ACTIONS,
                families=FAMILIES,folds=folds,rows=rows)


def summary(data):
    rows=data["rows"]
    for label in ("ordinary","vs","split","moreOrdinary","moreVS","fixed","adaptive"):
        total=[sum(r[label][j] for r in rows)/(DEN*len(rows)) for j in (0,1)]
        print(label,"distinct and eligible",*[round(x,5) for x in total])
    for label in ("split","fixed","vs","ordinary"):
        diff=[r["adaptive"][0]-r[label][0] for r in rows]
        print("adaptive vs",label,"wins ties losses",sum(x>0 for x in diff),diff.count(0),sum(x<0 for x in diff))
    print("decision totals",list(map(sum,zip(*(r["decisions"] for r in rows)))))
    print("rules",Counter(SIGNALS[x["rule"]["feature"]] if "feature" in x["rule"] else "constant" for x in data["folds"].values()))


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write",action="store_true",help="Write the local count-only summary.")
    args=parser.parse_args()
    data=calculate()
    content=json.dumps(data,separators=(",",":"),sort_keys=True).encode()+b"\n"
    if args.write:OUT.write_bytes(content)
    else:qa.require(content==OUT.read_bytes(),"Replay does not match the saved result.")
    summary(data)
    print("Summary SHA-256",qa.digest(content))

