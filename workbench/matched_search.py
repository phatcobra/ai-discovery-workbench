"""Three-way fixed-start development comparison. Default is local verification only."""
import argparse
import json
import time
from hashlib import sha256
from pathlib import Path

import modal_trial as base
from probe_run import ROOT, bridge, save
from structured_trial import digest

ARMS = ("ordinary", "original", "draft")
OUT = ROOT / ".lab" / "modal-fixed-three"
EXPECTED = "daed4f4d8738921f0a89fa8e33509990c6b437c17b84ef59db6a0b024c1b2bc0"


def prepare():
    variants = {key: (ROOT / filename).read_text(encoding="utf8").strip()
                for key, filename in [("original", "independent-search.md"), ("draft", "search-with-checks.md")]}
    plans = []
    for index, task in enumerate(base.LOCKS):
        specs = {key: bridge("fixedPlan", id=task, instructions=value, source=base.SOURCE)
                 for key, value in variants.items()}
        a, b = specs.values()
        base.require(a["baseLock"] == base.LOCKS[task] and a["version"] == "fixed-start-1" and a["split"] == "dev",
                     "Wrong starting protocol.")
        base.require(all(a[key] == b[key] for key in ("id","source","version","control","format",
                     "checker","adapter","dataHash","ordinary","split")), "Unequal inputs.")
        base.require(a["instructionHash"] != b["instructionHash"] and all(
            s["prompted"] == variants[k] + "\n\n" + a["ordinary"] and len(s["prompted"].encode()) <= 3750
            for k, s in specs.items()), "Incorrect treatment.")
        plans.append(dict(id=task, order=list(ARMS[index:] + ARMS[:index]), **specs))
    plan = {"protocol": "three-fixed-v1", "split": "dev", "platform": "Modal", "gpu": "L4", "image": base.IMAGE,
                "sandbox_seconds": 1200, "max_calls": 9, "retries": 0, "plans": plans,
                "primary": "Number of distinct feasible non-default alternatives out of four per task.",
                "secondary": "Groups, new success patterns, coverage beyond the supplied control, abstentions and failures.",
                "comparisons": "Require all three complete for each task. Require all tasks complete for aggregate counts.",
                "limits": "First replies only. Single seed. Known development tasks. No repair or outside text scored."}
    base.require(digest(plan)==EXPECTED,"Prompt, settings or protocol changed.")
    return plan


def body(item, arm):
    base.require(arm in ARMS,"Unknown condition.")
    spec=item["original"] if arm=="ordinary" else item[arm]
    message=spec["ordinary"] if arm=="ordinary" else spec["prompted"]
    return dict(base.ollama.chat_body(spec["source"], message),format=spec["format"])


def evaluate(remote, plan, folder):
    base.require(plan == prepare() and digest(plan)==EXPECTED, "Comparison changed.")
    # Exclusive guard before any setup or inference, also if a previous run stopped.
    save(folder / "attempt.json", {"protocol":EXPECTED})
    remote.setup()
    count=0
    for item in plan["plans"]:
        task=item["id"]
        replies={}
        for arm in item["order"]:
            remote.check_model()
            request=body(item,arm)
            base.require(count<9,"Request limit reached.")
            prefix=folder / (task+"-"+arm)
            count+=1
            save(prefix.with_suffix(".started.json"),{"attempt": count,"lock": digest(request)})
            start=time.monotonic()
            data=remote.rpc("/api/chat",request)
            seconds=round(time.monotonic()-start,3)
            replies[arm]=base.ollama.parse_reply(base.SOURCE,data)
            save(prefix.with_suffix(".json"),{"reply": replies[arm],"seconds": seconds})
            used=remote.check_model(running=True)
            save(prefix.with_suffix(".gpu.json"),{"size_vram": used})
            print(task,arm,"seconds",seconds,flush=True)
        for arm in ARMS[1:]:
            rec=bridge("fixedRecord",spec=item[arm],replies={"ordinary":replies["ordinary"],"prompted":replies[arm]})
            save(folder / (task+"-"+arm+".record.json"),rec)
    return count


