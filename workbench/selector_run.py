"""Train-only selection, one fresh local evaluation, and default offline replay."""
import hashlib
import json
import random
import secrets
import subprocess
import sys
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

import transfer_eval as ev
import transfer_standard as standard
import transfer_worlds as worlds

HERE=Path(__file__).resolve().parent
LOCK=HERE/".lab"/"selector-v1"
RESULT=HERE/"selector-results.json"
SUMMARY=HERE/"selector-summary.json"
OLD=HERE/"transfer-results.json"
PRIOR="4db7b3681f40792af0b0c177c4af1b7b9f462d7b9c5c2c738e7306bc3881dcda"
FILES=("selector_run.py","selector_node.cjs","selector.js","transfer_eval.py","transfer_worlds.py",
       "transfer_node.cjs","branch-engine.js","transfer_standard.py")
ARMS=["greedy","search","selector","ensemble"]
N=20
TRAIN=24
TEST=96
B=5000
CONTRASTS=[(2,0),(2,1),(3,0),(3,1)]
SPEC=dict(version="selector-v1",families=worlds.FAMILY,perFamily=N,train=TRAIN,test=TEST,
          arms=ARMS,contrasts=[[ARMS[i],ARMS[j]] for i,j in CONTRASTS],bootstrap=B,
          primary="Switch policy minus the conventional three-split tree, by average task success.",
          second="Also compare against pure branch search and report unrestricted ensemble contrasts separately.",
          selector="Use search only with previous direct benefit, inside training ranges and median score advantage >= 0.05 over three fixed kernels.",
          ensemble="Separate cross-check. Highest median kernel score among all actions. Prefer greedy on ties.",
          success="Binary simulated success on every unseen situation. Search abstention scores zero.",
          interval="Resample whole problems within family. Percentile bounds with Bonferroni adjustment over 4 contrasts. Require lower >0 to claim gain.",
          novelty="Descriptive. Search chose an action absent from greedy, fixed, stump, and nearest.",
          exclusions="Disjoint parameter sets and signal vectors within family vs prior transfer, across tasks and between training and testing.",
          tuning="No score-based draws, retries, or use of test outcomes for proposals or fitting.")
enc=ev.encode
sha=ev.digest
check=ev.require


def utc():
    return datetime.now(timezone.utc).isoformat()


def save(path,v):
    with path.open("xb") as f:
        f.write(enc(v))


def contract():
    source_hashes={name:hashlib.sha256((HERE/name).read_text(encoding="utf8").encode()).hexdigest() for name in FILES}
    check(hashlib.sha256(OLD.read_bytes()).hexdigest()==PRIOR, "Prior evidence changed")
    return dict(files=source_hashes,prior=PRIOR,design=SPEC)


def exclusions():
    blocked={f:set() for f in worlds.FAMILY}
    ids=set()
    for r in json.loads(OLD.read_bytes())["remote"]["results"]:
        family=r["task"]["family"]
        if family not in blocked:
            check(family=="Workshop")
            continue
        ids.add(sha([family,r["task"]["parameters"]]))
        blocked[family].update(tuple(x) for x in r["x"])
        blocked[family].update(tuple(x) for x,_,_ in r["rows"])
    check(len(ids)==120)
    return ids,blocked


def draw(task,seed,count,blocked):
    forbidden=blocked[task["family"]]
    rows=worlds.draw(task,seed,count,sorted(forbidden))
    keys=set(map(tuple,rows))
    check(len(keys)==len(rows)==count and not keys&forbidden,"Matched prior or repeated signal vector")
    forbidden.update(keys)
    return rows


def train(seed):
    ids,blocked=exclusions()
    tasks,public=[],[]
    for f in worlds.FAMILY:
        for i in range(N):
            for attempt in range(1000):
                task=worlds.make_task(f,sha([seed,f,i,attempt]))
                key=sha([f,task["parameters"]])
                if key not in ids:
                    ids.add(key)
                    break
            else:
                raise ValueError("Cannot obtain a fresh problem")
            x=draw(task,sha([seed,f,i,"training"]),TRAIN,blocked)
            public.append(dict(id=f"S{len(public)+1:03}",x=x,y=ev.observations(task,x)))
            tasks.append(task)
    return tasks,public,blocked


