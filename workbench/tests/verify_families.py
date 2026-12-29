"""Independent replay of the public family report. No provider or private inputs.

The physical rules, parser and exhaustive shortlist search use the separate
Python reference from verify_feedback. This file reconstructs every software
trial from the parsed reply and previous records before checking score sets.
Run with --self-test to check old fixtures and deliberate corruptions only.
"""
import json
import sys
from collections import Counter, deque
from functools import lru_cache
from hashlib import sha256
from itertools import combinations_with_replacement, product
from pathlib import Path

if __package__:
    from .verify_feedback import CONTROL, _score, best_shortlist, require, submissions
else:
    from verify_feedback import CONTROL, _score, best_shortlist, require, submissions

ROOT = Path(__file__).resolve().parents[1]
CHAINS = {"routes": ["qwen", "deepseek", "llama1"],
          "stock": ["gemma", "mistral", "phi"],
          "news": ["glimmer", "llama3", "granite"]}
INDIVIDUALS = tuple(name for names in CHAINS.values() for name in names)
ALL = INDIVIDUALS + ("relay", "solo")


def digest(obj):
    raw = json.dumps(obj, sort_keys=True, separators=(",", ":"), allow_nan=False)
    return sha256(raw.encode()).hexdigest()


@lru_cache(None)
def universe(task):
    if task == "routes":
        return tuple(f"S{a}{b}T" for a, b in product("BCDEFG", repeat=2))
    letters, sizes = ("BCDEFG", range(1, 7)) if task == "stock" else ("BCDEGHI", [2])
    return tuple("".join(combo) for n in sizes
                 for combo in combinations_with_replacement(letters, n))


@lru_cache(None)
def neighbors(task, parent):
    if task == "routes":
        return tuple(key for key in universe(task)
                     if sum(a != b for a, b in zip(parent, key)) == 1)
    prior = Counter(parent)
    result = []
    for key in universe(task):
        if abs(len(key)-len(parent)) > 1:
            continue
        overlap = sum((prior & Counter(key)).values())
        if max(len(key), len(parent))-overlap == 1:
            result.append(key)
    return tuple(result)


