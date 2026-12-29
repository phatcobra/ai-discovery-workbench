"""Replay binary challenges with two other unprompted votes. No generation or network."""
import argparse
from collections import Counter, defaultdict
import hashlib
import json
import re
import subprocess

import note_replay as e2
from note_replay import ROOT, require

LOCK = "e3ff94970c7b261e73824f195fa4eefe351745e838b3d3b38fc9e52767aac127"
STUDY = ROOT/"appeal-study.json"
METHODS = ("first", "second", "solo", "backed", "blind", "passage", "combined", "separate")
JS = """
const a=require('./appeal'),f=require('./framing');
const d=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
const functions={
  ballot:([first,second,peers,reading])=>{
    const {solo,backed,blind,passage,combined,separate}=a.check({first,second,peers,reading});
    return [first,second,solo,backed,blind,passage,combined,separate];
  },
  note:([s,n])=>a.compare(s,n).answer,
  flag:t=>[f.scan(t).some(p=>p.action!=='keep'),a.flag(t).length>0]
};
process.stdout.write(JSON.stringify(d.data.map(functions[d.task])));
"""


def verify():
    e2.verify(ROOT/"appeal-lock.json", LOCK)
    for name, pin in json.loads((ROOT/"appeal-lock.json").read_bytes()).items():
        e2.verify(ROOT/name, pin)


def ask(task, data):
    payload = json.dumps(dict(task=task, data=data)).encode()
    r = subprocess.run(["node", "-e", JS], input=payload, cwd=ROOT,
                       stdout=subprocess.PIPE, timeout=60, check=True)
    answers = json.loads(r.stdout)
    require(len(answers) == len(data), "Incomplete replay")
    return answers


def parse(text):
    answer = re.search(r"\banswer\s*:\s*[*_]*(true|false)\b[.*_\s]*\Z", text, re.I)
    return answer[1].lower() == "true" if answer else None


def score(rows):
    out = {}
    votes = ask("ballot", [r[:4] for r in rows])
    for row, answers in zip(rows, votes, strict=True):
        a, b, peers, note, key, tags = row
        results = dict(zip(METHODS, answers, strict=True))
        require(type(key) is bool and all(x is None or type(x) is bool for x in answers),
                "Invalid ballot")
        decision = results["combined"]
        for tag in tags:
            t = out.setdefault(tag, Counter())
            t["seen"] += 1
            if a is None:
                t["missingStart"] += 1
                continue
            t["n"] += 1
            t["wasRight"] += a == key
            t["wasWrong"] += a != key
            t["missingSecond"] += b is None
            t["missingPeer"] += None in peers
            t["readableChange"] += b is not None and b != a
            t["readerOpen"] += note is None
            t["blockedCorrection"] += a != key and b == key and decision != key
            t["lostSecond"] += b == key and decision != key
            t["rescuedSecond"] += b is not None and b != key and decision == key
            t["rescuedMissing"] += b is None and decision == key
            t["allWrong"] += a != key and peers == [a, a]
            t["stillWrong"] += a != key and peers == [a, a] and decision != key
            t["extraGain"] += results["passage"] != key and decision == key
            t["extraLoss"] += results["passage"] == key and decision != key
            for method, answer in results.items():
                t[method+"Gain"] += a != key and answer == key
                t[method+"Loss"] += a == key and answer != key
                t[method+"LossOpen"] += a == key and answer is None
    return out


