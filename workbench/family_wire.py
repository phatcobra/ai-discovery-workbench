"""Universal end-of-turn adapter. Preserve raw transport and the original strict results."""
import json,hashlib,sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import family_trial as f
import family_repair as patch
from family_trial import base,check,h,stamp,raw
APP="private-nine-framing-v1"
OUT=f.ROOT/".lab"/"nine-family-framing-v1"
FIRST=f.ROOT/"family-results.json"
NEW=f.ROOT/"family-corrected.json"
SUFFIX="<|eot|>"
def normalize(reply):
    if not reply or reply["done_reason"]!="stop" or not reply["text"].endswith(SUFFIX):
        return reply
    return {**reply,"text":reply["text"][:-len(SUFFIX)]}

def lock():
    check(h(f.plan())==patch.ORIG)
    return dict(protocol=patch.ORIG,amendment=h(patch.plan()),first=hashlib.sha256(FIRST.read_bytes()).hexdigest(),
        source=hashlib.sha256(Path(__file__).read_text(encoding="utf8").encode()).hexdigest(),
        correction="Apply to every model. Strip one exact terminal <|eot|> only on a complete stop, then use unchanged parser. Keep raw replies. Change no codes.",
        followups="Reuse all first answers. Replace all and only affected feedback turns, no cherry-picking. Glimmer second and third rounds on all tasks, then two news relay handoffs. Eight new requests at most.",
        seconds=[900,390,390],budget="Up to one L40S, two L4. No retries.")

def original():
    d=json.loads(FIRST.read_bytes())
    affected=set()
    for k in f.MODELS:
        for t in f.TASKS:
            for r in d["runs"][k][t]:
                if r["reply"]!=normalize(r["reply"]):affected.add(k)
    check(affected=={"glimmer"})
    return d

def first(d,t):
    r=normalize(d["runs"]["glimmer"][t][0]["reply"])
    check(not f.old.loop(t,"feedback",[r])["history"][0]["invalid"])
    return r

def prep(remote,k):
    if k!="glimmer":return f.pull(remote,k)
    remote.execute("/bin/bash","-c",
        "for i in {1..30}; do if (exec 3<>/dev/tcp/127.0.0.1/11434) 2>/dev/null; then exit 0; fi; sleep 1; done; exit 1",
        timeout=35)
    check(remote.rpc("/api/version")["version"]==patch.VERSION)
    remote.execute("/bin/ollama","pull",f.MODELS[k][0],timeout=570)
    f.identity(remote,k)
    info=remote.rpc("/api/show",dict(model=f.MODELS[k][0]))
    check(f.ollama._local(info) and "completion" in info["capabilities"])
    return "thinking" in info["capabilities"]

def launch(expected):
    import modal
    spec=lock()
    check(sys.flags.optimize==0 and modal.__version__=="1.6.4" and h(spec)==expected)
    d=original()
    hist={t:[first(d,t)] for t in f.TASKS}
    relay=hist["news"].copy()
    check(0.76221377+900*.00079192+780*.0003382<2)
    OUT.mkdir(exist_ok=False,parents=True)
    f.OUT=OUT
    f.put("contract",spec)
    app=modal.App(APP)
    def worker(order):
        for idx in order:
            k=f.CHAINS[2][idx]
            mem=8192 if idx else 24576
            image=modal.Image.from_registry(base.IMAGE if idx else patch.IMAGE,setup_dockerfile_commands=["ENTRYPOINT []"])
            f.put(k+"-start",dict(at=stamp()))
            box=None
            try:
                box=modal.Sandbox.create("/bin/ollama","serve",app=app,image=image,gpu="L4" if idx else "L40S",
                    timeout=spec["seconds"][idx],cpu=(2,2),memory=(mem,mem),
                    env={"OLLAMA_HOST":"127.0.0.1:11434","OLLAMA_NO_CLOUD":"1","OLLAMA_NUM_PARALLEL":"1"})
                remote=base.Remote(box)
                think=prep(remote,k)
                f.put(k+"-ready",dict(thinking=think,at=stamp(),digest=f.MODELS[k][1]))
                if idx==0:
                    for r in (2,3):
                        for t in f.TASKS:
                            hist[t].append(normalize(f.infer(remote,k,t,hist[t],think)))
                        print("Regenerated corrected Glimmer feedback round",r,flush=True)
                else:
                    relay.append(normalize(f.infer(remote,k,"news",relay,think,True)))
                    print("Regenerated corrected news handoff",k,flush=True)
            finally:
                if box is not None:
                    box.terminate(wait=True)
                    f.put(k+"-closed",dict(terminated=True,at=stamp()))
    with app.run():
        f.put("identity",dict(app=app.app_id,start=stamp()))
        with ThreadPoolExecutor(2) as ex:
            jobs=[ex.submit(worker,seq) for seq in ([0],[1,2])]
            for j in jobs:j.result()
    check(len(list(OUT.glob("*-*-*-*-start.json")))==8)
    f.put("end",dict(at=stamp(),attempts=8))
    print("All corrected handoffs closed.",flush=True)
if __name__=="__main__":
    if len(sys.argv)==3 and sys.argv[1]=="--once-modal":launch(sys.argv[2])
    elif len(sys.argv)==1:
        d=original()
        for t in f.TASKS:first(d,t)
        print(h(lock()))
    else:raise SystemExit("Invalid option")

