"""Two independent local Ollama replies per explicit confirmation. No fallbacks."""
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import threading

import ollama_local

ROOT = Path(__file__).resolve().parent
LOG = ROOT / ".lab" / "paired-ollama"
TASKS = ("routes", "stock", "news")
mutex = threading.Lock()


def bridge(action, **data):
    env = dict(os.environ)
    for key in ("NODE_OPTIONS", "NODE_PATH"):
        env.pop(key, None)
    try:
        res = subprocess.run(["node", "probe-bridge.cjs"], cwd=ROOT, env=env,
                             input=json.dumps(dict(action=action, **data), allow_nan=False).encode(),
                             capture_output=True, check=True, timeout=15,
                             creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        return json.loads(res.stdout)
    except (OSError, ValueError, subprocess.SubprocessError):
        raise ValueError("Could not validate this practice task with the local checker.") from None


def prepare(task, instructions, model, *, fixed=False):
    if task not in TASKS or not isinstance(instructions, str) or not 1 <= len(instructions.strip()) <= 3750:
        raise ValueError("Choose a task and enter a short prompt.")
    source = dict(kind="ollama", **ollama_local.profile(model))
    spec = bridge("fixedPlan" if fixed else "plan", id=task, instructions=instructions, source=source)
    if fixed and (spec.get("version") != "fixed-start-1" or
                  not isinstance(spec.get("format"), dict) or not spec["format"]):
        raise ValueError("Cannot verify the fixed starting choice and response format.")
    if len(spec["prompted"].encode("utf-8")) > 3750:
        raise ValueError("Shorten your instructions. This local test reserves space for a complete reply.")
    return spec


def save(dest, data):
    with dest.open("x", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2, allow_nan=False)


def generate(spec, folder, permitted=lambda: True):
    """The ledger is exclusive. An interrupted pair cannot restart in place."""
    folder.mkdir(exist_ok=False, parents=True)
    save(folder / "plan.json", spec)
    identity = {k:v for k,v in spec["source"].items() if k!="kind"}
    fixed = spec["version"] == "fixed-start-1"
    # Only a locally built, approved plan can supply the schema.
    options = {"schema": spec["format"]} if fixed else {}
    replies = {}
    for arm in ("ordinary", "prompted"):
        if not permitted():
            raise ValueError("Session expired. Remaining requests stopped.")
        save(folder / (arm + ".started.json"), {"lock": spec["lock"]})
        replies[arm] = ollama_local.reply(identity, spec[arm], **options)
        save(folder / (arm + ".json"), replies[arm])
    result = bridge("fixedRecord" if fixed else "record", spec=spec, replies=replies)
    save(folder / "record.json", result)
    return result


def action(body, permitted):
    """One-use dashboard approval tied to a prepared task and exact model digest."""
    fixed = isinstance(body, dict) and body.get("protocol") == "fixed"
    fields = {"task", "instructions", "model", "confirm"}
    if fixed:
        fields.add("protocol")
    if not isinstance(body, dict) or set(body) != fields:
        raise ValueError("Review one local comparison first.")
    if not permitted() or not mutex.acquire(blocking=False):
        raise ValueError("Local comparisons are unavailable or already running.")
    try:
        spec = prepare(body["task"], body["instructions"], body["model"], fixed=fixed)
        confirm = body["confirm"]
        if confirm is None:
            # No prompts or responses are saved during preview.
            token = secrets.token_hex(16)
            LOG.mkdir(exist_ok=True, parents=True)
            save(LOG/(token+".pending"), {"lock":spec["lock"]})
            return {"spec":spec, "token":token}
        if not isinstance(confirm,str) or not re.fullmatch(r"[0-9a-f]{32}",confirm):
            raise ValueError("Review the local model and two replies before running.")
        pending = LOG/(confirm+".pending")
        if not pending.is_file() or json.loads(pending.read_bytes()) != {"lock":spec["lock"]}:
            raise ValueError("Settings changed or approval expired. Review the comparison again.")
        pending.unlink()
        return generate(spec, LOG/confirm, permitted)
    finally:
        mutex.release()
