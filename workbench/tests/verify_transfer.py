"""Independent audit of the saved synthetic benchmark. Python standard library only.

Reads no project code. Derives labels from the published problem descriptions,
traverses the recorded rules, recomputes nearest neighbors, and reconstructs
all four paired comparisons. This cannot attest who generated a result.
"""
import itertools
import json
import math
from collections import Counter
from datetime import datetime
from fractions import Fraction
from hashlib import sha256
from pathlib import Path
from random import Random

ARMS = ["search", "greedy", "nearest", "stump", "fixed"]
FAMILIES = ["Relief logistics", "Meal production", "Ferry timetables",
            "Wetland care", "Vessel trim", "Search flights"]


def check(ok, reason):
    if not ok:
        raise ValueError(reason)


def digest(item):
    return sha256(json.dumps(item, sort_keys=True, separators=(",", ":"),
                             allow_nan=False).encode()).hexdigest()


def truth(task, x):
    """Use the stated physical constraints independently of the benchmark code."""
    p = task["parameters"]
    group = task["family"]
    if group == "Workshop":
        guests, helpers = x
        return [guests <= p["seats"],
                helpers >= p["min_stations"] and guests <= p["station_seats"] * helpers,
                guests <= 2 * p["seats"] and 2 * helpers <= p["helper_shifts"]]
    results = []
    for action in task["actions"]:
        if group == "Relief logistics":
            pallets, distance, deadline = x
            vehicle = p[action]
            trips = math.ceil(Fraction(pallets, vehicle["capacity"]))
            path = (2 * trips - 1) * distance
            elapsed = trips * vehicle["loading_minutes"] + Fraction(60 * path, vehicle["kph"])
            ok = elapsed <= deadline
        elif group == "Meal production":
            available = [stock // unit for stock, unit in zip(x, p["per_tray"][action])]
            ok = min(available) >= p["trays"]
        elif group == "Ferry timetables":
            arrival, budget = x
            route = p[action]
            departure = route["first"]
            while departure < arrival:
                departure += route["period"]
            ok = departure + route["ride"] <= arrival + budget
        elif group == "Wetland care":
            depth, rain, loss = x
            levels = [depth + d * (p["irrigation"][action] - loss) + rain * (d >= p["rain_day"])
                      for d in range(1, p["days"] + 1)]
            ok = min(levels) >= p["minimum"] and max(levels) <= p["maximum"]
        elif group == "Vessel trim":
            arms = [p["port_arm"], p["starboard_arm"], p["crate_arms"][action]]
            moment = sum(mass * arm for mass, arm in zip(x, arms))
            ok = sum(x) <= p["capacity"] and -p["limit"] <= moment <= p["limit"]
        elif group == "Search flights":
            east, north, deadline = x
            base = p[action]
            reach = base["speed"] * (deadline - base["preparation"])
            ok = reach >= 0 and math.hypot(east - base["east"], north - base["north"]) <= reach
        else:
            raise ValueError(group)
        results.append(ok)
    return results


def choose(y, totals):
    return max(range(3), key=lambda a: (sum(row[a] for row in y), totals[a], -a))


def tree(t, x, learned):
    if type(t) is int:
        check(t in range(3), "bad leaf")
        return t
    feature, cut, left, right = t
    check(type(feature) is int and 0 <= feature < len(x), "bad feature")
    limit = int(cut) if learned else Fraction(cut, 2)
    return tree(left if x[feature] <= limit else right, x, learned)


def policy(problem):
    """Recompute the nearest policy using exact rational distances, independently
    of the stored nearest weights. Check votes and tree choices from training.
    """
    m = problem["models"]
    xs = problem["x"]
    ys = [[v is True for v in row] for row in problem["y"]]
    totals = list(map(sum, zip(*ys)))
    scale = [max(col) - min(col) for col in zip(*xs)]
    common = math.lcm(*(n for n in scale if n))
    weights = [common**2 // (n*n) if n else 0 for n in scale]
    check(m["nearest"] == {"x": xs, "y": ys, "totals": totals, "weights": weights}, "nearest training")
    preferred = choose(ys, totals)
    check(preferred == m["fixed"], "fixed selection")
    has_fit = any(totals)
    # Normalize once. Products stay exact even across differently scaled features.
    factors = [Fraction(1, n*n) if n else 0 for n in scale]
    table = [{d: int(factor * d * d * common**2) for d in range(hi-lo+1)}
             for factor, (lo, hi) in zip(factors, problem["task"]["ranges"])]

    def decide(x):
        gaps = [sum(lookup[abs(a-b)] for lookup, a, b in zip(table, x, other)) for other in xs]
        best = min(gaps)
        nearest = choose([y for gap, y in zip(gaps, ys) if gap == best], totals)
        return [tree(m["search"]["tree"], x, True) if has_fit else -1,
                tree(m["greedy"], x, False), nearest, tree(m["stump"], x, False), preferred]
    return decide


def score(choices, y):
    check(len(choices) == len(ARMS), "choice count")
    check(all(type(a) is int and (a in range(3) or (i == 0 and a == -1))
              for i, a in enumerate(choices)), "choice id")
    return [int(a >= 0 and y[a] is True) for a in choices]


def checked(problem, workshop):
    task = problem["task"]
    x, y, rows = problem["x"], problem["y"], problem["rows"]
    n = 4 if workshop else 24
    check(len(x) == len(y) == n and len(rows) == 96, "sample size")
    features = x + [r[0] for r in rows]
    check(len(set(map(tuple, features))) == n + len(rows), "duplicate or leaked features")
    for point in features:
        check(len(point) == len(task["ranges"]) and
              all(type(v) is int and lo <= v <= hi for v, (lo, hi) in zip(point, task["ranges"])),
              "outside range")
    if workshop:
        check(x == [[6, 1], [6, 3], [18, 1], [18, 3]] and
              y == [[True, False, None], [True, None, False],
                    [False, False, True], [False, True, False]], "workshop inputs")
    else:
        check([truth(task, point) for point in x] == y, "training labels")
    decide = policy(problem)
    dev = list(map(sum, zip(*(score(decide(point), label) for point, label in zip(x, y)))))
    check(dev == problem["dev"] and dev[0] == problem["models"]["search"]["hits"], "dev wins")
    scores = []
    for point, label, choices in rows:
        check(all(type(v) is bool for v in label) and truth(task, point) == label, "test labels")
        check(choices == decide(point), "policy mismatch")
        scores.append(score(choices, label))
    counts = list(map(sum, zip(*scores)))
    check(counts == problem["scores"], "test wins")
    return scores


def outcomes(diffs):
    return [sum(d > 0 for d in diffs), diffs.count(0), sum(d < 0 for d in diffs)]


def intervals(deltas, n):
    random = Random(772094)
    draws = []
    for _ in range(5000):
        sample = [deltas[i + random.randrange(20)] for i in range(0, 120, 20) for _ in range(20)]
        draws.append(tuple(map(sum, zip(*sample))))
    tail = int(5000 * 0.025 / 4)
    for column in zip(*draws):
        rank = sorted(column)
        yield rank[tail] * 100 / n, rank[-1-tail] * 100 / n


def verify(data):
    spec = data["contract"]["spec"]
    r = data["remote"]
    receipt = r["receipt"]
    check(spec["arms"] == ARMS and spec["families"] == FAMILIES, "comparison arms")
    check((spec["train"], spec["test"], spec["perFamily"], spec["bootstrap"]) ==
          (24, 96, 20, 5000), "experiment sizes")
    check(digest(data["contract"]) == data["protocol"] == receipt["protocol"] == r["protocol"],
          "protocol digest")
    check(digest(r) == data["output"], "result digest")
    dates = list(map(datetime.fromisoformat, [receipt["at"], r["locked"], r["drawn"], r["completed"]]))
    check(all(t < u for t, u in itertools.pairwise(dates)), "timestamps")
    problems = r["results"]
    check(digest(r["trainSeed"]) == receipt["commit"], "training seed commitment")
    check(digest([{"id": p["id"], "x": p["x"], "y": p["y"]} for p in problems]) ==
          receipt["training"], "training data digest")
    check(digest({"training": receipt["training"], "protocol": r["protocol"],
                      "models": [p["models"] for p in problems]}) == r["lock"], "policy digest")
    check([p["id"] for p in problems] == ["Workshop"] + [f"P{i:03d}" for i in range(1, 121)],
          "problem list")
    check(len({digest(p["task"]) for p in problems}) == 121, "duplicate problem definition")
    check([p["task"]["family"] for p in problems] == ["Workshop"] + [f for f in FAMILIES for _ in range(20)],
          "family strata")
    rare = Counter(abstain=0, different=0, differentPass=0, exclusive=0, reverse=0)
    checked(problems[0], True)
    possible = 0
    observed, deltas = [], []
    for p in problems[1:]:
        try:
            hits = checked(p, False)
        except ValueError as err:
            raise ValueError(p["id"] + ": " + str(err)) from err
        observed.extend(hits)
        deltas.append([p["scores"][0] - other for other in p["scores"][1:]])
        for (_, labels, chosen), (first, *others) in zip(p["rows"], hits):
            possible += any(labels)
            rare["abstain"] += chosen[0] == -1
            different = chosen[0] >= 0 and chosen[0] not in chosen[1:]
            rare["different"] += different
            rare["differentPass"] += different and first
            rare["exclusive"] += first and not any(others)
            rare["reverse"] += not first and all(others)
    summary = r["summary"]
    n = len(observed)
    totals = list(map(sum, zip(*observed)))
    training = list(map(sum, zip(*(p["dev"] for p in problems[1:]))))
    check(n == summary["total"] and totals == summary["counts"], "pooled wins")
    check(possible == summary["possible"] and training == summary["training"], "feasible or dev totals")
    check(dict(rare) == summary["rare"], "rarity")
    check(len(summary["metrics"]) == 4, "contrast count")
    lower_bounds = []
    for i, ((lo, hi), metric) in enumerate(zip(intervals(deltas, n), summary["metrics"]), 1):
        lower_bounds.append(lo)
        expected = {"arm": ARMS[i], "tasks": outcomes([d[i-1] for d in deltas]),
                        "cases": outcomes([v[0] - v[i] for v in observed]),
                        "delta": (totals[0] - totals[i]) * 100 / n, "lower": lo, "upper": hi}
        check(expected == metric, "comparison " + ARMS[i] + " expected " + str(expected))
    check(min(lower_bounds) <= 0 and summary["verdict"] == "inconclusive", "saved verdict")
    return totals, dict(rare), problems[0]["scores"]


if __name__ == "__main__":
    check(score([-1, 2, 1, 0, 2], [False, False, True]) == [0, 1, 0, 0, 1],
          "abstention must never select the last action")
    source = Path(__file__).resolve().parents[1] / "transfer-results.json"
    totals, rare, workshop = verify(json.loads(source.read_bytes()))
    print("Verified 120 tasks, 11520 test cases, four paired contrasts including intervals.")
    print("Counts", totals, "rarity", rare, "workshop separate", workshop)
