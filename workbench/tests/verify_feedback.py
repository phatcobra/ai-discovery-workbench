"""Independent offline audit of the synthetic feedback trial. Run with python -B."""
import json
import re
import sys
from itertools import combinations, product
from pathlib import Path

CONTROL = {"routes": "SAET", "stock": "AA", "news": "AB"}
SYNTAX = {"routes": r"S[A-G]{2}T", "stock": r"[A-G]{1,6}", "news": r"[A-I]{2}"}
REPORTS = {"Bookings": "AB", "Staff": "CD", "Site": "E"}
STRESS = ("Need 28 wraps", "Need 36 fruit portions", "Need 36 drinks",
          "Budget falls to $100", "Only 5 cartons fit")


def _score(task, code):
    """Physical feasibility, including the supplied control."""
    pattern = SYNTAX[task]
    if not isinstance(code, str) or not re.fullmatch(pattern, code):
        return {"ok": False, "canonical": "", "family": "", "passes": []}
    if task == "routes":
        first, second = code[1:3]
        # Total minutes for the connected pairs, including both outside legs.
        minutes = {"AE": 8, "AF": 14, "BE": 11, "BF": 11, "BG": 12,
                   "CE": 11, "CF": 15, "CG": 10, "DE": 12, "DF": 12, "DG": 13}
        key, family = code, "via " + first
        ok = minutes.get(first + second, 13) <= 12
        passes = [h + " closed" for h in "ABCDEFG" if h not in code]
    elif task == "stock":
        key, family = "".join(sorted(code)), "".join(sorted(set(code)))
        a, b, c, d, e, f, g = map(code.count, "ABCDEFG")
        wraps = 12 * (a + b) + 8 * (e + f)
        fruit = 12 * a + 16 * c + 8 * e + 10 * g
        drinks = 12 * a + 16 * d + 8 * f + 10 * g
        cost = 54 * a + 30 * b + 13 * c + 10 * d + 26 * e + 24 * f + 15 * g
        ok = min(wraps, fruit, drinks) >= 24 and cost <= 110
        tests = wraps >= 28, fruit >= 36, drinks >= 36, cost <= 100, len(code) <= 5
        passes = [s for s, passed in zip(STRESS, tests) if passed]
    else:
        key = "".join(sorted(code.replace("F", "A")))
        facts = set(key)
        ok = len(facts) == 2 and facts <= set("ABCDE")
        used = [name for name, group in REPORTS.items() if facts.intersection(group)]
        family = " + ".join(used) if ok else ""
        passes = [name + " withdrawn" for name in REPORTS if name not in used]
    return {"ok": ok, "canonical": key, "family": family, "passes": passes if ok else []}


def check(task, code):
    """Score a single alternative before deduplicating the run."""
    result = _score(task, code)
    if "A" in result["canonical"]:
        result.update(ok=False, passes=[])
    return result


def require(condition, message):
    if not condition:
        raise ValueError(message)


def self_test():
    """Count every ordered spelling, then collapse by plan, family and scenario set."""
    domains = {
        "routes": ("S" + x + y + "T" for x, y in product("ABCDEFG", repeat=2)),
        "stock": ("".join(p) for k in range(1, 7) for p in product("ABCDEFG", repeat=k)),
        "news": ("".join(p) for p in product("ABCDEFGHI", repeat=2)),
    }
    expected = {"routes": (49, 7, 7, 3, 7), "stock": (137256, 1740, 24, 17, 8),
                "news": (81, 12, 6, 4, 4)}
    for task, codes in domains.items():
        unique = {}
        valid = 0
        for total, code in enumerate(codes, 1):
            item = check(task, code)
            if item["ok"]:
                valid += 1
                require(unique.setdefault(item["canonical"], item) == item, code)
        families = {r["family"] for r in unique.values()}
        patterns = {tuple(r["passes"]) for r in unique.values()}
        counts = total, valid, len(unique), len(families), len(patterns)
        require(counts == expected[task], f"Unexpected {task} counts {counts}")
        for code in (None, "-", CONTROL[task], CONTROL[task].lower(), next(iter(unique)) + "\n"):
            require(not check(task, code)["ok"], f"Accepted {task} {code!r}")
    for task, accepted, rejected in (
        ("routes", ["SBGT"], ["SDGT", "SEBT"]),
        ("stock", ["BEFGG", "BBCCDD"], ["CEFFF", "BBCCDDD", "BBCCD"]),
        ("news", ["CD", "DC"], ["FC", "AF", "CC", "BG"]),
    ):
        for code in accepted + rejected:
            require(check(task, code)["ok"] == (code in accepted), f"Boundary error {code}")
    require(check("stock", "CFFFG")["passes"] == list(STRESS[3:]), "$100 budget")
    require(check("news", "CF") == check("news", "AC"), "Alias mismatch")


