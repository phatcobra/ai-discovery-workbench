"""Post-hoc integer substitution on local E2 data. Emits only counts and IDs."""
from collections import Counter, defaultdict
import json
import subprocess

import revision_replay as rev
import edit_replay as dev
from note_replay import ROOT, SOURCE, PINS, require, verify

PROGRAM = """
const checker=require('./rival-reading'), R=require('./revision-check');
const inputs=JSON.parse(require('fs').readFileSync(0,'utf8'));
const records=R.unpack(require('./opinion-records.json'),require('./revision-reads.json'));
process.stdout.write(JSON.stringify({
  votes:inputs.map(pair=>checker.check(...pair)),
  changed:R.study(records).examples.map(x=>[x.id,x.reader,x.both,x.change])
}));
"""


def check_inputs():
    verify(ROOT/"rival-reading.js", "bb2f08b800013d83bc2c012929cc4e8bd77a4d59fe66499cb5e5ac29a5083f1e")
    verify(ROOT/"read-claim.js", "dd7afd652973be20a37e2d0ccb938046c021448b91bd9ceaeababe5992515b49")


def replay():
    check_inputs()
    rev.appeal_replay.verify()
    verify(SOURCE/"test-exfever.json", PINS["test-exfever.json"])
    verify(rev.opinion_replay.FILE, rev.RECORDS)
    verify(rev.FILE, "68ea224154c6aa688b5434b483400cee8b8dd762723252898b8fb4155c8b4fe4")
    checks = json.loads(rev.FILE.read_bytes())["reads"]
    items = json.loads((SOURCE/"test-exfever.json").read_bytes())["items"]
    pairs = [[item["question"], item["P"]] for item in items]
    output = subprocess.run(["node", "-e", PROGRAM], input=json.dumps(pairs).encode(),
                            cwd=ROOT, check=True, stdout=subprocess.PIPE, timeout=45)
    result = json.loads(output.stdout)
    flagged, counts = [], Counter()
    for item, vote in zip(items, result["votes"], strict=True):
        key = item["qid"]
        require(vote["original"] == checks[str(key)][0], "Reader changed")
        counts[vote["status"]] += 1
        counts["attempted"] += vote["attempted"]
        if vote["hits"]:
            flagged.append(key)
            counts["flagRight" if item["gold_str"] == "True" else "flagWrong"] += 1
    for key, reader, both, outcome in result["changed"]:
        if key in flagged and reader:
            counts["reader_" + outcome] += 1
            if both:
                counts["both_" + outcome] += 1
    return dict(counts=counts, flagged=sorted(flagged))


def transfer():
    check_inputs()
    verify(dev.DATA, dev.EXPECTED)
    groups, seen = defaultdict(list), set()
    with dev.DATA.open(encoding="utf-8") as f:
        for line in f:
            item = json.loads(line)
            require(item["unique_id"] not in seen, "Duplicate row")
            seen.add(item["unique_id"])
            if item["revision_type"] == "real":
                groups[item["case_id"]].append(item)
    require(len(seen) == 63054 and len(groups) == 13645, "Unexpected source count")
    rows = [row for group in groups.values()
            if len(group) == 2 and group[0]["claim"] == group[1]["claim"]
            and group[0]["evidence"] != group[1]["evidence"]
            for row in sorted(group, key=lambda x: x["evidence"])]
    require(len(rows) == 2*5903, "Unexpected pair count")
    counts = {code: Counter() for code in dev.CODES.values()}
    js = """const R=require('./rival-reading');
    const inputs=JSON.parse(require('fs').readFileSync(0,'utf8'));
    process.stdout.write(JSON.stringify(inputs.map(p=>R.check(...p))))"""
    for start in range(0, len(rows), 2000):
        batch = rows[start:start+2000]
        inputs = [[x["claim"], x["evidence"]] for x in batch]
        result = subprocess.run(["node", "-e", js], cwd=ROOT, input=json.dumps(inputs).encode(),
                                stdout=subprocess.PIPE, check=True, timeout=60)
        for item, vote in zip(batch, json.loads(result.stdout), strict=True):
            group = counts[dev.CODES[item["label"]]]
            group[vote["original"]] += 1
            group[vote["status"]] += 1
            group["attempts"] += vote["attempted"]
            group["flags"] += bool(vote["hits"])
    return counts


if __name__ == "__main__":
    print(replay())
    print(transfer())
