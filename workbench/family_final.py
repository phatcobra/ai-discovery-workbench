"""Report only. Never accesses a provider. Keeps both strict and transport-aware records."""
import json,sys
from pathlib import Path
import family_wire as wire
import family_trial as f
import family_report as strict
from family_trial import raw,h,check

def collect():
    get=lambda name:strict.get(wire.OUT,name)
    check(get("contract")==wire.lock() and get("end")["attempts"]==8)
    updates={}
    for i,k in enumerate(f.CHAINS[2]):
        check(get(k+"-closed")["terminated"])
        ready=get(k+"-ready")
        check(ready["digest"]==f.MODELS[k][1])
        for t in (f.TASKS if i==0 else ["news"]):
            for r in ([2,3] if i==0 else [i+1]):
                ident=f"{k}-{t}-"+("single" if i==0 else "relay")+f"-{r}"
                entry=get(ident)
                begin=get(ident+"-start")
                check(entry["hash"]==begin["hash"])
                updates[ident]=dict(**entry,thinking=ready["thinking"],start=begin["time"],model=k)
    return updates

def replay(updates):
    d=wire.original()
    info=d["evidence"]
    check(len(updates)==8)
    for tag,row in updates.items():
        k,t,owner,r=tag.split("-")
        check(k==row["model"] and row["gpu"]>0 and
           ((owner=="single" and k=="glimmer" and t in f.TASKS and r in ("2","3")) or
            (owner=="relay" and r in ("2","3") and t=="news" and f.CHAINS[2][int(r)-1]==k)))
        info["inputs"][k if owner=="single" else "relay"][t][int(r)-1]=row
    # Keep the exact transport in evidence. Score only normalized submissions, rehashing the
    # real request against the complete normalized history for each of the 90 arm slots.
    for k,group in info["inputs"].items():
        for t,items in group.items():
            replies=[]
            for j,entry in enumerate(items):
                model=f.CHAINS[f.TASKS.index(t)][j] if k=="relay" else k
                check(entry["model"]==model and entry["gpu"]>0)
                body=f.request(model,t,replies,entry["thinking"])
                check(h(body)==entry["hash"],"Different feedback for "+k+" "+t)
                replies.append(wire.normalize(entry["reply"]))
            d["runs"][k][t]=f.old.loop(t,"feedback",replies)["history"]
    for t,chain in zip(f.TASKS,f.CHAINS):
        check(d["runs"]["relay"][t][0]==d["runs"][chain[0]][t][0])
        d["runs"]["solo"][t]=f.old.loop(t,"solo",[None]*3)["history"]
    d["strictScores"]=d["scores"]
    d["scores"]=strict.summarize(d["runs"])
    d["wire"]=wire.lock()
    d["wireHash"]=h(d["wire"])
    return d

def verify(d):
    sys.path.insert(0,str(f.ROOT/"tests"))
    from verify_families import audit
    print("Independent audit",audit(d))
    for k in [*strict.ARMS,"pool"]:
        print(k,list(d["scores"][k][m] for m in ("codes","patterns","exclusive","assisted","assistedCodes")),
              sum(int(r["invalid"]) for turns in d["runs"].get(k,{}).values() for r in turns),"unusable")

if __name__=="__main__":
    if sys.argv[1:]==["--collect"]:
        updates=collect()
        d=replay(updates)
        verify(d)
        with wire.NEW.open("xb") as dest:dest.write(raw(d))
    elif len(sys.argv)==1:
        d=json.loads(wire.NEW.read_bytes())
        inputs=d["evidence"]["inputs"]
        updates={f"glimmer-{t}-single-{r}":inputs["glimmer"][t][r-1] for t in f.TASKS for r in [2,3]}
        for r in (2,3):
            updates[f"{f.CHAINS[2][r-1]}-news-relay-{r}"]=inputs["relay"]["news"][r-1]
        check(raw(replay(updates))==raw(d))
        verify(d)
    else:raise SystemExit("Default offline replay or --collect after close.")