def best_shortlist(base, eligible):
    """Exhaustively compare all subsets with the control always included."""
    best = None
    for size in range(min(4, len(eligible)) + 1):
        for keys in combinations(sorted(eligible), size):
            entries = [eligible[k] for k in keys]
            families = list(dict.fromkeys(r["family"] for r in entries))
            patterns = {tuple(r["passes"]) for r in [base, *entries]}
            covered = set().union(*patterns)
            score = [len(covered), len(families), len(patterns) - 1, size, -sum(map(len, keys))]
            if best is None or score > best["metrics"]:
                best = {"items": list(keys), "metrics": score, "distinct": len(eligible), "families": families,
                            "patterns": len(patterns) - 1, "covered": sorted(covered)}
    return best


def submissions(task, reply):
    """Return None for an unusable reply. Preserve repeated JSON keys for rejection."""
    text = reply.get("text")
    if reply.get("done_reason") != "stop" or not isinstance(text, str) or len(text) > 12000:
        return None
    try:
        obj = json.loads(text, object_pairs_hook=tuple)
    except ValueError:
        return None
    if isinstance(obj, tuple) and len(obj) == 1 and obj[0][0] == "codes":
        codes = obj[0][1]
        if isinstance(codes, list) and len(codes) == 4 and all(_score(task, c)["canonical"] for c in codes):
            return codes
    return None


def audit_arm(task, arm, rounds):
    require(len(rounds) == 3, f"{task}/{arm} expected three rounds")
    base = _score(task, CONTROL[task])
    require(base["ok"], f"Invalid {task} control")
    seen, model = {}, {}
    count = 0
    for number, turn in enumerate(rounds, 1):
        where = f"{task}/{arm}/{number}"
        codes = [] if arm == "solo" else submissions(task, turn["reply"])
        require(turn["invalid"] is (codes is None) and
                [r["code"] for r in turn["rows"] if r["via"] == "model"] == (codes or []),
                f"{where} model proposals")
        require(sum(r["via"] == "edit" for r in turn["rows"]) <= 32 and
                len(turn["rows"]) <= (48 if turn["invalid"] else 52), f"{where} budget")
        for pos, row in enumerate(turn["rows"], 1):
            count += 1
            code, via = row["code"], row["via"]
            at = f"{where} row {pos} {code!r}"
            require(via in ("model", "edit", "explore"), f"{at} source")
            r = _score(task, code)
            key = r["canonical"]
            require(key and row["key"] == key, f"{at} syntax or canonical key")
            if not r["ok"]:
                status = "failed"
            elif "A" in key:
                status = "excluded"
            else:
                status = "duplicate" if key in seen else "valid"
                seen[key] = r
                if via == "model":
                    model[key] = r  # Includes rediscoveries after a software proposal.
            require(row["status"] == status, f"{at} expected {status}")
            require(row["family"] == r["family"] and row["passes"] == r["passes"],
                    f"{at} family or scenarios")
        for tag, eligible in (("raw", model), ("kept", seen)):
            expected = best_shortlist(base, eligible)
            for field, value in expected.items():
                actual = turn[tag][field]
                require((sorted(actual) if field == "covered" else actual) == value,
                        f"{where}/{tag} incorrect {field}")
    return count


def audit(data):
    tasks = data["tasks"]
    require(sorted(t["id"] for t in tasks) == sorted(CONTROL), "Expected each task once")
    count = 0
    for task in tasks:
        require(set(task["arms"]) == {"repeat", "feedback", "solo"}, "Incorrect trial arms")
        for arm, rounds in task["arms"].items():
            count += audit_arm(task["id"], arm, rounds)
    return count


if __name__ == "__main__":
    self_test()
    print("Verified 7 route, 24 stock and 6 news alternatives.")
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[1] / "feedback-results.json"
    print(f"Audited {audit(json.loads(path.read_bytes()))} trials and 54 cumulative shortlists.")
