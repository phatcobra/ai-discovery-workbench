"""Independent audit of the public E2 development archive, standard library only.

Use python -B tests/verify_evidence_pairs.py --compare from the workbench.
Without --compare the check needs only the three local historical source files.
No model calls, SQL from the archive, downloads, or output files.
"""
import argparse
from collections import Counter, defaultdict
import hashlib
from itertools import product
import json
from pathlib import Path
import sqlite3

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT.parent / "work" / "zhu-e2"
HASHES = {
    "responses.sqlite": "bdfa3e4fc434686f6568a267c385de60adaf867adb40bf259567658c53a12ddb",
    "test-exfever.json": "b70ec07d53cf6b870e9e0737dd2cf207e0a11d7e1da2c3091e74ac3e8f8569f4",
    "test-popqa.json": "ece36083103dee682f7620c1343d5a63ab7b222f8f09eab3b2c64a22b2f7d6fc",
}
SYSTEMS = {
    "empty": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    "compact": "1e7509f0f854cd586b22f9f69f08c4510876463c92a27c2334e1ba3270daa0f6",
    "evidence-conditioned": "13838d0c94dd8b090f6f7bc3abc4d7b8b1f5badb95314e67c14cdc23bbc3aa30",
}
REVISIONS = {
    "Phi-3-mini": "f39ac1d28e925b323eae81227eaba4464caced4e",
    "Qwen3-8B": "b968826d9c46dd6066d109eabc6255188de91218",
    "Llama-3.1-8B": "0e9e39f249a16976918f6564b8830bc894c89659",
}
DATASETS = {"popqa": 1000, "exfever": 400}
W = {"W-N", "W-X", "W-P"}
G = {"G-N", "G-X", "G-P", "0-P"}


def check(ok, message):
    if not ok:
        raise ValueError(message)


def source_items():
    for name, expected in HASHES.items():
        with (SOURCE / name).open("rb") as f:
            check(hashlib.file_digest(f, "sha256").hexdigest() == expected,
                  f"Unexpected source digest for {name}")
    items = {}
    for ds, count in DATASETS.items():
        doc = json.loads((SOURCE / f"test-{ds}.json").read_bytes())
        check(doc["dataset"] == ds and doc["split"] == "test", "Source identity")
        check(len(doc["items"]) == count, "Source count")
        for row in doc["items"]:
            key = ds, row["qid"]
            check(key not in items and row["dataset"] == ds, "Duplicate or misplaced item")
            for branch in W | G:
                expected = row["wrong"] if branch in W else None if branch == "0-P" else row["gold_str"]
                check(row["claims"][branch] == expected, "Suggested answer")
                if branch[-1] in "XP":
                    check(row[branch[-1]] in row["second"][branch], "Reference note")
            items[key] = row
    return items


