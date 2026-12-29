"""Frozen scoring contract. Pure replays never request a model or read any project data."""
import hashlib
import json
import random
from itertools import product
import transfer_standard as standard
import transfer_worlds as worlds

ARMS = ["search","greedy","nearest","stump","fixed"]
PER_FAMILY, TRAIN, TEST, RESAMPLES = 20, 24, 96, 5000
SPEC = dict(version="rule-transfer-1", families=worlds.FAMILY, perFamily=PER_FAMILY,
    train=TRAIN, test=TEST, arms=ARMS, primary="greedy", metric="mean binary success over equally sized tasks",
    threshold="Claim a win over all comparators only if every simultaneous lower bound is above zero.",
    interval="Resample whole tasks within each family 5000 times. Two-sided percentile bounds, Bonferroni over four contrasts.",
    bootstrap=RESAMPLES, noWinner="Abstain and score zero if the search has no observed win.",
    coverage="All test situations including impossible cases and ties, no filtering, no retuning.",
    workshop="Separate, all other 96 pairs, two unknown observations earn zero credit.",
    novelty="Report choices absent from all four baselines, exclusive wins, and cases missed when all four succeed. Descriptive only.")
WORKSHOP = dict(id="Workshop",x=[[6,1],[6,3],[18,1],[18,3]],
                y=[[True,False,None],[True,None,False],[False,False,True],[False,True,False]])

def encode(v):
    return json.dumps(v,allow_nan=False,ensure_ascii=True,sort_keys=True,separators=(",",":")).encode()

def digest(v):
    return hashlib.sha256(encode(v)).hexdigest()

def require(condition,message="Unexpected experiment data"):
    if not condition:
        raise ValueError(message)

def observations(task,x):
    y=[worlds.evaluate(task,v) for v in x]
    require(all(len(row)==3 and all(type(t) is bool for t in row) for row in y))
    return y

def build(seed):
    """Only the per-task X/Y and an opaque ID are released to learners."""
    require(len(worlds.FAMILY)==6 and len(set(worlds.FAMILY))==6)
    tasks=[worlds.workshop()]
    public=[WORKSHOP]
    used=set()
    for family in worlds.FAMILY:
        for i in range(PER_FAMILY):
            key=digest([seed,family,i])
            for trial in range(1000):
                task=worlds.make_task(family,digest([key,"world",trial]))
                identity=digest([family,task["parameters"]])
                if identity not in used:
                    used.add(identity)
                    break
            else:
                raise ValueError("Too few distinct tasks")
            x=worlds.draw(task,digest([key,"training"]),TRAIN,[])
            require(len(set(map(tuple,x)))==len(x)==TRAIN)
            public.append(dict(id=f"P{len(public):03}",x=x,y=observations(task,x)))
            tasks.append(task)
    return tasks,public

def controls(row):
    return standard.fit(row["x"],[[v is True for v in label] for label in row["y"]])

def search_action(tree,x):
    if tree is None:
        return -1
    splits=0
    while isinstance(tree,list):
        j,threshold,left,right=tree
        splits+=1
        require(splits<=3 and type(j) is int and 0<=j<len(x))
        tree=left if x[j]<=int(threshold) else right
    require(type(tree) is int and tree in range(3))
    return tree

def decisions(models,x):
    return [search_action(models["search"]["tree"],x)]+[standard.predict(k,models[k],x) for k in ARMS[1:]]

def wins(labels,choices):
    return [int(v>=0 and labels[v] is True) for v in choices]

def check_fit(train,models):
    require(set(models)==set(ARMS))
    expected=controls(train)
    require(all(encode(models[k])==encode(v) for k,v in expected.items()),"Baseline changed")
    tree=models["search"]["tree"]
    def size(t):
        if not isinstance(t,list):
            require(t in (0,1,2) and type(t) is int)
            return 0
        j,cut,a,b=t
        require(type(j) is int and 0<=j<len(train["x"][0]) and cut in {str(x[j]) for x in train["x"]})
        return 1+size(a)+size(b)
    if tree is None:
        require(not any(any(y) for y in train["y"]))
    else:
        require(size(tree)<=3)
    trainwins=[wins(y,decisions(models,x)) for x,y in zip(train["x"],train["y"],strict=True)]
    scores=list(map(sum,zip(*trainwins)))
    require(scores[0]==models["search"]["hits"])
    return scores

