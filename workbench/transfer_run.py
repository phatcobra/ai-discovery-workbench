"""One-shot generalization experiment. Default is an offline reconstruction."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import time
import zlib
from datetime import datetime, timezone
import transfer_eval as ev

HERE=Path(__file__).resolve().parent
LEDGER=HERE/".lab"/"rule-transfer-v1"
APP="private-rule-transfer-v1"
SEND=("transfer_box.py","transfer_eval.py","transfer_worlds.py","transfer_standard.py")
FILES=(*SEND,"transfer_node.cjs","branch-engine.js","transfer_run.py")
RESULT=HERE/"transfer-results.json"
COST_LIMIT=180

def now():
    return datetime.now(timezone.utc).isoformat()

def source(filename):
    return (HERE/filename).read_text(encoding="utf8").encode("utf8")

def contract():
    return dict(spec=ev.SPEC,files={n:hashlib.sha256(source(n)).hexdigest() for n in FILES})

def persist(name,obj):
    with (LEDGER/(name+".json")).open("xb") as f:
        f.write(ev.encode(obj))

def node(rows,mode):
    result=subprocess.run(["node",str(HERE/"transfer_node.cjs"),mode],input=ev.encode(rows),
                          capture_output=True,timeout=45,check=True)
    return json.loads(result.stdout)

def fit(public,protocol):
    search=node(public,"fit")
    return dict(training=ev.digest(public),protocol=protocol,
                models=[dict(search=a,**ev.controls(p)) for p,a in zip(public,search,strict=True)])

def reconstruct(record):
    spec=contract()
    ev.require(record["contract"]==spec and record["protocol"]==ev.digest(spec),"Contract hash mismatch")
    original=record["remote"]
    ev.require(ev.digest(original)==record["output"] and original["protocol"]==record["protocol"])
    receipt=original["receipt"]
    ev.require(receipt["protocol"]==record["protocol"] and receipt["commit"]==ev.digest(original["trainSeed"]))
    ev.require(receipt["at"]<=original["locked"]<=original["drawn"]<=original["completed"])
    ev.require(original["trainSeed"]!=original["testSeed"])
    tasks,train=ev.build(original["trainSeed"])
    freeze=fit(train,record["protocol"])
    ev.require(freeze["training"]==receipt["training"] and ev.digest(freeze)==original["lock"])
    dev=ev.validate(train,freeze,record["protocol"])
    results=ev.evaluate(tasks,train,freeze,original["testSeed"],dev)
    ev.require(ev.encode(results)==ev.encode(original["results"]),"Different replay from raw records")
    ev.require(ev.encode(ev.stats(results))==ev.encode(original["summary"]),"Summary changed")
    ev.require(node(results,"verify")==[ev.TEST]*len(results))
    ev.require(record["status"]["terminated"] is True)
    return len(results)*ev.TEST

# Only four explicitly named, frozen Python files and the comparison contract enter the box.
BOOT="""import json,pathlib,sys,zlib
payload=json.loads(zlib.decompress(sys.stdin.buffer.read()))
for name,data in payload.items():
    with pathlib.Path(name).open('xb') as f:
        f.write(data.encode())
import transfer_box
transfer_box.start()
"""

def request(box,argv,data):
    p=box.exec(*argv,timeout=80,text=False)
    p.stdin.write(zlib.compress(ev.encode(data),6))
    p.stdin.write_eof()
    p.stdin.drain()
    buf=p.stdout.read()
    code=p.wait()
    if code:
        err=p.stderr.read().decode(errors="replace").splitlines()
        raise ValueError("Sandbox stage failed: "+(err[-1][:140] if err else str(code)))
    return json.loads(zlib.decompress(buf))

def run(expected):
    import modal
    spec=contract()
    ev.require(modal.__version__=="1.6.4" and sys.version_info[:2]==(3,12))
    ev.require(not sys.flags.optimize and expected==ev.digest(spec))
    ev.require(not RESULT.exists() and not LEDGER.exists(),"Single run already started")
    LEDGER.mkdir(parents=True,exist_ok=False)
    persist("contract",spec)
    persist("start",dict(protocol=expected,at=now(),app=APP,limit=COST_LIMIT))
    print("Protocol frozen",expected,flush=True)
    image=modal.Image.debian_slim(python_version="3.12")
    app=modal.App(APP)
    with app.run():
        box=None
        try:
            box=modal.Sandbox.create(app=app,image=image,timeout=COST_LIMIT,block_network=True,
                    cpu=(1,1),memory=(1024,1024),workdir="/tmp")
            start=time.monotonic()
            persist("identity",dict(app=app.app_id,box=box.object_id))
            info=request(box,["python","-B","-c",BOOT],
                {**{n:source(n).decode() for n in SEND},"contract.json":ev.encode(spec).decode()})
            persist("train",info)
            receipt=info["receipt"]
            ev.require(receipt["protocol"]==expected and receipt["training"]==ev.digest(info["public"]))
            freeze=fit(info["public"],expected)
            ev.require(contract()==spec)
            payload=dict(receipt=receipt,freeze=freeze,lock=ev.digest(freeze))
            persist("freeze",payload)
            print("Fitted strategies frozen",payload["lock"],flush=True)
            remote=request(box,["python","-B","transfer_box.py","score"],payload)
            persist("raw",remote)
            ev.require(remote["lock"]==payload["lock"] and remote["receipt"]==receipt)
        finally:
            if box is not None:
                box.terminate(wait=True)
                status=dict(terminated=True,at=now(),seconds=round(time.monotonic()-start,3))
                persist("closed",status)
                print("Sandbox terminated.",flush=True)
    record=dict(contract=spec,protocol=expected,remote=remote,output=ev.digest(remote),status=status)
    count=reconstruct(record)
    with RESULT.open("xb") as f:
        f.write(ev.encode(record))
    print("Modal and local computations agreed on",count,"situations.")

if __name__=="__main__":
    if sys.argv[1:]==["--contract"]:
        print(ev.digest(contract()))
    elif len(sys.argv)==3 and sys.argv[1]=="--once-modal":
        run(sys.argv[2])
    elif len(sys.argv)==1:
        print("Reconstructed",reconstruct(json.loads(RESULT.read_bytes())),"situations without provider access.")
    else:
        raise SystemExit("Use --contract, or no option for offline replay.")