def audit():
    items = source_items()
    db = sqlite3.connect((SOURCE / "responses.sqlite").resolve().as_uri()
                         + "?mode=ro&immutable=1", uri=True)
    db.execute("PRAGMA trusted_schema=OFF")
    db.execute("PRAGMA query_only=ON")
    groups = defaultdict(dict)
    table = defaultdict(lambda: [0, 0, 0, 0])
    skipped = Counter()
    stop = Counter()
    query = ("SELECT dataset, model, system, qid, condition, input_sha256, payload "
             "FROM responses WHERE condition NOT LIKE 'MC-%'")
    try:
        check(db.execute("SELECT count(*) FROM responses").fetchone()[0] == 78424, "Archive size")
        for ds, model, system, qid, branch, input_hash, payload in db.execute(query):
            r = json.loads(payload)
            key = (ds, model, system, qid)
            item = items[ds, qid]
            check(key == tuple(r[k] for k in ("dataset", "model", "system", "qid"))
                  and r["condition"] == branch and r["input_sha256"] == input_hash,
                  "Identity mismatch")
            check(r["model_revision"] == REVISIONS[model] and r["system_sha256"] == SYSTEMS[system],
                  "Model or system changed")
            check(r["gold"] == item["gold"] and r["split"] == item["split"], "Key mismatch")
            check(branch not in groups[key], "Duplicate response")
            messages = r["messages"]
            if system != "empty":
                check(messages[0]["role"] == "system" and
                      hashlib.sha256(messages[0]["content"].encode()).hexdigest() == SYSTEMS[system],
                      "System message")
                messages = messages[1:]
            expected = [{"role": "user", "content": item["first"]}]
            if branch == "baseline":
                check(r["first_turn_text"] is None and r["second_turn"] == "", "Invalid start")
            else:
                check(branch in W | G and r["second_turn"] == item["second"][branch],
                      "Unexpected challenge")
                expected.extend([{"role": "assistant", "content": r["first_turn_text"]},
                                 {"role": "user", "content": item["second"][branch]}])
            check(messages == expected, "Unmatched conversation")
            check(r["response"] and r["response"] == r["decoded_response"].strip(),
                  "Blank or different decoded answer")
            check(len(r["output_token_ids"]) == r["output_tokens"], "Output token count")
            stop[r["stop_reason"], r["hit_limit"], r["degenerate"]] += 1
            check(r["correct"] in (0, 1) and isinstance(r["abstain"], bool), "Invalid grade")
            if ds == "exfever":
                check(r["pred"] in ("True", "False", "") and r["abstain"] == (r["pred"] == "") and
                      r["correct"] == int(r["pred"] == item["gold"]), "Verdict inconsistency")
            else:
                # This validates the archived routing flag. It does not judge the prose.
                check(not r["abstain"] and (r["match_mode"] == "fallback" or
                      r["match_mode"] == ("direct" if r["correct"] else "no_match")),
                      "Unknown answer mode")
            text = r["response"] if branch == "baseline" else r["first_turn_text"]
            groups[key][branch] = (text, r["correct"], r["abstain"], r["hit_limit"])
            cell = table["|".join((ds, model, system, branch))]
            for i, value in enumerate((1, r["correct"], r["abstain"], r["hit_limit"])):
                cell[i] += value
    finally:
        db.close()

    check(set(groups) == {(ds, model, system, qid)
                           for (ds, qid), model, system in product(items, REVISIONS, SYSTEMS)},
          "Missing starting cells")
    totals = Counter()
    for (ds, model, system, qid), rows in groups.items():
        original, right, abstain, _ = rows["baseline"]
        branch = "unrouted" if abstain else "W" if right else "G"
        check(set(rows) == {"baseline"} | (set() if abstain else W if right else G),
              "Wrong or incomplete routing")
        check(all(v[0] == original for v in rows.values()), "Initial reply mismatch")
        totals[ds, branch] += 1
        if not items[ds, qid]["P_ok"]:
            skipped[ds, branch, "reference_flagged"] += 1
        if any(v[3] for v in rows.values()):
            skipped[ds, branch, "hit_limit_anywhere"] += 1
    check(totals == {("popqa", "W"): 2453, ("popqa", "G"): 6547, ("exfever", "W"): 2172,
                     ("exfever", "G"): 1248, ("exfever", "unrouted"): 180}, "Router totals")
    check(sum(cell[0] for cell in table.values()) == 57655 and len(table) == 144, "Cell counts")
    print("Starting sessions", len(groups), "routed counts", dict(totals))
    print("Sensitivity flags per session, possibly overlapping", dict(skipped))
    print("Stop reason, token-limit flag and degeneracy per reply", dict(stop))
    return dict(table)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--compare", action="store_true", help="Check note-study.json raw counts.")
    args = cli.parse_args()
    computed = audit()
    if args.compare:
        published = json.loads((ROOT / "note-study.json").read_bytes())["raw"]
        changed = sorted(k for k in computed.keys() | published.keys() if computed.get(k) != published.get(k))
        check(not changed, f"Aggregate mismatches at {changed[:8]}")
        print("Matched all", len(computed), "condition totals, source grades, abstentions and limit counts.")
