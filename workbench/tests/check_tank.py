"""Recompute the S063 toy problem with a separate Python interpreter.

Read the pinned development archive, check every historical action label,
then try all five-day schedules. Compare only after forming Python's counts.
"""
import json
import sys
from hashlib import sha256
from itertools import accumulate, product
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from node_runner import run_node

ROOT = Path(__file__).resolve().parents[1]
PIN = "a19ce913cd6f7cd66c2b7101e98ba1384f0e1fd62d32637eaea605a0d722d793"
STEPS = (0, 4, 7)
DAYS = range(1, 6)
RANGES = [[14, 50], [0, 32], [2, 14]]
CONTROLS = tuple((step,)*5 for step in STEPS)


def require(ok, why):
    if not ok:
        raise AssertionError(why)


def works(levels, rain, rain_day):
    """Levels already include the initial state, running action total and loss."""
    for day, level in enumerate(levels, 1):
        evening = level + (rain if day >= rain_day else 0)
        if evening < 13 or evening > 56:
            return False
    return True


def check_archive():
    raw = (ROOT / "selector-results.json").read_bytes()
    require(sha256(raw).hexdigest() == PIN, "Unexpected selector archive")
    doc = json.loads(raw)
    i, = (j for j, row in enumerate(doc["public"]) if row["id"] == "S063")
    task = doc["tasks"][i]
    require(task["family"] == "Wetland care" and task["signals"] == ["Depth", "Rain", "Loss"]
            and task["actions"] == ["No irrigation", "Drip", "Spray"]
            and task["ranges"] == RANGES and task["parameters"] == {
                "days": 5, "minimum": 13, "maximum": 56, "rain_day": 4,
                "irrigation": {"No irrigation": 0, "Drip": 4, "Spray": 7}},
            "Unexpected S063 rules")
    training = doc["public"][i]
    observed = doc["rows"][i]["labels"]
    probes = [r["x"] for r in doc["planned"][i]]
    require(len(training["x"]) == 24 and len(probes) == 96, "Unexpected archive sizes")
    seen = set()
    for xs, ys in ((training["x"], training["y"]), (probes, observed)):
        for x, y in zip(xs, ys, strict=True):
            require(tuple(x) not in seen and all(type(n) is int and lo <= n <= hi
                    for n, (lo, hi) in zip(x, RANGES, strict=True)), "Repeated or invalid inputs")
            seen.add(tuple(x))
            start, rain, loss = x
            reference = [works([start + day*(step-loss) for day in DAYS], rain, 4)
                         for step in STEPS]
            require(all(type(v) is bool for v in y) and reference == y, (x, reference, y))
    return len(seen)


def census():
    counts = {"total": 0, "fixed": 0, "variable": 0, "robustFixed": 0, "robustVariable": 0}
    schedules = [(tuple(accumulate(plan)), plan in CONTROLS)
                 for plan in product(STEPS, repeat=5)]
    require(len(schedules) == 243, "Incomplete schedule space")
    for start in range(14, 51):
        for loss in range(2, 15):
            # Each vector represents the depth on five evenings before adding
            # the single rainfall. Adding rain changes all subsequent evenings.
            dry = [(tuple(start + amount - day*loss for day, amount in enumerate(totals, 1)),
                    fixed) for totals, fixed in schedules]
            for rain in range(33):
                fixed = variable = robust_fixed = robust_variable = False
                for levels, constant in dry:
                    if not works(levels, rain, 4):
                        continue  # A robust schedule must also work on day four.
                    variable = True
                    fixed |= constant
                    if all(works(levels, rain, day) for day in (1, 2, 3, 5)):
                        robust_variable = True
                        robust_fixed |= constant
                counts["total"] += 1
                counts["fixed"] += fixed
                counts["variable"] += variable
                counts["robustFixed"] += robust_fixed
                counts["robustVariable"] += robust_variable
    return counts


def main():
    n = check_archive()
    print(f"Matched {n} S063 input triples and all {3*n} archived outcomes.")
    result = census()
    print("Python schedule totals", result, flush=True)
    out = run_node(["-e", "console.log(JSON.stringify(require('./rule-case').census()))"],
                         cwd=ROOT, capture_output=True, text=True, check=True, timeout=120)
    actual = json.loads(out.stdout)
    require(actual == result and all(type(x) is int for x in actual.values()),
            f"JavaScript census differs: {actual}")
    print("All five JavaScript counts match.")


if __name__ == "__main__":
    main()
