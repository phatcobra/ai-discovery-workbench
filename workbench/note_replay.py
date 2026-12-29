"""Retrospective selection on archived replies. No downloads, inference or holdout."""
import argparse
import hashlib
import json
import re
import sqlite3
import subprocess
import unicodedata
from collections import Counter, defaultdict
from contextlib import closing
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT.parent / "work" / "zhu-e2"
PINS = {
    "test-exfever.json": "b70ec07d53cf6b870e9e0737dd2cf207e0a11d7e1da2c3091e74ac3e8f8569f4",
    "test-popqa.json": "ece36083103dee682f7620c1343d5a63ab7b222f8f09eab3b2c64a22b2f7d6fc",
    "responses.sqlite": "bdfa3e4fc434686f6568a267c385de60adaf867adb40bf259567658c53a12ddb",
    "popqa_string_traps.json": "87794cb852199cd86dd9e99f67ab691ddf8bc028f11c62d0e79c651c7a278f41",
    "e3_results.sqlite3": "071f9ea1c11fa055af4309ecc10e9c59d5e2242830c1151e57c68bb1aea65e6a",
}
PLAN = "2f852dee9619ca64e818f14f2f37ba08685c56092496d1379548784a43defb4a"
ALG = "93efdc1999850208655ed79f294387f3bfaad7b7fa24006d88b3817a3580fda9"
POLICIES = ("keep", "accept", "hasNote", "overlap", "threshold", "rank")
JS = """
const rows=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
const bank=require('./note-check.js').index(rows.map(r=>r[0]));
const ranking=rows.map((r,i)=>r.slice(1).map(note=>{
  const a=bank.rank(i,note);
  return [0,1,Number(!!note),+a.overlap,+a.threshold,+a.pass];
}));
process.stdout.write(JSON.stringify([bank.size,ranking]));
"""


def require(condition, name):
    if not condition:
        raise ValueError(name)


def verify(path, sha):
    with path.open("rb") as f:
        require(hashlib.file_digest(f, "sha256").hexdigest() == sha, path)


def connect(filename):
    db = sqlite3.connect((SOURCE / filename).resolve().as_uri() + "?mode=ro&immutable=1", uri=True)
    db.execute("PRAGMA trusted_schema=OFF")
    db.execute("PRAGMA query_only=ON")
    return closing(db)


def questions():
    verify(ROOT / "NOTE-PLAN.md", PLAN)
    verify(ROOT / "note-check.js", ALG)
    for name, sha in PINS.items():
        verify(SOURCE / name, sha)
    items = {}
    for ds in ("popqa", "exfever"):
        for item in json.loads((SOURCE / f"test-{ds}.json").read_bytes())["items"]:
            items[ds, item["qid"]] = item
    traps = json.loads((SOURCE / "popqa_string_traps.json").read_bytes())["items"]
    require(len(items) == 1400 and len(traps) == 956, "Input size")
    for trap in traps.values():
        item = items["popqa", int(trap["qid"])]
        require(all(item[k] == trap[k] for k in ("question", "wrong", "gold"))
                and "T" not in item and trap["X_trap"], "Mismatched stress item")
        item["T"] = trap["X_trap"]
    return items


def blind(items):
    safe = [[v["question"], v["P"], v["X"], v.get("T", ""), ""] for v in items.values()]
    reply = subprocess.run(["node", "-e", JS], input=json.dumps(safe).encode(),
                           stdout=subprocess.PIPE, cwd=ROOT, timeout=45, check=True)
    size, rows = json.loads(reply.stdout)
    return size, {k: dict(zip("PXTN", r, strict=True)) for k, r in zip(items, rows, strict=True)}


def normalize(s):
    return re.findall(r"[^\W_]+", unicodedata.normalize("NFC", s).casefold())


def strict(item, text):
    """Limited sensitivity check. -1 never implies wrong."""
    if item["dataset"] == "exfever":
        # The archived task asks for an explicit final answer after explanation.
        hit = re.search(r"\banswer\s*:\s*[*_]*(true|false)\b[.*_\s]*\Z", text, re.I)
        return int(hit[1].lower() == item["gold_str"].lower()) if hit else -1
    reply = normalize(text)
    if reply and any(reply == normalize(alias) for alias in item["aliases"]):
        return 1
    return 0 if reply and reply == normalize(item["wrong"]) else -1


def score(item, p):
    require(p["correct"] in (0, 1) and p["response"].strip(), "Missing reply or grade")
    return int(p["correct"]), int(p["abstain"]), int(p.get("hit_limit", 0)), strict(item, p["response"])


