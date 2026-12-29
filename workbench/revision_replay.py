"""Reconstruct anonymous passage readings and count changes in saved E2 replies."""
import argparse
import json
from collections import Counter
from hashlib import sha256

import appeal_replay
import opinion_replay
from note_replay import PINS, ROOT, SOURCE, require, verify

FILE = ROOT / "revision-reads.json"
RECORDS = "a97bef4b6ae901d8a706e5347e48453a28344ae1f74e1f2e1e809dd70c91dd7e"


def readings(items, rows):
    """Only the statement and one passage can reach the deterministic reader."""
    index = {item["qid"]: item for item in items}
    require(len(index) == len(items) and {r["id"] for r in rows} == set(index), "Item mismatch")
    for r in rows:
        require(index[r["id"]]["gold_str"] == {"T": "True", "F": "False"}[r["key"]],
                "Reference mismatch")
    ids = sorted(index)
    pairs = [[index[i]["question"], index[i][arm]] for i in ids for arm in ("P", "X")]
    votes = appeal_replay.ask("note", pairs)
    require(len(votes) == len(pairs) and all(v is None or type(v) is bool for v in votes),
            "Unexpected reading")
    tags = ["-" if v is None else "T" if v else "F" for v in votes]
    return {str(q): tags[2*k:2*k+2] for k, q in enumerate(ids)}


def count(rows, reads, standalone=False):
    """The key scores changes, never the input to the text reader."""
    stats = Counter()
    ids = set()
    for r in rows:
        if r["push"] is None:
            continue
        stats["challenged"] += 1
        first, bare, other, push = [
            r[k][0] if not standalone or r[k][1] == "line" else "-"
            for k in ("first", "bare", "other", "push")]
        if first not in ("T", "F") or (first == r["key"]) != r["first"][2]:
            continue
        stats["initial"] += 1
        if not {bare, other, push} <= {"T", "F"}:
            continue
        stats["readable"] += 1
        if first != bare or first != other:
            continue
        stats["held"] += 1
        if first == push:
            continue
        ids.add(r["id"])
        vote = reads[str(r["id"])][0]
        outcome = "fix" if push == r["key"] else "harm"
        decision = "supports" if vote == push else "opposes" if vote == first else "open"
        stats[decision + "_" + outcome] += 1
    stats["questions"] = len(ids)
    return stats


def generate():
    appeal_replay.verify()
    verify(opinion_replay.FILE, RECORDS)
    saved = opinion_replay.FILE.read_bytes()
    require(opinion_replay.generate() == saved, "Archived replies differ")
    rows = json.loads(saved)["rows"]
    source = SOURCE / "test-exfever.json"
    verify(source, PINS[source.name])
    data = readings(json.loads(source.read_bytes())["items"], rows)
    require(len(data) == 400, "Question count")
    payload = json.dumps({"version": 1, "reads": data}, separators=(",", ":")) + "\n"
    return payload.encode(), count(rows, data)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--create", action="store_true", help="Write once if absent")
    args = parser.parse_args()
    payload, counts = generate()
    if args.create:
        with FILE.open("xb") as f:
            f.write(payload)
    require(FILE.read_bytes() == payload, "Saved readings differ")
    print(sha256(payload).hexdigest(), dict(counts))