def proposals(task, codes, seen, winners, solo):
    """Recover each candidate, its origin and parent without reading the trial log."""
    used = set(seen)
    seeds = []
    for code in codes:
        key = _score(task, code)["canonical"]
        used.add(key)
        seeds.append(key)
        yield code, "model", ""
    niches = {}
    for key, result in winners.items():
        niche = result["family"], tuple(result["passes"])
        if niche not in niches or len(key) < len(niches[niche]):
            niches[niche] = key
    seeds.extend(niches.values())
    seeds.append(CONTROL[task])
    queues = {p: deque(neighbors(task, p)) for p in dict.fromkeys(seeds)}
    edits = 0
    while queues and edits < 32:
        for parent in list(queues):
            q = queues[parent]
            while q and q[0] in used:
                q.popleft()
            if not q:
                del queues[parent]
                continue
            key = q.popleft()
            used.add(key)
            edits += 1
            yield key, "edit", parent
            if edits == 32:
                break
    rest = [key for key in universe(task) if key not in used]
    count = min(len(rest), (52 if solo else 48) - edits)
    for i in range(count):
        yield rest[(2*i+1)*len(rest)//(2*count)], "explore", ""


@lru_cache(None)
def shortlist(task, keys):
    return best_shortlist(_score(task, CONTROL[task]), {k: _score(task, k) for k in keys})


def audit_task(task, name, rounds):
    solo = name == "solo"
    require(len(rounds) == 3, f"{task}/{name}: use explicit missing markers")
    seen, raw, winners = set(), set(), {}
    for i, turn in enumerate(rounds, 1):
        at = f"{task}/{name}/{i}"
        reply = turn["reply"]
        require((reply is None) == solo, at + " solo reply")
        if not solo and reply.get("done_reason") == "missing":
            require(not reply.get("text"), at + " missing reply contains text")
        codes = [] if solo else submissions(task, reply)
        require(turn["invalid"] is (codes is None), at + " reply acceptance")
        expected = list(proposals(task, codes or [], seen, winners, solo))
        actual = [(r["code"], r["via"], r["parent"]) for r in turn["rows"]]
        require(expected == actual, at + " proposals or edit parents")
        for row in turn["rows"]:
            item = _score(task, row["code"])
            key = item["canonical"]
            if not item["ok"]:
                decision = "failed"
            elif "A" in key:
                decision = "excluded"
            else:
                decision = "duplicate" if key in seen else "valid"
                winners.setdefault(key, item)
                if row["via"] == "model":
                    raw.add(key)
            seen.add(key)
            require((key, decision, item["family"], item["passes"]) ==
                    (row["key"], row["status"], row["family"], row["passes"]),
                    at + " invalid decision for " + row["code"])
        for label, keys in (("raw", raw), ("kept", winners)):
            expected = shortlist(task, tuple(sorted(keys)))
            observed = dict(turn[label], covered=sorted(turn[label]["covered"]))
            require(observed == expected, at + " wrong " + label + " shortlist")
    return {(task, k) for k in raw}, {(task, k) for k in winners}


def signatures(codes):
    return {(t, tuple(_score(t, k)["passes"])) for t, k in codes}


def audit(data):
    plan, runs = data["plan"], data["runs"]
    require(data["protocol"] == digest(plan), "plan hash")
    require(set(plan["models"]) == set(INDIVIDUALS) and plan["chains"] == CHAINS, "models or chains")
    require(set(runs) == set(ALL), "arm names")
    require(set(data["scores"]) == set(ALL) | {"pool"}, "score names")
    raw, assisted = {}, {}
    trials = missing = invalid = replies = 0
    for arm in ALL:
        require(set(runs[arm]) == set(CONTROL), arm + " tasks")
        raw[arm], assisted[arm] = set(), set()
        for task, turns in runs[arm].items():
            model, combined = audit_task(task, arm, turns)
            raw[arm].update(model)
            assisted[arm].update(combined)
            trials += sum(len(t["rows"]) for t in turns)
            if arm == "solo":
                continue
            for i, turn in enumerate(turns):
                if arm == "relay" and i == 0:
                    require(turn == runs[CHAINS[task][0]][task][0], "unshared first relay turn")
                    continue
                replies += 1
                missing += turn["reply"]["done_reason"] == "missing"
                invalid += turn["invalid"]
    require(replies == 87, "reply opportunity count")
    for groups in (raw, assisted):
        groups["pool"] = set().union(*(groups[k] for k in INDIVIDUALS))
    patterns = {arm: signatures(codes) for arm, codes in raw.items()}
    share = Counter(sig for arm in INDIVIDUALS for sig in patterns[arm])
    for arm, codes in raw.items():
        exclusive = sum(share[sig] == 1 for sig in patterns[arm]) if arm in INDIVIDUALS else 0
        expected = {"codes": len(codes), "patterns": len(patterns[arm]), "exclusive": exclusive,
                        "assisted": len(signatures(assisted[arm])), "assistedCodes": len(assisted[arm])}
        for metric, value in expected.items():
            actual = data["scores"][arm][metric]
            require(type(actual) is int and actual == value,
                    f"{arm} {metric}: expected {value}, saw {actual}")
    return {"trials": trials, "slots": replies, "missing": missing, "malformed": invalid-missing}


def self_test():
    """Archived three-task fixture only. No inference, no fresh performance result."""
    fixture = json.loads((ROOT / "feedback-results.json").read_bytes())
    for task in fixture["tasks"]:
        for arm, turns in task["arms"].items():
            audit_task(task["id"], arm, turns)
    turns = fixture["tasks"][0]["arms"]["feedback"]
    task = fixture["tasks"][0]["id"]
    row = turns[0]["rows"][0]
    for key in ("status", "parent", "passes", "via"):
        old = row[key]
        row[key] = "altered"
        try:
            audit_task(task, "fixture", turns)
        except ValueError:
            pass
        else:
            raise ValueError("Missed a corrupted " + key)
        finally:
            row[key] = old
    require(submissions(task, {"text": "", "done_reason": "missing"}) is None, "missing reply")
    # Make a synthetic nine-arm cohort from the archived fixture. The routes
    # domain is exhausted in 36 trials even with all model replies missing.
    def samples(arm):
        return {t["id"]: t["arms"][arm] for t in fixture["tasks"]}

    def scores(codes, patterns, exclusive, assisted_codes, assisted):
        return {"codes": codes, "patterns": patterns, "exclusive": exclusive,
                    "assistedCodes": assisted_codes, "assisted": assisted}

    plan = {"models": dict.fromkeys(INDIVIDUALS), "chains": CHAINS}
    runs = {k: samples("feedback") for k in ALL}
    runs["solo"] = samples("solo")
    runs["phi"] = samples("repeat")
    runs["granite"]["routes"] = [
        dict(r, reply={"text": "", "done_reason": "missing"}, invalid=True)
        for r in runs["solo"]["routes"]]
    expected = {k: scores(3, 3, 0, 19, 14) for k in ALL}
    expected.update(solo=scores(0, 0, 0, 22, 16), phi=scores(4, 4, 2, 20, 15),
                    granite=scores(2, 2, 0, 19, 14), pool=scores(5, 5, 0, 22, 15))
    mock = {"protocol": digest(plan), "plan": plan, "runs": runs, "scores": expected}
    require(audit(mock)["missing"] == 3, "missing count")
    expected["phi"]["exclusive"] = 0
    try:
        audit(mock)
    except ValueError as e:
        require("phi exclusive" in str(e), str(e))
    else:
        raise ValueError("Missed altered exclusive count")
    print("Archived fixture, simulated nine-model scores, missing rounds and five corruptions checked.")


if __name__ == "__main__":
    if sys.argv[1:] == ["--self-test"]:
        self_test()
    elif not sys.argv[1:]:
        print("Verified nine individual arms, relay, solo and pool.",
              audit(json.loads((ROOT / "family-results.json").read_bytes())))
    else:
        raise SystemExit("Use no option or --self-test.")
