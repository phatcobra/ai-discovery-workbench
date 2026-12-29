"""Local differential checks on data only. Never import code from the benchmark."""
import argparse
from collections import Counter
from copy import deepcopy
import hashlib
import inspect
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = ROOT.parent / "work" / "eval-data" / "HumanEvalPlus.jsonl"
DIGEST = "50d50fda1ecf4c9168d762456ae29c1d8b8b922e68c66964f7891c98d93a04b7"
LOCK = "b45869d7b4347bafff2f3c700abfa751b836ceb5e00b5b4ac94876fcd71e6828"


def sha(b):
    return hashlib.sha256(b).hexdigest()


def check(ok, reason):
    if not ok:
        raise ValueError(reason)


def corpus():
    manifest = (ROOT / "rescue-lock.json").read_bytes()
    check(sha(manifest) == LOCK, "Changed study manifest")
    for name, digest in json.loads(manifest).items():
        check(sha((ROOT/name).read_bytes()) == digest, name)
    raw = DATA.read_bytes()
    check(sha(raw) == DIGEST, "Data differ from v0.1.9")
    doc = json.loads((ROOT/"retry-study.json").read_bytes())
    entries = {int(item["task_id"].split("/")[1]): item for item in map(json.loads, raw.splitlines())}
    check(len(entries) == 164, "Unexpected task count")
    selected = {}
    for r in doc["rows"]:
        both = r["samples"][0] + r["samples"][1]
        check(len(both) == 16, "Missing attempts")
        if any(a == b == "pass" for _, a, b in both):
            continue
        i = int(r["id"].split("/")[1])
        item = entries[i]
        check(item["task_id"] == r["id"], "Wrong task")
        selected[i] = {k: item[k] for k in ["entry_point", "base_input", "plus_input"]}
        selected[i]["oldBasic"] = sum(a == "pass" for _, a, _ in both)
        selected[i]["oldUnique"] = len(set(v[0] for v in both))
    check(len(selected) == 25, "Mismatch in failed tasks")
    return selected


def score(i, args, target, actual):
    import archive_task_oracle as oracle
    if i == 32:
        signed = oracle._poly(args[0], actual) <= 1e-4
        same = math.isfinite(actual) and abs(target - actual) <= 1e-4 + 1e-7 * abs(target)
        return signed and same, oracle.root_ok(args, actual)
    same = target == actual
    if isinstance(target, float) and type(actual) in (int, float):
        same = same or abs(target - actual) <= 1e-6 + 1e-7 * abs(target)
    return same, same and (i != 137 or type(actual) == type(target))


def audit():
    questions = corpus()
    import archive_task_oracle as oracle
    from number_proposals import RULES as numeric
    from sequence_proposals import RULES as sequence
    implementations = {**numeric, **sequence}
    check(set(implementations) == set(questions) and not set(numeric).intersection(sequence), "Candidate roster")
    results = {}
    for i, item in questions.items():
        banks = implementations[i]
        check(set(banks) == {"plain", "alternative"}, "Two functions required")
        result = {k: item[k] for k in ("entry_point","oldBasic","oldUnique")}
        result["methods"] = {k: {"name": fn.__name__, "source": sha(inspect.getsource(fn).encode())}
                             for k, fn in banks.items()}
        seen = set()
        for suite in ("base", "plus"):
            rows = item[suite + "_input"]
            bits = {k: [] for k in banks}
            extra = {k: [] for k in banks}
            errors = {k: Counter() for k in banks}
            for args in rows:
                seen.add(json.dumps(args, ensure_ascii=True))
                target = oracle.expected(i, args)
                for method, fn in banks.items():
                    supplied = deepcopy(args)
                    try:
                        output = fn(*supplied)
                        passed, special = score(i, args, target, output)
                        check(supplied == args, "Input changed")
                        del output
                    except (ArithmeticError, ValueError, TypeError, IndexError) as err:
                        errors[method][type(err).__name__] += 1
                        passed = special = False
                    bits[method].append("1" if passed else "0")
                    extra[method].append("1" if special else "0")
            result[suite] = len(rows)
            for method in banks:
                result["methods"][method][suite] = {
                    "passed": bits[method].count("1"), "bits": "".join(bits[method]),
                    "exceptions": dict(errors[method]), "special": extra[method].count("1")}
        result["unique"] = len(seen)
        for method, rec in result["methods"].items():
            rec["all"] = all(rec[s]["passed"] == result[s] for s in ("base","plus"))
        results[str(i)] = result
    return {"lock": LOCK, "data": DIGEST, "tasks": results}


def save(doc, dest, record=False):
    data = (json.dumps(doc, sort_keys=True, separators=(",", ":")) + "\n").encode()
    if record:
        with dest.open("xb") as f:
            f.write(data)
    if dest.exists():
        check(dest.read_bytes() == data, "Changed scores")
        print("Matched", dest.name, sha(data))


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--record", action="store_true")
    args = cli.parse_args()
    study = audit()
    save(study, ROOT/"rescue-study.json", args.record)
    for i, r in study["tasks"].items():
        print(i,r["entry_point"],r["base"],r["plus"],
              [(v["base"]["passed"],v["plus"]["passed"],v["base"]["special"]+v["plus"]["special"])
               for v in r["methods"].values()])