def js(script,mode,payload):
    raw=subprocess.run(["node",str(HERE/script),mode],input=enc(payload),stdout=subprocess.PIPE,
                       cwd=HERE,check=True,timeout=90)
    return json.loads(raw.stdout)


def fit(public):
    search=js("transfer_node.cjs","fit",public)
    selector=js("selector_node.cjs","fit",[dict(x=r["x"],y=r["y"]) for r in public])
    models=[]
    for p,s,m in zip(public,search,selector,strict=True):
        original=dict(search=s,**ev.controls(p))
        ev.check_fit(p,original)
        models.append(dict(base=original,selector=m))
    return models


def predict(tasks,public,blocked,models,seed):
    # Final stage for which simulators are unavailable to the policy code.
    payload=[]
    choices=[]
    for task,p,m in zip(tasks,public,models,strict=True):
        x=draw(task,sha([seed,p["id"],"evaluation"]),TEST,blocked)
        actions=[ev.decisions(m["base"],v) for v in x]
        queries=[[v,a[1],a[0]] for v,a in zip(x,actions)]
        payload.append(dict(model=m["selector"],queries=queries))
        choices.append((x,actions))
    selected=js("selector_node.cjs","decide",payload)
    planned=[]
    for (x,actions),sel in zip(choices,selected,strict=True):
        tests=[]
        for v,base,opt in zip(x,actions,sel,strict=True):
            search,greedy,*others=base
            selector,ensemble,margin,direct,reason=opt
            check(selector in (greedy,search) and 0<=selector<3 and 0<=ensemble<3)
            if selector!=greedy:
                check(margin>=.05 and direct>=1 and reason=="supported switch")
            tests.append(dict(x=v,choices=[greedy,search,selector,ensemble],
                              unusual=search>=0 and search not in base[1:],margin=margin,direct=direct,reason=reason))
        planned.append(tests)
    return planned


def score(tasks,planned):
    rows=[]
    for task,tests in zip(tasks,planned,strict=True):
        labels=ev.observations(task,[r["x"] for r in tests])
        flags=[ev.wins(y,r["choices"]) for y,r in zip(labels,tests,strict=True)]
        rows.append(dict(family=task["family"],counts=list(map(sum,zip(*flags))),labels=labels))
    return rows


def triples(xs):
    return [sum(x>0 for x in xs),sum(x==0 for x in xs),sum(x<0 for x in xs)]


def stats(rows,planned):
    by_family=[[r for r in rows if r["family"]==f] for f in worlds.FAMILY]
    check(len(rows)==len(by_family)*N and all(len(g)==N for g in by_family))
    total=len(rows)*TEST
    sums=lambda group:list(map(sum,zip(*(r["counts"] for r in group))))
    groups=[dict(family=f,counts=sums(g),total=N*TEST) for f,g in zip(worlds.FAMILY,by_family)]
    draws=[[] for _ in CONTRASTS]
    rng=random.Random(237329)
    for _ in range(B):
        totals=sums([g[rng.randrange(N)] for g in by_family for i in range(N)])
        for out,(i,j) in zip(draws,CONTRASTS):
            out.append(totals[i]-totals[j])
    bound=int(B*.025/len(CONTRASTS))
    comparisons=[]
    for values,(i,j) in zip(draws,CONTRASTS):
        values.sort()
        gaps=[r["counts"][i]-r["counts"][j] for r in rows]
        comparisons.append(dict(a=ARMS[i],b=ARMS[j],delta=100*sum(gaps)/total,
                          lower=100*values[bound]/total,upper=100*values[-1-bound]/total,tasks=triples(gaps)))
    reasons=Counter()
    switched=[]
    declined=[]
    rare=dict(offered=0,adopted=0,worked=0,benefited=0,hurt=0)
    possible=0
    for row,tests in zip(rows,planned,strict=True):
        for y,t in zip(row["labels"],tests,strict=True):
            reasons[t["reason"]]+=1
            possible+=int(any(y))
            g,s,z,_=t["choices"]
            if s<0 or g==s:
                continue
            change=g!=z
            gap=int(y[s])-int(y[g])
            (switched if change else declined).append(gap)
            if t["unusual"]:
                rare["offered"]+=1
                if change:
                    rare["adopted"]+=1
                    rare["worked"]+=int(y[z])
                    rare["benefited"]+=int(gap>0)
                    rare["hurt"]+=int(gap<0)
    gain,tie,loss=triples(switched)
    missed,same,avoided=triples(declined)
    counts=sums(rows)
    check(counts[2]-counts[0]==gain-loss)
    switches=dict(changed=len(switched),gained=gain,lost=loss,tied=tie,declined=len(declined),
                  missedGains=missed,avoidedLosses=avoided,declinedTies=same)
    return dict(total=total,arms=ARMS,counts=counts,switches=switches,rare=rare,
                comparisons=comparisons,families=groups,reasons=dict(reasons),possible=possible)