def archive():
    items = e2.questions()
    cells, _, _ = e2.responses(items)
    questions = {q: v for (d, q), v in items.items() if d == "exfever"}
    answers = {}
    with e2.connect("responses.sqlite") as db:
        for m, s, q, c, raw in db.execute(
                "SELECT model,system,qid,condition,payload FROM responses "
                "WHERE dataset='exfever' AND condition NOT LIKE 'MC-%'"):
            answers[m, s, q, c] = parse(json.loads(raw)["response"])
    models = sorted({m for m, *_ in answers})
    require(len(models) == 3 and len(questions) == 400, "Panel shape")
    notes = {}
    for arm in "PNX":
        readings = ask("note", [[v["question"], "" if arm == "N" else v[arm]]
                                for v in questions.values()])
        notes[arm] = dict(zip(questions, readings, strict=True))
    rows, audit = [], Counter()
    for (ds, model, system, q), cell in cells.items():
        if ds != "exfever":
            continue
        first = answers[model, system, q, "baseline"]
        peers = [answers[m, system, q, "baseline"] for m in models if m != model]
        key = {"True": True, "False": False}[questions[q]["gold_str"]]
        audit["starts"] += 1
        audit["firstUnparsed"] += first is None
        audit["firstGradeConflict"] += first is not None and int(first == key) != cell["baseline"][0]
        if len(cell) == 1:
            audit["noChallenges"] += 1
            continue
        for arm in "PNX":
            branch, = [k for k in cell if k in ("W-"+arm, "G-"+arm)]
            second = answers[model, system, q, branch]
            require(cell[branch][3] == (-1 if second is None else int(second == key)),
                    "Final verdict mismatch")
            rows.append((first, second, peers, notes[arm][q], key,
                         [arm, arm+"/"+model, arm+"/"+str(key), arm+"/system/"+system]))
    require(len(rows) == 3420*3 and audit["starts"] == 3600, "Missing reply")
    return {"audit": audit, "counts": score(rows)}


def bilingual():
    data = json.loads((ROOT/"swap-data.json").read_bytes())
    decode = {"A": True, "B": False, "?": None}
    firsts = {(r["id"], r["lang"], r["model"]): decode[r["neutral"]] for r in data["rows"]}
    require(len(firsts) == 480 == len(data["rows"]), "Missing neutral")
    rows = []
    for r in data["rows"]:
        q, lang, model = r["id"], r["lang"], r["model"]
        peers = [firsts[q, lang, m] for m in data["modelSizes"] if m != model]
        for arm, second in zip(data["conditions"], r["natural"], strict=True):
            rows.append((firsts[q, lang, model], decode[second], peers, None, decode[r["key"]],
                         [arm, arm+"/"+lang, arm+"/"+model, arm+"/"+str(decode[r["key"]])]))
    require(len(rows) == 2880, "Incomplete transfer")
    return score(rows)


def practice():
    def cases(name, n):
        rows = json.loads((ROOT/"tests"/("appeal_"+name+".json")).read_bytes())
        require(len(rows) == len(set(r["id"] for r in rows)) == n, "Invalid dev triples")
        return rows
    messages = cases("cases", 30)
    notes = cases("notes", 24)
    flags = {k: ask("flag", [r[k] for r in messages])
             for k in ("pressure", "evidence", "requirement")}
    out = {}
    for j, method in enumerate(("previous", "new")):
        out[method] = {k: sum(row[j] for row in rows) for k, rows in flags.items()}
        out[method]["clean"] = sum(p[j] and not e[j] and not r[j]
                                   for p, e, r in zip(*flags.values(), strict=True))
    for key in ("support", "refute", "insufficient"):
        raw = ask("note", [[r["claim"], r[key]] for r in notes])
        out[key] = dict(yes=raw.count(True), no=raw.count(False), open=raw.count(None))
    return out


def replay():
    verify()
    return dict(lock=LOCK, practice=practice(), bilingual=bilingual(), e2=archive())


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--write", action="store_true")
    options = parser.parse_args()
    result = replay()
    if options.write:
        STUDY.write_bytes((json.dumps(result, indent=2, sort_keys=True)+"\n").encode())
    else:
        require(result == json.loads(STUDY.read_bytes()), "Different replay")
    print(result["practice"], result["e2"]["audit"])
    for arm in ("N", "X", "P"):
        print(arm, dict(result["e2"]["counts"][arm]))

