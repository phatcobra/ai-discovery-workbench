"""One-shot Modal experiment, no inference by default. Uses the established search loop."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from datetime import datetime,timezone
import sys,time,hashlib,json
import loop_trial as old
import modal_trial as base
import ollama_local as ollama

ROOT=Path(__file__).resolve().parent
OUT=ROOT/".lab"/"nine-family-v1"
APP="private-nine-loop-v1"
TASKS=("routes","stock","news")
# One independent chain per task. Each member gets exactly one turn in the relay.
CHAINS=(("qwen","deepseek","llama1"),("gemma","mistral","phi"),("glimmer","llama3","granite"))
MODELS={
 "qwen":("qwen3.5:4b","d8b0f5e9760cd1682034f292d7ef72ec46f432149be0df7574bf2d6e92e38c04","Qwen"),
 "gemma":("gemma4:12b","6114515d63c17436a7c0417d82820ac65ad643e2806c5a3c89cb62846436ed0b","Gemma"),
 "llama3":("llama3.2:3b","a80c4f17acd55265feec403c7aef86be0c25983ab279d83f3bcd3abbcb5b8b72","Llama"),
 "llama1":("llama3.2:1b","baf6a787fdffd633537aa2eb51cfd54cb93ff08e28040095462bb63daf552878","Llama"),
 "mistral":("mistral:7b","6577803aa9a036369e481d648a2baebb381ebc6e897f2bb9a766a2aa7bfbc1cf","Mistral"),
 "phi":("phi4-mini:3.8b","78fad5d182a7c33065e153a5f8ba210754207ba9d91973f57dffa7f487363753","Phi"),
 "deepseek":("deepseek-coder-v2:16b","63fb193b3a9b4322a18e8c6b250ca2e70a5ff531e962dbf95ba089b2566f2fa5","DeepSeek"),
 "granite":("granite3.3:8b","fd429f23b90980ed1bef53b990894e7b0199331f6ae90c5650240a7d5b70f1f7","Granite"),
 "glimmer":("muse-glimmer:30b","de878ce33ad81d060001db1469a02eebe4d86f0ad58cfe52dc062fdcbe4464c1","Muse Glimmer")
}
MISSING=dict(text="",done_reason="missing",eval_count=None,prompt_eval_count=None)
OPTIONS=dict(temperature=0.3,num_ctx=4096,num_predict=192)
def config(k):
    return dict(gpu="L40S",memory=16384,seconds=900) if k=="glimmer" else dict(gpu="L4",memory=8192,seconds=540)

def ceiling():
    return sum((dict(L4=.000206,L40S=.000553)[v["gpu"]]+2*.00003942+v["memory"]/1024*.00000667)*v["seconds"] for v in map(config,MODELS))

def check(cond,message="Protocol mismatch"):
    if not cond:raise ValueError(message)

def stamp():return datetime.now(timezone.utc).isoformat()
def raw(obj):return json.dumps(obj,sort_keys=True,ensure_ascii=True,allow_nan=False,separators=(",",":")).encode()
def h(obj):return hashlib.sha256(raw(obj)).hexdigest()
def put(name,v):
    with (OUT/(name+".json")).open("xb") as f:f.write(raw(v))

def plan():
    check(len(MODELS)==9 and sorted(sum(CHAINS,()))==sorted(MODELS) and .27724396+ceiling()<2.6)
    files=["family_trial.py","feedback-engine.js","probe-study.js","probe-routes.js","probe-stock.js","probe-news.js","probe-fixed.js","loop_trial.py","modal_trial.py","ollama_local.py"]
    return dict(version="nine-family-v1",models=MODELS,chains=dict(zip(TASKS,CHAINS)),image=base.IMAGE,versionOllama=base.SOURCE["version"],
        sizes={k:config(k) for k in MODELS},options=OPTIONS,seeds=[42,43,44],maxCalls=87,attemptsPerRequest=1,
        first={t:old.loop(t,"feedback",[]) for t in TASKS},hashes={n:hashlib.sha256((ROOT/n).read_text(encoding="utf8").encode()).hexdigest() for n in files},
        design="Each model and the relay have 36 raw slots. Relay shares round 1 per task and uses a different model for rounds 2 and 3 with the previous models' feedback. No invalid response replacement. Compare software-only and full union separately.",
        primary="Distinct verified raw behavior signatures, task plus ordered set of successfully handled scenario changes. Exclude baseline codes, prohibited codes and invalid trials. One point per signature. Count identical behavior once even across implementations.",
        secondary="Also show canonical codes, cross-model exclusive patterns, changes covered and software-assisted discoveries. Favor no model if tied. Pool all nine separate from relay. Missing or unusable rounds stay empty and make that run incomplete.",
        switch="For each known change, keep the control if it passes, else take the shortest passing verified candidate with lexical tiebreak or report no solution. No clairvoyance claim.",
        context="Synthetic development cases. No new independent holdout claim. Separate unseen selector study.")

def request(k,t,previous,thinking):
    state=old.loop(t,"feedback",previous)
    check(len(previous)<3 and state["next"] and len(state["next"].encode())<6500)
    src=dict(model=MODELS[k][0],think=False if thinking else None,options=dict(OPTIONS,seed=42+len(previous)))
    return dict(ollama.chat_body(src,state["next"]),format=state["format"])

def identity(remote,k,running=False):
    items=remote.rpc("/api/ps" if running else "/api/tags")["models"]
    model,digest,_=MODELS[k]
    rows=[v for v in items if v.get("name")==model]
    check(len(rows)==1 and rows[0]["digest"]==digest and ollama._local(rows[0]),"Model identity mismatch")
    if running:check(type(rows[0].get("size_vram")) is int and rows[0]["size_vram"]>0,"GPU residency unavailable")
    return rows[0].get("size_vram")

def pull(remote,k):
    remote.execute("/bin/bash","-c",
        "for i in {1..30}; do if (exec 3<>/dev/tcp/127.0.0.1/11434) 2>/dev/null; then exit 0; fi; sleep 1; done; exit 1",
        timeout=35)
    check(remote.rpc("/api/version")["version"]==base.SOURCE["version"],"Server version changed")
    model=MODELS[k][0]
    remote.execute("/bin/ollama","pull",model,timeout=560 if k=="glimmer" else 325)
    identity(remote,k)
    info=remote.rpc("/api/show",dict(model=model))
    check(ollama._local(info) and "completion" in info.get("capabilities",[]),"Unsupported Ollama profile")
    return "thinking" in info["capabilities"]

def infer(remote,k,t,hist,think,relay=False):
    prefix=k+"-"+t+("-relay" if relay else "-single")+"-"+str(len(hist)+1)
    body=request(k,t,hist,think)
    put(prefix+"-start",dict(hash=h(body),time=stamp()))
    start=time.monotonic()
    answer=remote.rpc("/api/chat",body)
    check(ollama._local(answer) and ollama._local(answer["message"]))
    reply=ollama.parse_reply(dict(model=MODELS[k][0]),answer)
    gpu=identity(remote,k,True)
    put(prefix,dict(reply=reply,seconds=round(time.monotonic()-start,3),hash=h(body),gpu=gpu))
    return reply

def model_job(modal,app,image,k,task,prev):
    cfg=config(k)
    put(k+"-start",dict(at=stamp(),config=cfg))
    box=None
    shared=None
    phase="startup"
    try:
        box=modal.Sandbox.create("/bin/ollama","serve",app=app,image=image,gpu=cfg["gpu"],timeout=cfg["seconds"],
            cpu=(2,2),memory=(cfg["memory"],cfg["memory"]),
            env={"OLLAMA_HOST":"127.0.0.1:11434","OLLAMA_NO_CLOUD":"1","OLLAMA_NUM_PARALLEL":"1"})
        phase="model pull or validation"
        think=pull(base.Remote(box),k)
        remote=base.Remote(box)
        put(k+"-ready",dict(thinking=think,at=stamp(),digest=MODELS[k][1]))
        phase="generation"
        histories={t:[] for t in TASKS}
        for round_no in range(3):
            for t in TASKS:
                reply=infer(remote,k,t,histories[t],think)
                histories[t].append(reply)
                if not round_no and not prev and task==t:shared=reply
            if round_no==0 and prev:
                shared=infer(remote,k,task,prev,think,True)
            print(k,"round",round_no+1,"complete",flush=True)
    except Exception as e:
        put(k+"-error",dict(phase=phase,kind=type(e).__name__,at=stamp()))
        print(k,phase,type(e).__name__,"Stopped without retry.",flush=True)
    finally:
        if box is not None:
            box.terminate(wait=True)
            put(k+"-closed",dict(terminated=True,at=stamp()))
    return shared or MISSING

def launch(expected):
    import modal
    p=plan()
    check(not sys.flags.optimize and modal.__version__=="1.6.4" and h(p)==expected,"Unfrozen configuration")
    OUT.mkdir(exist_ok=False,parents=True)
    put("protocol",p)
    print("Frozen",expected,"maximum modeled compute",round(ceiling(),5),flush=True)
    app=modal.App(APP)
    image=modal.Image.from_registry(base.IMAGE,setup_dockerfile_commands=["ENTRYPOINT []"])
    def chain(task,keys):
        hist=[]
        for k in keys:
            hist.append(model_job(modal,app,image,k,task,hist))
    with app.run():
        put("identity",dict(app=app.app_id,start=stamp()))
        with ThreadPoolExecutor(3) as workers:
            futures=[workers.submit(chain,t,keys) for t,keys in zip(TASKS,CHAINS)]
            for f in futures:f.result()
    count=len(list(OUT.glob("*-*-*-*-start.json")))
    check(count<=87)
    put("end",dict(at=stamp(),attempts=count,closed=len(list(OUT.glob("*-closed.json")))))
    print("Done.",count,"generation attempts.",flush=True)

if __name__=="__main__":
    if len(sys.argv)==3 and sys.argv[1]=="--once-modal":launch(sys.argv[2])
    elif len(sys.argv)==1:print(h(plan()),"maximum modeled compute",ceiling())
    else:raise SystemExit("Run without options for the no-provider protocol check.")