def package(record):
    return {k:record[k] for k in ("protocol","lock","decisionHash","summary","times")}


def live(protocol):
    spec=contract()
    check(not sys.flags.optimize and protocol==sha(spec) and not RESULT.exists() and not SUMMARY.exists())
    LOCK.mkdir(parents=True,exist_ok=False)
    times=dict(protocol=utc())
    save(LOCK/"contract.json",dict(spec=spec,protocol=protocol,at=times["protocol"]))
    seed=secrets.token_hex(32)
    times["trainDraw"]=utc()
    tasks,public,blocked=train(seed)
    models=fit(public)
    check(spec==contract())
    joint=dict(protocol=protocol,training=sha(public),models=models)
    lock=sha(joint)
    times["lock"]=utc()
    save(LOCK/"fit.json",dict(fit=joint,lock=lock,seed=seed,at=times["lock"]))
    print("Policies locked",lock,flush=True)
    test=secrets.token_hex(32)
    times["testDraw"]=utc()
    planned=predict(tasks,public,blocked,models,test)
    decisions=sha(planned)
    times["decisions"]=utc()
    save(LOCK/"decisions.json",dict(planned=planned,decisionHash=decisions,seed=test,at=times["decisions"]))
    check(spec==contract())
    scores=score(tasks,planned)
    summary=stats(scores,planned)
    times["scored"]=utc()
    rec=dict(spec=spec,protocol=protocol,lock=lock,training=sha(public),decisionHash=decisions,summary=summary,
             trainSeed=seed,testSeed=test,times=times,tasks=tasks,public=public,models=models,planned=planned,rows=scores)
    save(RESULT,rec)
    save(SUMMARY,package(rec))
    print("Scored fresh tasks.",flush=True)


def replay():
    rec=json.loads(RESULT.read_bytes())
    spec=contract()
    check(rec["spec"]==spec and rec["protocol"]==sha(spec))
    check(rec["trainSeed"]!=rec["testSeed"])
    stamps=[rec["times"][k] for k in ("protocol","trainDraw","lock","testDraw","decisions","scored")]
    check(stamps==sorted(stamps))
    tasks,public,blocked=train(rec["trainSeed"])
    check(tasks==rec["tasks"] and public==rec["public"] and sha(public)==rec["training"])
    models=fit(public)
    check(models==rec["models"] and sha(dict(protocol=rec["protocol"],training=sha(public),models=models))==rec["lock"])
    planned=predict(tasks,public,blocked,models,rec["testSeed"])
    check(planned==rec["planned"] and sha(planned)==rec["decisionHash"])
    rows=score(tasks,planned)
    check(rows==rec["rows"] and stats(rows,planned)==rec["summary"])
    check(json.loads(SUMMARY.read_bytes())==package(rec))
    print("Replayed",len(rows),"new problems.",rec["summary"]["counts"])


if __name__=="__main__":
    if sys.argv[1:]==["--contract"]:
        print(sha(contract()))
    elif len(sys.argv)==3 and sys.argv[1]=="--once":
        live(sys.argv[2])
    elif len(sys.argv)==1:
        replay()
    else:
        raise SystemExit("Expected offline replay or --contract.")

