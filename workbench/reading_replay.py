"""Offline EX-FEVER replay comparing archived replies to a frozen note reader."""
import argparse
import hashlib
import json
from collections import Counter, defaultdict

import note_replay as archive
from node_runner import run_node
from note_replay import ROOT, require

PINS = {
    "READING-PLAN.md": "9f40357e350e5393c2d88bbe07fc31846903bc6523ba9eb201c586a4264806d9",
    "read-claim.js": "dd7afd652973be20a37e2d0ccb938046c021448b91bd9ceaeababe5992515b49",
    "reading-challenge.json": "ffd67461184cbb644d8fa4658c501adc27b4816bdba73a587214fc04252f5012",
    "note_replay.py": "1cc02a97a8fd580970658b35ebcc52db407a0f077077020f3c737d799dc9509a",
}
OUTPUT = ROOT / "reading-study.json"
JS = r"""
const {read} = require('./read-claim.js');
const pairs = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
process.stdout.write(JSON.stringify(pairs.map(([claim, note]) => ({
  read: read(claim, note).answer,
  shortcut: !/\bnot\b/iu.test(note),
  removed: read(claim, note.replace(/\bnot\b/giu, '')).answer
}))));
"""


def blind(pairs):
    """One proposal per pair, shared across all starts."""
    safe = [[row["claim"], row["note"]] for row in pairs]
    result = run_node(["-e", JS], cwd=ROOT, stdin_data=json.dumps(safe).encode(), timeout=45, check=True)
    rows = json.loads(result.stdout)
    require(len(rows) == len(safe) and all(
        type(row["shortcut"]) is bool and all(row[k] is None or type(row[k]) is bool
                                              for k in ("read", "removed"))
        for row in rows), "Invalid proposal")
    return rows


def distribution(values):
    counts = Counter(values)
    return {"true": counts[True], "false": counts[False], "withheld": counts[None]}


def challenge(cases):
    proposals = blind(cases)
    require(len(cases) == 24 and all(c["label"] is None or type(c["label"]) is bool
                                    for c in cases), "Invalid challenge")
    return {method: {label: distribution(row[method] for case, row in zip(cases, proposals, strict=True)
                                         if case["label"] is target)
                     for label, target in (("true", True), ("false", False), ("open", None))}
            for method in ("read", "shortcut")}


def grades(rows):
    # Archived abstentions and strict final-answer readability can overlap.
    return {"n": len(rows), "credited": sum(r[0] for r in rows), "abstained": sum(r[1] for r in rows),
                "strictRight": sum(r[3] == 1 for r in rows), "strictWrong": sum(r[3] == 0 for r in rows),
                "strictUnknown": sum(r[3] == -1 for r in rows),
                "strictDiff": sum(r[3] >= 0 and r[3] != r[0] for r in rows)}


def direct(ids, proposals, method, gold):
    right = sum(proposals[q][method] is gold[q] for q in ids)
    withheld = sum(proposals[q][method] is None for q in ids)
    return {"n": len(ids), "right": right, "wrong": len(ids)-right-withheld, "withheld": withheld}


def tally(out, initial, second, decisions, proposal, gold):
    """Only the archived comparison rules can select the second response."""
    out["n"] += 1
    scores = {key: second if select else initial
              for key, select in zip(archive.POLICIES, decisions, strict=True)}
    for method in ("read", "shortcut"):
        answer = proposal[method]
        scores[method] = initial if answer is None else int(answer is gold)
    out.update(scores)
    out["withheld"] += proposal["read"] is None
    out["withheldCorrections"] += proposal["read"] is None and second > initial
    for policy, prefix in (("rank", "read"), ("accept", "vsAccept")):
        out[prefix+"Wins"] += scores["read"] > scores[policy]
        out[prefix+"Harms"] += scores["read"] < scores[policy]


def replay():
    for path, digest in PINS.items():
        archive.verify(ROOT / path, digest)
    items = archive.questions()
    claims = {qid: v for (ds, qid), v in items.items() if ds == "exfever"}
    require(len(claims) == 400, "Missing claims")
    proposals = {}
    for arm in "PXN":
        rows = blind({"claim": v["question"], "note": "" if arm == "N" else v[arm]}
                     for v in claims.values())
        proposals[arm] = dict(zip(claims, rows, strict=True))
    controls = challenge(json.loads((ROOT / "reading-challenge.json").read_bytes()))
    # Preserve the full original question bank for the earlier comparison rules.
    size, gates = archive.blind(items)
    cells, _, _ = archive.responses(items)
    require(all(v["gold_str"] in ("True", "False") for v in claims.values()), "Missing label")
    gold = {qid: v["gold_str"] == "True" for qid, v in claims.items()}
    starts, challenged = defaultdict(list), defaultdict(list)
    totals, strict = defaultdict(Counter), defaultdict(Counter)
    for (ds, _, _, qid), cell in cells.items():
        if ds != "exfever":
            continue
        first = cell["baseline"]
        starts[qid].append(first)
        if first[1]:
            continue
        for arm in "PXN":
            branch = ("W-" if first[0] else "G-") + arm
            second = cell[branch]
            challenged[branch].append(second)
            inputs = gates[ds, qid][arm], proposals[arm][qid], gold[qid]
            tally(totals[branch], first[0], second[0], *inputs)
            if first[3] == first[0] and second[3] >= 0:
                tally(strict[branch], first[3], second[3], *inputs)
    require(set(starts) == set(claims) and all(len(rows) == 9 for rows in starts.values()),
            "Incomplete starts")
    groups = {"all": list(claims), "true": [q for q in claims if gold[q]],
              "false": [q for q in claims if not gold[q]],
              "zeroCredit": [q for q in claims if not any(r[0] for r in starts[q])],
              "unanimousWrong": [q for q in claims if all(r[3] == 0 for r in starts[q])]}
    # Removing a negation may reverse meaning. Only report what the reader emits.
    removed = {k: dict(n=len(ids), **distribution(proposals["P"][q]["removed"] for q in ids))
               for k, ids in groups.items()}
    return {"schema": 1, "pins": PINS, "archive": archive.PINS, "bank": size, "challenge": controls,
                "direct": {arm: {m: {k: direct(ids, rows, m, gold) for k, ids in groups.items()}
                              for m in ("read", "shortcut")} for arm, rows in proposals.items()},
                "removedNot": removed,
                "starts": {k: grades([r for q in ids for r in starts[q]]) for k, ids in groups.items()},
                "paired": {k: dict(v, strict=strict[k], challenged=grades(challenged[k]))
                        for k, v in totals.items()}}


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--record", action="store_true", help="Create the study once. Never overwrite.")
    args = cli.parse_args()
    study = replay()
    blob = (json.dumps(study, sort_keys=True, indent=2) + "\n").encode()
    if args.record:
        with OUTPUT.open("xb") as stream:
            stream.write(blob)
    require(OUTPUT.read_bytes() == blob, "Different reading study")
    print("Matched study", hashlib.sha256(blob).hexdigest())
    print("Designated", study["direct"]["P"])
    print("Branch and credited counts", *archive.POLICIES, "read shortcut")
    for key, row in sorted(study["paired"].items()):
        print(key, *(row[k] for k in archive.POLICIES), row["read"], row["shortcut"])
    print("Removed not", study["removedNot"]["all"])
    print("Written controls", study["challenge"])