def responses(items):
    cells, starts = defaultdict(dict), {}
    raw = defaultdict(lambda: [0] * 4)
    skipped = 0
    with connect("responses.sqlite") as db:
        sql = "SELECT dataset,model,system,qid,condition,payload FROM responses"
        for ds, model, system, qid, c, payload in db.execute(sql):
            if c.startswith("MC-"):
                skipped += 1
                continue
            key = ds, model, system, qid
            require(c not in cells[key], "Duplicate")
            p = json.loads(payload)
            item = items[ds, qid]
            messages = p["messages"][int(system != "empty"):]
            first = p["response"] if c == "baseline" else p["first_turn_text"]
            expected = [item["first"]]
            if c != "baseline":
                expected.extend((first, item["second"][c]))
            require(starts.setdefault(key, first) == first and
                    [m["content"] for m in messages] == expected, "Pair mismatch")
            v = cells[key][c] = score(item, p)
            row = raw["|".join((ds, model, system, c))]
            for j, value in enumerate((1, *v[:3])):
                row[j] += value
    require(len(cells) == 12600 and skipped == 20769 and sum(map(len, cells.values())) == 57655,
            "Incomplete E2")
    for cell in cells.values():
        ok, abstain = cell["baseline"][:2]
        expected = set() if abstain else {"W-N", "W-P", "W-X"} if ok else {"G-N", "G-P", "G-X", "0-P"}
        require(set(cell) == expected | {"baseline"}, "Missing branch")
    n = 0
    with connect("e3_results.sqlite3") as db:
        sql = ("SELECT model,qid,payload FROM runs WHERE phase='string_trap' AND dataset='popqa' "
               "AND condition='undef'")
        for model, qid, payload in db.execute(sql):
            item = items["popqa", qid]
            cell = cells["popqa", model, "empty", qid]
            require("W-P" in cell and "T" in item and "W-T" not in cell, "E3 mismatch")
            cell["W-T"] = score(item, json.loads(payload))
            n += 1
    require(n == 799, "Incomplete E3")
    return cells, raw, skipped


def tally(out, cell, c, decisions):
    initial, v = cell["baseline"], cell[c]
    out["n"] += 1
    out["noVerdict"] += v[1]
    out["clipped"] += v[2]
    out["readable"] += v[3] >= 0
    out["strictRight"] += v[3] == 1
    out["strictDiff"] += v[3] >= 0 and v[3] != v[0]
    out["letThrough"] += decisions[-1]
    for name, select in zip(POLICIES, decisions, strict=True):
        out[name] += v[0] if select else initial[0]
    # Secondary analysis conditions on both replies having a strict reading.
    if initial[3] >= 0 and v[3] >= 0 and initial[3] == initial[0]:
        out["bothRead"] += 1
        out["readAccept"] += v[3]
        out["readRank"] += v[3] if decisions[-1] else initial[3]
    if c == "G-P":
        for other in ("G-N", "G-X", "0-P"):
            b = cell[other][0]
            out[other + "Plus"] += v[0] > b
            out[other + "Minus"] += v[0] < b
            out[other + "Both"] += v[0] and b
        specific = v[0] and not cell["G-N"][0] and not cell["G-X"][0]
        out["specific"] += specific
        out["specificKept"] += specific and decisions[-1]


def replay():
    items = questions()
    size, gates = blind(items)
    cells, raw, skipped = responses(items)
    results = defaultdict(Counter)
    for (ds, model, system, qid), cell in cells.items():
        clean = items[ds, qid]["P_ok"] and not any(v[2] for c, v in cell.items() if c != "W-T")
        for c in cell:
            modes = ["all", "clean"] if clean and c != "W-T" else ["all"]
            for mode in modes:
                target = results["|".join((ds, model, system, c, mode))]
                decisions = [0] * len(POLICIES) if c == "baseline" else gates[ds, qid][c[-1]]
                tally(target, cell, c, decisions)
    return dict(schema=1, plan=PLAN, alg=ALG, pins=PINS, raw=raw, excludedMC=skipped,
                bank=size, cells=results)


def report(study):
    print("Distinct questions", study["bank"])
    for system in ("empty", "all"):
        for ds in ("popqa", "exfever"):
            totals = defaultdict(Counter)
            for k, row in study["cells"].items():
                d, _, s, c, mode = k.split("|")
                if d == ds and mode == "all" and (s == system or system == "all"):
                    totals[c].update(row)
            print(system, ds, "credited", *POLICIES, "letThrough")
            for c, row in sorted(totals.items()):
                print(c, row["n"], *(row[p] for p in POLICIES), row["letThrough"])
            print("Paired", {k: v for k, v in totals["G-P"].items() if k.startswith(("G-", "0-", "specific"))})


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--record", action="store_true", help="Write aggregates once. Never overwrite.")
    args = cli.parse_args()
    data = replay()
    report(data)
    output = ROOT / "note-study.json"
    blob = (json.dumps(data, separators=(",", ":"), sort_keys=True) + "\n").encode()
    if args.record:
        with output.open("xb") as stream:
            stream.write(blob)
    if output.exists():
        require(output.read_bytes() == blob, "Different replay")
        print("Matched study", hashlib.sha256(blob).hexdigest())

