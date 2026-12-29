"""Compatibility amendment for a model with no generated output. Never reuse as a retry loop."""
from pathlib import Path
import sys,hashlib,json
import family_trial as f
from family_trial import check,base
ORIGINAL=f.OUT
OUT=f.ROOT/".lab"/"nine-family-glimmer-v1"
IMAGE="ollama/ollama@sha256:57d60e686821ea81a7748a3ec8141308c8b8f95b27105713954abf7a6529e700"
VERSION="0.32.15"
APP="private-glimmer-loop-v1"
ORIG="6d5ae2c627777b5978dfae2fca7e7b7d7b792088d7113b6fbdcad6c300074998"
def plan():
    return dict(original=ORIG,image=IMAGE,version=VERSION,
       reason="Original Glimmer tag requires 0.32.8 or newer. No first proposal. Replace only the incomplete news relay and Glimmer individual.",
       design="Same weights, codes, options and scoring. Glimmer 0.32.15, relay partners use their original 0.32.6. Superseded news handoffs excluded. No selection by score.",
       maxCalls=11,seconds=[900,390,390],memory=[24576,8192,8192],
       code=hashlib.sha256(Path(__file__).read_text(encoding="utf8").encode()).hexdigest())
def check_limits():
    original=json.loads((ORIGINAL/"protocol.json").read_bytes())
    check(f.h(original)==f.h(f.plan())==ORIG)
    check((ORIGINAL/"glimmer-error.json").exists() and not (ORIGINAL/"glimmer-ready.json").exists())
    check(not any(ORIGINAL.glob("glimmer-*-single-*.json")))
    from datetime import datetime as dt
    t=[dt.fromisoformat(json.loads((ORIGINAL/("glimmer-"+k+".json")).read_bytes())["at"]) for k in ("start","closed")]
    check(0<(t[1]-t[0]).total_seconds()<30)
    limit=.27724396+(8*540+2*390)*.0003382+30*.00073856+900*.00079192
    check(limit<2.8)
    return limit
def run(code):
    import modal
    check(code==f.h(plan()) and not sys.flags.optimize and modal.__version__=="1.6.4")
    limit=check_limits()
    OUT.mkdir(exist_ok=False,parents=True)
    f.OUT=OUT
    f.put("contract",plan())
    print("Amendment",code,"modeled project maximum",limit,flush=True)
    app=modal.App(APP)
    with app.run():
        f.put("identity",dict(app=app.app_id,start=f.stamp()))
        hist=[]
        for i,k in enumerate(f.CHAINS[2]):
            original=i!=0
            image=modal.Image.from_registry(base.IMAGE if original else IMAGE,setup_dockerfile_commands=["ENTRYPOINT []"])
            f.put(k+"-start",dict(at=f.stamp()))
            box=None
            try:
                box=modal.Sandbox.create("/bin/ollama","serve",app=app,image=image,gpu="L4" if original else "L40S",
                   timeout=plan()["seconds"][i],cpu=(2,2),memory=(plan()["memory"][i],)*2,
                   env={"OLLAMA_HOST":"127.0.0.1:11434","OLLAMA_NO_CLOUD":"1","OLLAMA_NUM_PARALLEL":"1"})
                remote=base.Remote(box)
                if original:
                    think=f.pull(remote,k)
                else:
                    remote.execute("/bin/bash","-c",
                    "for i in {1..30}; do if (exec 3<>/dev/tcp/127.0.0.1/11434) 2>/dev/null; then exit 0; fi; sleep 1; done; exit 1",timeout=35)
                    check(remote.rpc("/api/version")["version"]==VERSION,"Ollama patch mismatch")
                    remote.execute("/bin/ollama","pull",f.MODELS[k][0],timeout=570)
                    f.identity(remote,k)
                    info=remote.rpc("/api/show",dict(model=f.MODELS[k][0]))
                    check(f.ollama._local(info) and "completion" in info["capabilities"])
                    think="thinking" in info["capabilities"]
                f.put(k+"-ready",dict(thinking=think,at=f.stamp(),digest=f.MODELS[k][1]))
                if not original:
                    histories={t:[] for t in f.TASKS}
                    for r in range(3):
                        for t in f.TASKS:
                            histories[t].append(f.infer(remote,k,t,histories[t],think))
                        print(k,"round",r+1,flush=True)
                    hist.append(histories["news"][0])
                else:
                    hist.append(f.infer(remote,k,"news",hist,think,True))
                    print(k,"relay complete",flush=True)
            finally:
                if box is not None:
                    box.terminate(wait=True)
                    f.put(k+"-closed",dict(terminated=True,at=f.stamp()))
    f.put("end",dict(at=f.stamp(),attempts=len(list(OUT.glob("*-*-*-*-start.json")))))

if __name__=="__main__":
    if len(sys.argv)==3 and sys.argv[1]=="--once-modal":run(sys.argv[2])
    elif len(sys.argv)==1:print(f.h(plan()),check_limits())
    else:raise SystemExit("Invalid plan option")

