"""Private three-problem dev experiment. CLI only checks or replays. No cloud CLI switch."""
import argparse
from datetime import datetime, timezone
from hashlib import sha256
import json
import os
from pathlib import Path
import subprocess
import time

import modal_trial as base
from probe_run import ROOT, save
from structured_trial import digest

OUT=ROOT/".lab"/"modal-loop-v1"
RESULT=ROOT/"feedback-results.json"
TASKS=("routes","stock","news")
ARMS=("repeat","feedback")
APP="private-proposal-loop-v1"
EXPECTED="83c19d12c9ac047c4e70fc7d5f685304b0078d84a25b2bc9e6959cb83087688f"
require=base.require
DRIVER="""const e=require('./feedback-engine');const q=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
e.run(q.id,q.arm,q.replies).then(out=>process.stdout.write(JSON.stringify(out))).catch(()=>process.exitCode=1);"""


def loop(task,arm,replies):
    env={k:v for k,v in os.environ.items() if k.upper() not in ("NODE_OPTIONS","NODE_PATH")}
    raw=json.dumps(dict(id=task,arm=arm,replies=replies),allow_nan=False).encode()
    out=subprocess.run(["node","-e",DRIVER],input=raw,cwd=ROOT,env=env,check=True,timeout=20,
                       capture_output=True,creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
    return base.decode(out.stdout.decode("utf8"))


def schedule(index):
    return [(1,"shared")]+[(r,k) for r in (2,3) for k in (ARMS if (r+index)%2==0 else ARMS[::-1])]


def prepare():
    files=("probe-study.js","probe-fixed.js","probe-routes.js","probe-stock.js","probe-news.js","feedback-engine.js")
    hashes={k:sha256((ROOT/k).read_text(encoding="utf8").encode()).hexdigest() for k in files}
    tasks=[]
    for i,task in enumerate(TASKS):
        a=loop(task,"repeat",[])
        b=loop(task,"feedback",[])
        require(a["next"]==b["next"] and a["format"]==b["format"],"Inputs differ.")
        tasks.append(dict(id=task,question=a["next"],format=a["format"],order=[list(p) for p in schedule(i)]))
    return dict(version="proposal-loop-v1",split="dev",tasks=tasks,code=hashes,
        model=base.SOURCE,image=base.IMAGE,gpu="L4",seconds=900,rounds=3,seeds=[42,43,44],
        calls=15,retries=0,checks_per_round=52,ledger="One shared first reply. Rotate order of later paired requests.",
        primary="Cumulative distinct valid nondefault raw model codes after three rounds with feedback vs repeated requests.",
        secondary="Final shortlist coverage with control, groups and unique eligible trials under equal ceilings. Compare software only.",
        score="Up to four. Maximize coverage, groups, new behavior patterns, size, then minimize code length. Lexical tie break.",
        incomplete="Invalid or truncated response contributes no proposals. Mark that task and combined model comparison incomplete.",
        limits="Finite development cases. Known prior trials. No holdout. Different proposal contract from the archived nine.")


def check(plan):
    require(digest(plan)==EXPECTED and plan==prepare(),"Inputs or scoring contract changed.")


def request(plan,task,round_no,arm,hist):
    kind="repeat" if arm=="shared" else arm
    state=loop(task,kind,hist[kind])
    prompt=state["next"]
    require(len(hist[kind])==round_no-1 and 0<len(prompt.encode())<=6500,"Unplanned input.")
    options=dict(base.SOURCE["options"],seed=plan["seeds"][round_no-1])
    return dict(base.ollama.chat_body(dict(base.SOURCE,options=options),prompt),format=state["format"])


def execute(plan,folder,remote=None):
    """Generate once, or replay entirely from local bytes. Rebuild every feedback prompt."""
    check(plan)
    folder=Path(folder)
    live=remote is not None
    if live:
        save(folder/"attempt.json",dict(protocol=EXPECTED))
        remote.setup()
    else:
        require(read(folder/"attempt.json")==dict(protocol=EXPECTED),"Wrong attempt.")
    count=0
    tasks=[]
    for i,task in enumerate(TASKS):
        hist={a:[] for a in ARMS}
        for round_no,arm in schedule(i):
            count+=1
            require(count<=15,"Call limit.")
            body=request(plan,task,round_no,arm,hist)
            marker=dict(attempt=count,task=task,round=round_no,arm=arm,request=digest(body))
            start=folder/f"{count:02d}.started.json"
            end=folder/f"{count:02d}.response.json"
            if live:
                remote.check_model()
                save(start,marker)
                then=time.monotonic()
                raw=remote.rpc("/api/chat",body)
                reply=base.ollama.parse_reply(base.SOURCE,raw)
                save(end,dict(reply=reply,seconds=round(time.monotonic()-then,3)))
                gpu=remote.check_model(running=True)
                save(folder/f"{count:02d}.gpu.json",dict(size_vram=gpu))
                print(count,task,arm,"round",round_no,reply["done_reason"],flush=True)
            else:
                require(read(start)==marker,"Changed request or order.")
                gpu=read(folder/f"{count:02d}.gpu.json")["size_vram"]
                require(type(gpu) is int and gpu>0,"Missing GPU record.")
                reply=read(end)["reply"]
            for target in (ARMS if arm=="shared" else (arm,)):
                hist[target].append(reply)
        arms={a:loop(task,a,replies)["history"] for a,replies in {**hist,"solo":[None]*3}.items()}
        require(arms["repeat"][0]==arms["feedback"][0],"Unequal first round.")
        for k in ARMS:
            require(len(arms[k])==3 and all(len(x["rows"])<=52 for x in arms[k]),"Check limit exceeded.")
        tasks.append(dict(id=task,arms=arms,complete=all(not r["invalid"] for k in ARMS for r in arms[k])))
    require(count==15,"Incomplete run.")
    complete=all(t["complete"] for t in tasks)
    return dict(protocol=EXPECTED,contract=plan,tasks=tasks,
                raw_totals={k:sum(t["arms"][k][-1]["raw"]["distinct"] for t in tasks) for k in ARMS} if complete else None)


def read(path):
    return base.decode(path.read_text(encoding="utf8"))


def stamp():
    return dict(utc=datetime.now(timezone.utc).isoformat())


def launch(modal,folder=OUT):
    """One fresh sandbox for an explicitly authorized run. Never resume a prior folder."""
    plan=prepare()
    check(plan)
    require(modal.__version__=="1.6.4","Different Modal runtime.")
    folder=Path(folder)
    folder.mkdir(exist_ok=False,parents=True)
    save(folder/"protocol.json",plan)
    save(folder/"started.json",stamp())
    finished=False
    box=None
    try:
        image=modal.Image.from_registry(base.IMAGE,setup_dockerfile_commands=["ENTRYPOINT []"])
        app=modal.App(APP)
        with app.run():
            try:
                box=modal.Sandbox.create("/bin/ollama","serve",app=app,image=image,gpu="L4",
                    timeout=plan["seconds"],cpu=(2,2),memory=(8192,8192),
                    env={"OLLAMA_HOST":"127.0.0.1:11434","OLLAMA_NO_CLOUD":"1","OLLAMA_NUM_PARALLEL":"1"})
                print("Single private GPU sandbox started.",flush=True)
                result=execute(plan,folder,base.Remote(box))
                save(folder/"result.json",result)
                finished=True
            finally:
                if box is not None:
                    box.terminate(wait=True)
                    save(folder/"terminated.json",stamp())
    finally:
        save(folder/"closed.json",dict(complete=finished,requested=len(list(folder.glob("*.started.json"))),
             termination_confirmed=(folder/"terminated.json").exists()))


def verify(folder=OUT):
    folder=Path(folder)
    require(read(folder/"closed.json")==dict(complete=True,requested=15,termination_confirmed=True)
            and (folder/"terminated.json").is_file(),"Run did not close normally.")
    for pattern in ("*.started.json","*.response.json","*.gpu.json"):
        require(len(list(folder.glob(pattern)))==15,"Missing or extra records.")
    result=execute(read(folder/"protocol.json"),folder)
    require(result==read(folder/"result.json"),"Replay disagrees with saved history.")
    return result


if __name__=="__main__":
    arg=argparse.ArgumentParser(description=__doc__)
    arg.add_argument("--verify",action="store_true")
    arg.add_argument("--export",action="store_true")
    args=arg.parse_args()
    p=prepare()
    print("Protocol",digest(p))
    check(p)
    if args.verify or args.export:
        report=verify()
        if args.export:
            with RESULT.open("x",encoding="utf8",newline="\n") as f:
                json.dump(report,f,ensure_ascii=False,allow_nan=False,separators=(",",":"))
                f.write("\n")
        if RESULT.exists():require(read(RESULT)==report,"Dashboard results changed.")
        print("Offline replay verified",report["raw_totals"])
        for t in report["tasks"]:
            print(t["id"],"complete",t["complete"])
            for k,h in t["arms"].items():
                print(k,"raw",[r["raw"]["distinct"] for r in h],"pool",[r["kept"]["distinct"] for r in h],
                      "kept",h[-1]["kept"]["items"],"covered",len(h[-1]["kept"]["covered"]),"checks",sum(len(r["rows"]) for r in h))
    else:print("Plan verified. No provider access.")