def summarize(records):
    """One shared ordinary score. Never fill missing rows or pool two-arm subsets."""
    result=[]
    for expected_task, pair in zip(base.LOCKS,records,strict=True):
        a,b=pair
        base.require(a["spec"]["id"]==b["spec"]["id"]==expected_task and
                     a["replies"]["ordinary"]==b["replies"]["ordinary"] and
                     a["results"]["ordinary"]==b["results"]["ordinary"],"Unmatched ordinary reply.")
        rows=(a["results"]["ordinary"],a["results"]["prompted"],b["results"]["prompted"])
        scores={}
        for k,r in zip(ARMS,rows,strict=True):
            complete=r["complete"] and r["control"] and not r["invalid"]
            scores[k]={"complete":complete,"valid":r["alternatives"] if complete else None,
                       "groups":r["families"] if complete else None,"patterns":r["patterns"] if complete else None,
                       "added":r["added"] if complete else None,"statuses":[x["status"] for x in r["rows"][1:]]}
        result.append({"task": expected_task,"comparable": all(s["complete"] for s in scores.values()),"scores": scores})
    complete=all(row["comparable"] for row in result)
    totals={arm:sum(r["scores"][arm]["valid"] for r in result) for arm in ARMS} if complete else None
    return {"protocol": EXPECTED,"split": "dev","rows": result,"valid_out_of_12": totals}


def _verified_records(folder):
    folder=Path(folder)
    def load(name):
        return base.decode((folder/name).read_text(encoding="utf8"))
    plan=prepare()
    base.require(load("protocol.json")==plan and load("attempt.json")=={"protocol":EXPECTED},"Unexpected experiment.")
    base.require(load("closed.json")=={"complete": True,"requested": 9,"pairs": 6,"termination_confirmed": True} and
                 (folder/"terminated.json").is_file(),"Incomplete experiment.")
    count=0
    pairs=[]
    for item in plan["plans"]:
        task=item["id"]
        replies={}
        for arm in item["order"]:
            count+=1
            stem=task+"-"+arm
            gpu=load(stem+".gpu.json")["size_vram"]
            base.require(load(stem+".started.json")=={"attempt": count,"lock": digest(body(item,arm))} and
                         type(gpu) is int and gpu>0,"Missing request evidence.")
            replies[arm]=load(stem+".json")["reply"]
        pair=[]
        for arm in ARMS[1:]:
            doc=load(task+"-"+arm+".record.json")
            base.require(doc["spec"]==item[arm] and doc["replies"]=={"ordinary": replies["ordinary"],"prompted": replies[arm]}
                         and bridge("fixedRestore",record=doc)==doc,"Edited comparison.")
            pair.append(doc)
        pairs.append(pair)
    base.require(len(list(folder.glob("*.started.json")))==9 and len(list(folder.glob("*.record.json")))==6,
                 "Unexpected extra requests or records.")
    return pairs


def verify(folder):
    return summarize(_verified_records(folder))


def export(folder, destination):
    """Join verified pairs without rereading the files between verification and export."""
    pairs=_verified_records(folder)
    report=summarize(pairs)
    destination=Path(destination)
    destination.mkdir(exist_ok=False)
    for a,b in pairs:
        version="ollama-three-v1"
        key=sha256("/".join((version,a["hash"],b["hash"])).encode("ascii")).hexdigest()
        save(destination/(a["spec"]["id"]+".three.json"),{"version": version,"a": a,"b": b,"hash": key})
    save(destination/"summary.json",report)
    return report


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    mode=parser.add_mutually_exclusive_group()
    mode.add_argument("--verify",action="store_true",help="Check the local completed ledger, without model access.")
    mode.add_argument("--export",type=Path,help="After verification, save dashboard files to a new local directory.")
    args=parser.parse_args()
    locked=prepare()
    print("Local comparison plan",digest(locked))
    if args.verify or args.export:
        if not (OUT/"closed.json").is_file():
            parser.error("No completed three-way ledger. This offline command cannot start a job.")
        print(json.dumps(export(OUT,args.export) if args.export else verify(OUT),indent=2))
    else:
        print("Offline only. No provider calls.")