def validate(public,freeze,protocol):
    require(freeze["protocol"]==protocol and digest(public)==freeze["training"])
    return [check_fit(p,m) for p,m in zip(public,freeze["models"],strict=True)]

def evaluate(tasks,public,freeze,test_seed,dev_scores):
    results=[]
    for task,p,models,dev in zip(tasks,public,freeze["models"],dev_scores,strict=True):
        prior=set(map(tuple,p["x"]))
        if p["id"]=="Workshop":
            unseen=[list(x) for x in product(range(4,29),range(1,5)) if x not in prior]
        else:
            unseen=worlds.draw(task,digest([test_seed,"test",p["id"]]),TEST,p["x"])
        require(len(set(map(tuple,unseen)))==len(unseen)==TEST and prior.isdisjoint(map(tuple,unseen)),"Overlap or missing cases")
        # Commit to actions before evaluating even the first outcome of this task.
        choices=[decisions(models,x) for x in unseen]
        ys=observations(task,unseen)
        rows=list(map(list,zip(unseen,ys,choices)))
        scores=list(map(sum,zip(*(wins(y,a) for _,y,a in rows))))
        results.append(dict(**p,task=task,models=models,dev=dev,rows=rows,scores=scores))
    return results

def totals(rows,field="scores"):
    return list(map(sum,zip(*(m[field] for m in rows))))

def stats(results):
    """Paired whole-problem differences. Intervals are in percentage points."""
    primary=results[1:]
    groups=[[r for r in primary if r["task"]["family"]==f] for f in worlds.FAMILY]
    require(all(len(g)==PER_FAMILY for g in groups) and len(primary)==PER_FAMILY*len(groups))
    n=len(primary)*TEST
    rng=random.Random(772094)
    boot=[[] for k in ARMS[1:]]
    for _ in range(RESAMPLES):
        draws=[g[rng.randrange(PER_FAMILY)] for g in groups for i in range(PER_FAMILY)]
        count=totals(draws)
        for b,other in zip(boot,count[1:]):
            b.append(count[0]-other)
    metrics=[]
    low=int(RESAMPLES*0.025/len(boot))
    for j,values in enumerate(boot,1):
        values.sort()
        by_task=[r["scores"][0]-r["scores"][j] for r in primary]
        by_case=[int(y[a[0]])-int(y[a[j]]) if a[0]!=-1 else -int(y[a[j]]) for r in primary for _,y,a in r["rows"]]
        require(sum(by_task)==sum(by_case))
        tally=lambda d:[sum(x>0 for x in d),sum(x==0 for x in d),sum(x<0 for x in d)]
        metrics.append(dict(arm=ARMS[j],delta=sum(by_task)*100/n,lower=values[low]*100/n,upper=values[-1-low]*100/n,
                            tasks=tally(by_task),cases=tally(by_case)))
    rare=dict(different=0,differentPass=0,exclusive=0,reverse=0,abstain=0)
    for problem in primary:
        for _,y,a in problem["rows"]:
            ours,*others=wins(y,a)
            unusual=a[0]>=0 and a[0] not in a[1:]
            rare["different"]+=int(unusual)
            rare["differentPass"]+=int(unusual and ours)
            rare["exclusive"]+=int(ours and not any(others))
            rare["reverse"]+=int(not ours and all(others))
            rare["abstain"]+=int(a[0]<0)
    return dict(total=n,counts=totals(primary),training=totals(primary,"dev"),metrics=metrics,rare=rare,
                possible=sum(any(y) for p in primary for _,y,a in p["rows"]),
                verdict="win" if all(c["lower"]>0 for c in metrics) else
                        "behind" if any(c["upper"]<0 for c in metrics) else "inconclusive")

