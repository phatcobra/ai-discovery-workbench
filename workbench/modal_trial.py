"""Offline by default. A separately approved, single-use Modal comparison.

No local filesystem is mounted on Modal. The sandbox gets only the fixed Ollama
commands, public model name, synthetic prompts and inference parameters.
"""
from datetime import datetime, timezone
from hashlib import sha256
from http.client import HTTPResponse
from io import BytesIO
import argparse
import json
import time

import ollama_local as ollama
from probe_run import ROOT, bridge, save
from scorers.behavior import decode

IMAGE = "ollama/ollama@sha256:b88c73ace3e115f8ec53dc8761ae1c0aabfa675406e3681786b98757ce050f42"
SOURCE = {"kind":"ollama","model":"qwen3.5:4b","version":"0.32.6","think":False,
          "digest":"d8b0f5e9760cd1682034f292d7ef72ec46f432149be0df7574bf2d6e92e38c04",
          "options":{"seed":42,"temperature":0.3,"num_ctx":4096,"num_predict":192}}
LOCKS = {"routes":"e348eb4d332f8334a0e136713f3cc50722f169e03b637a7a8fb98350f2db55f0",
         "stock":"256a527f984505ba7426174e3546d23b03958001d0db6f35a07e3a22087f0830",
         "news":"0a01072fd5bcd4714208db4c1eb7062a7fcdab307c26366487fa98b55af5f1c9"}
OUT = ROOT/".lab"/"modal-qwen-first"
TIMEOUT = 300


def require(condition, message):
    if not condition:
        raise ValueError(message)


def prepare():
    instructions=(ROOT/"independent-search.md").read_text(encoding="utf8").strip()
    plans=[]
    for task,expected in LOCKS.items():
        spec=bridge("plan",id=task,instructions=instructions,source=SOURCE)
        require(spec["lock"]==expected,"Prompt, task or checker changed. No cloud run.")
        plans.append(spec)
    return {"platform":"Modal","gpu":"L4","sandbox_seconds":TIMEOUT,"image":IMAGE,
            "max_calls":6,"retries":0,"order":["ordinary","prompted"],"plans":plans,
            "primary":"Distinct valid alternatives per four slots, comparable pairs only.",
            "secondary":"Show coverage, families, unscored rows and both unedited first replies."}


class Wire:
    def __init__(self, raw):
        self.raw=raw

    def makefile(self, *args):
        return BytesIO(self.raw)


def http_bytes(path,body=None):
    require(path in ("/api/chat","/api/version","/api/tags","/api/show","/api/ps"),"Unknown route.")
    payload=b"" if body is None else json.dumps(body,ensure_ascii=True,allow_nan=False).encode()
    method="GET" if body is None else "POST"
    return (f"{method} {path} HTTP/1.1\r\nHost: 127.0.0.1:11434\r\n"
            f"Content-Type: application/json\r\nContent-Length: {len(payload)}\r\n"
            "Connection: close\r\n\r\n").encode()+payload


def response(raw):
    require(len(raw)<4*1024*1024,"Oversized Ollama response.")
    r=HTTPResponse(Wire(raw))
    r.begin()
    require(r.status==200,"Ollama returned a non-success response.")
    value=decode(r.read().decode("utf8"))
    require("error" not in value,"Ollama request failed.")
    return value


class Remote:
    def __init__(self, sandbox):
        self.box=sandbox

    def execute(self,*args,timeout,stdin=None):
        proc=self.box.exec(*args,timeout=timeout,text=False)
        if stdin is not None:
            proc.stdin.write(stdin)
            proc.stdin.write_eof()
            proc.stdin.drain()
        raw=proc.stdout.read()
        status=proc.wait()
        require(status==0,f"Sandbox command exited with status {status} (limit {timeout}s).")
        return raw

    def rpc(self,path,body=None):
        # Fixed script, no shell interpolation of input. Use the container's own
        # loopback instead of exposing an Ollama port or sending credentials.
        # The first chat also loads the model. Let the sandbox deadline govern
        # inference. A per-chat limit never renews the sandbox's lifetime.
        raw=self.execute("/bin/bash","-c",
            "set -eu; exec 3<>/dev/tcp/127.0.0.1/11434; cat >&3; cat <&3",
            timeout=TIMEOUT if path=="/api/chat" else 85,stdin=http_bytes(path,body))
        return response(raw)

    def setup(self):
        self.execute("/bin/bash","-c",
            "for i in {1..30}; do if (exec 3<>/dev/tcp/127.0.0.1/11434) 2>/dev/null; then exit 0; fi; sleep 1; done; exit 1",
            timeout=35)
        require(self.rpc("/api/version").get("version")==SOURCE["version"],"Ollama version mismatch.")
        self.execute("/bin/ollama","pull",SOURCE["model"],timeout=160)
        info=self.rpc("/api/show",{"model":SOURCE["model"]})
        require(ollama._local(info) and {"thinking","completion"}<=set(info.get("capabilities",[])),
                "Model capabilities changed.")

    def check_model(self,running=False):
        data=self.rpc("/api/ps" if running else "/api/tags")
        models=[m for m in data["models"] if m.get("name")==SOURCE["model"]]
        require(len(models)==1 and ollama._local(models[0]) and models[0]["digest"]==SOURCE["digest"],
                "Wrong model, remote tag or unexpected digest.")
        if running:
            require(type(models[0].get("size_vram")) is int and models[0]["size_vram"]>0,
                    "Ollama did not report GPU residency.")
            return models[0]["size_vram"]


