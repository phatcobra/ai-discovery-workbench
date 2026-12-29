"""Build or independently replay the frozen tournament. No cloud calls."""
import json
import sys
from collections import Counter

import family_repair as patch
import family_trial as f
from family_trial import check, h, raw
from local_tools import run_tool

OUT=f.ROOT/"family-results.json"
MODELS=list(f.MODELS)
TASKS=f.TASKS
ARMS=[*MODELS,"relay","solo"]

def get(folder,name):
    return json.loads((folder/(name+".json")).read_bytes())

def evidence():
    check(get(f.OUT,"protocol")==json.loads(raw(f.plan())))
    check(get(patch.OUT,"contract")==json.loads(raw(patch.plan())))
    job=[get(d,"end") for d in (f.OUT,patch.OUT)]
    check(job[0]["attempts"]<=87 and job[1]["attempts"]<=11)
    inputs={};meta={}
    def extract(k,t,i,relay=False):
        folder=patch.OUT if k=="glimmer" or (t=="news" and relay) else f.OUT
        tag=k+"-"+t+("-relay" if relay else "-single")+"-"+str(i+1)
        if not (folder/(tag+".json")).exists():
            return None
        a=get(folder,tag)
        b=get(folder,tag+"-start")
        ready=get(folder,k+"-ready")
        check(a["hash"]==b["hash"] and ready["digest"]==f.MODELS[k][1] and a["gpu"]>0)
        return {**a,"model":k,"thinking":ready["thinking"],"start":b["time"]}
    for k in MODELS:
        d=patch.OUT if k=="glimmer" else f.OUT
        meta[k]={"version": patch.VERSION if k=="glimmer" else f.base.SOURCE["version"],
                     "gpu": f.config(k)["gpu"],"closed": get(d,k+"-closed")["terminated"]}
        inputs[k]={t:[extract(k,t,j) for j in range(3)] for t in TASKS}
    inputs["relay"]={t:[inputs[chain[0]][t][0]]+[extract(chain[j],t,j,True) for j in (1,2)] for t,chain in zip(TASKS,f.CHAINS)}
    # Preserve and clearly label both handoffs from the failed Glimmer setup, never used to rank.
    interrupted=[]
    for i,k in enumerate(("llama3","granite"),2):
        tag=f"{k}-news-relay-{i}"
        if (f.OUT/(tag+".json")).is_file():
            r=get(f.OUT,tag)
            interrupted.append({**r,"model":k,"thinking":get(f.OUT,k+"-ready")["thinking"],"start":get(f.OUT,tag+"-start")["time"]})
    check(all(get(d,k+"-closed")["terminated"] for d,keys in ((f.OUT,MODELS),(patch.OUT,f.CHAINS[2])) for k in keys))
    return {"inputs": inputs,"meta": meta,"job": job,"interrupted": interrupted}

def history(t,inputs,expected):
    replies=[]
    for i,entry in enumerate(inputs):
        if entry is not None:
            check(entry["model"]==expected[i] and entry["gpu"]>0)
            check(entry["hash"]==h(f.request(expected[i],t,replies,entry["thinking"])),"Prompt mismatch")
        replies.append(entry["reply"] if entry else f.MISSING)
    return f.old.loop(t,"feedback",replies)["history"]

def distinct(run,origin):
    candidates={}
    for t in TASKS:
        for turn in run[t]:
            for r in turn["rows"]:
                if r["status"] in ("duplicate","valid") and (origin=="all" or r["via"]==origin):
                    candidates[(t,r["key"])]=(t,tuple(r["passes"]))
    return candidates

def summarize(runs):
    pure={k:distinct(v,"model") for k,v in runs.items()}
    combined={k:distinct(v,"all") for k,v in runs.items()}
    for m in (pure,combined):
        m["pool"]={code:behavior for k in MODELS for code,behavior in m[k].items()}
    owners=Counter(x for k in MODELS for x in set(pure[k].values()))
    scores={}
    for k in (*ARMS,"pool"):
        pats=set(pure[k].values())
        scores[k]={"codes": len(pure[k]),"patterns": len(pats),
            "exclusive": sum(owners[x]==1 for x in pats) if k in MODELS else 0,
            "assisted": len(set(combined[k].values())),"assistedCodes": len(combined[k])}
    return scores

def derive(info):
    p=f.plan()
    check(h(p)==patch.ORIG)
    runs={}
    for k in ARMS:
        runs[k]={}
        for i,t in enumerate(TASKS):
            if k=="solo":
                runs[k][t]=f.old.loop(t,"solo",[None]*3)["history"]
            else:
                keys=f.CHAINS[i] if k=="relay" else [k]*3
                runs[k][t]=history(t,info["inputs"][k][t],keys)
                if k=="relay":check(runs[k][t][0]==runs[keys[0]][t][0])
    prior=[f.MISSING]
    for entry in info["interrupted"]:
        check(h(f.request(entry["model"],"news",prior,entry["thinking"]))==entry["hash"])
        prior.append(entry["reply"])
    return {"protocol": h(p),"plan": p,"amendment": patch.plan(),"amendmentHash": h(patch.plan()),
                "evidence": info,"runs": runs,"scores": summarize(runs)}

def main():
    if sys.argv[1:]==["--collect"]:
        r=derive(evidence())
        with OUT.open("xb") as dest:dest.write(raw(r))
    elif len(sys.argv)==1:
        r=json.loads(OUT.read_bytes())
        check(raw(r)==raw(derive(r["evidence"])),"Replay differs")
    else:raise ValueError("Use --collect once after both jobs close or no flags to replay.")
    for k in (*ARMS,"pool"):
        print(k,r["scores"][k],sum(int(q["invalid"]) for rounds in r["runs"].get(k,{}).values() for q in rounds),"invalid")
    verification = run_tool([sys.executable,"-B","tests/verify_families.py"], cwd=f.ROOT, timeout=120)
    print(verification.stdout.decode("utf8"), end="")

if __name__=="__main__":main()
