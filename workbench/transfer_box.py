"""Runs inside an ephemeral, network-blocked Python sandbox. No imported user files."""
import hashlib
import json
import secrets
import sys
import zlib
from pathlib import Path
from datetime import datetime,timezone
import transfer_eval as ev

def now():
    return datetime.now(timezone.utc).isoformat()

def send(data):
    sys.stdout.buffer.write(zlib.compress(ev.encode(data),6))

def record(name,value):
    with Path(name+".json").open("xb") as f:
        f.write(ev.encode(value))

def read(name):
    return json.loads(Path(name+".json").read_bytes())

def start():
    spec=read("contract")
    ev.require(spec["spec"]==ev.SPEC)
    for f in ("transfer_eval.py","transfer_standard.py","transfer_worlds.py","transfer_box.py"):
        ev.require(hashlib.sha256(Path(f).read_bytes()).hexdigest()==spec["files"][f])
    seed=secrets.token_hex(32)
    tasks,train=ev.build(seed)
    receipt=dict(at=now(),protocol=ev.digest(spec),commit=ev.digest(seed),training=ev.digest(train))
    record("inputs",dict(seed=seed,tasks=tasks,train=train,receipt=receipt))
    send(dict(public=train,receipt=receipt))

def score():
    req=json.loads(zlib.decompress(sys.stdin.buffer.read()))
    source=read("inputs")
    freeze=req["freeze"]
    ev.require(ev.digest(freeze)==req["lock"] and source["receipt"]==req["receipt"])
    dev=ev.validate(source["train"],freeze,source["receipt"]["protocol"])
    locked=now()
    record("locked",req)
    # Never draw a production test seed until the complete fitted set is on disk.
    seed=secrets.token_hex(32)
    drawn=now()
    record("test",dict(seed=seed,at=drawn))
    rows=ev.evaluate(source["tasks"],source["train"],read("locked")["freeze"],seed,dev)
    result=dict(protocol=source["receipt"]["protocol"],receipt=source["receipt"],lock=req["lock"],
                locked=locked,drawn=drawn,trainSeed=source["seed"],testSeed=seed,
                results=rows,summary=ev.stats(rows),completed=now())
    send(result)

if __name__=="__main__":
    {"start":start,"score":score}[sys.argv[1]]()