def validate(plan,structured):
    if structured:
        from structured_trial import prepare as frozen
    else:
        frozen=prepare
    require(plan==frozen(),"Unexpected comparison.")


def evaluate(remote,plan,folder,*,structured=False):
    validate(plan,structured)
    remote.setup()
    calls=0
    for spec in plan["plans"]:
        replies={}
        for arm in plan["order"]:
            remote.check_model()
            require(calls<6,"Reply limit reached.")
            path=folder/(spec["id"]+"-"+arm)
            save(path.with_suffix(".started.json"),dict(lock=spec["lock"],attempt=calls+1))
            calls+=1
            start=time.monotonic()
            request=ollama.chat_body(SOURCE,spec[arm])
            if structured:
                request["format"]=spec["format"]
            data=remote.rpc("/api/chat",request)
            elapsed=round(time.monotonic()-start,3)
            replies[arm]=ollama.parse_reply(SOURCE,data)
            save(path.with_suffix(".json"),{"reply":replies[arm],"seconds":elapsed})
            used=remote.check_model(running=True)
            save(path.with_suffix(".gpu.json"),{"size_vram":used})
            print(spec["id"],arm,"seconds",elapsed,"GPU bytes",used,flush=True)
        record=bridge("formatRecord" if structured else "record",spec=spec,replies=replies)
        save(folder/(spec["id"]+".record.json"),record)
    return calls


def run(modal,plan,dest,*,structured=False,matched=False):
    if matched:
        import matched_search
        require(not structured and modal.__version__=="1.6.4" and
                plan==matched_search.prepare() and matched_search.digest(plan)==matched_search.EXPECTED,
                "Invalid three-way plan.")
        app_name="private-checked-nine"
    else:
        validate(plan,structured)
        app_name="private-six-format-check" if structured else "private-three-task-check"
    dest.mkdir(exist_ok=False,parents=True)
    save(dest/"protocol.json",plan)
    save(dest/"started.json",dict(utc=datetime.now(timezone.utc).isoformat()))
    box=None
    finished=False
    try:
        image=modal.Image.from_registry(IMAGE,setup_dockerfile_commands=["ENTRYPOINT []"])
        app=modal.App(app_name)
        with app.run():
            try:
                box=modal.Sandbox.create("/bin/ollama","serve",app=app,image=image,gpu="L4",
                    timeout=plan["sandbox_seconds"],cpu=(2,2),memory=(8192,8192),
                    env={"OLLAMA_HOST":"127.0.0.1:11434","OLLAMA_NO_CLOUD":"1","OLLAMA_NUM_PARALLEL":"1"})
                print("Private sandbox started.",flush=True)
                if matched:
                    require(matched_search.evaluate(Remote(box),plan,dest)==9,"Incomplete three-way comparison.")
                else:
                    require(evaluate(Remote(box),plan,dest,structured=structured)==6,"Incomplete comparison.")
                finished=True
            finally:
                if box is not None:
                    box.terminate(wait=True)
                    save(dest/"terminated.json",dict(utc=datetime.now(timezone.utc).isoformat()))
    finally:
        save(dest/"closed.json",dict(complete=finished,requested=len(list(dest.glob("*.started.json"))),
             pairs=len(list(dest.glob("*.record.json"))),termination_confirmed=(dest/"terminated.json").exists()))


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--confirm-paid-l4-six",action="store_true",help="Start one potentially billable sandbox.")
    args=parser.parse_args()
    plan=prepare()
    print("Fixed plan",sha256(json.dumps(plan,sort_keys=True).encode()).hexdigest(),flush=True)
    if args.confirm_paid_l4_six:
        import modal
        require(modal.__version__=="1.6.4","Different Modal client. Stopping.")
        try:
            run(modal,plan,OUT)
        except Exception as exc:
            print("Stopped without retry.",type(exc).__name__,flush=True)
            raise SystemExit(1) from None
    else:
        print("Offline only. No sandbox or model calls.")
