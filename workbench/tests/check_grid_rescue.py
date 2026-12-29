"""Read-only replay of the GB controls, C009 and reported rescue decisions."""
from datetime import date, timedelta
from functools import lru_cache
import json
import math
from pathlib import Path
import sys


ROOT = Path(__file__).resolve().parents[1]
OLD = ROOT / "grid-choice-v1"
NEW = ROOT / "grid-rescue-v1"
DAY = timedelta(days=1)


def require(ok, why):
    if not ok:
        raise ValueError(why)


def read(path):
    def unique(pairs):
        obj = dict(pairs)
        require(len(obj) == len(pairs), f"Duplicate JSON key in {path.name}")
        return obj
    return json.loads(path.read_text(encoding="utf-8-sig"), object_pairs_hook=unique)


def calendar(path, start, end):
    result = {}
    for row in read(path)["days"]:
        require(start.isoformat() == row["date"], f"{path.name} expected {start}")
        v = row["v"]
        require(isinstance(v, list) and len(v) == 48 and
                all(x is None or type(x) is int and x >= 0 for x in v),
                f"Invalid readings for {start}")
        result[start] = v
        start += DAY
    require(start == end, f"Wrong end date in {path.name}")
    return result


def windows(v):
    if None not in v[4:10] + v[24:30]:
        return [sum(v[4:10]), sum(v[24:30])]


def features(day, prior):
    # prior[0] is yesterday. Never look into today's slots when building inputs.
    v = prior[0]
    costs = [windows(x) for x in prior]
    gaps = [(c[0] - c[1]) / 6 if c else None for c in costs]
    week = [x for x in reversed(gaps[:7]) if x is not None]
    month = [x for x in reversed(gaps) if x is not None]
    if None in v or len(week) < 4 or len(month) < 14:
        return None
    avg = lambda x: sum(x) / len(x)
    close = avg(v[44:])
    night, noon = (z / 6 for z in costs[0])
    weekly, monthly = avg(week), avg(month)
    angle = 2 * math.pi * ((day - date(2022, 12, 21)).days * 86400000) / (86400000 * 365.2425)
    intercept = [1, math.cos(angle), math.sin(angle), math.cos(2*angle),
                 math.sin(2*angle), int(day.weekday() >= 5)]
    values = [close, night, noon, close - avg(v[38:42]), close - avg(v[32:38]),
              avg(v), max(v) - min(v), weekly, monthly]
    # Integer thousandths give the same ordering as the rounded C009 signals.
    signals = tuple(math.floor(1000 * x + .5) for x in
                    (-100 * math.cos(angle), close - noon, close - night))
    return ((gaps[0], gaps[6], weekly, monthly),
            intercept + [x / 100 for x in values], signals)


def eligible(raw, year):
    for day in sorted(raw):
        if day.year != year:
            continue
        f = features(day, [raw[day-i*DAY] for i in range(1, 29)])
        c = windows(raw[day])
        if f and c:
            yield day, f, c


def dot(a, b):
    return math.fsum(x*y for x, y in zip(a, b))


def ridge(x, y):
    """Ridge via augmented QR, independent of the JS normal-equation solver."""
    k = len(x[0])
    design = x + [[int(i == j) for j in range(k)] for i in range(1, k)]
    target = y + [0] * (k-1)
    basis, upper = [], [[0.]*k for _ in range(k)]
    for j, col in enumerate(zip(*design)):
        for i, q in enumerate(basis):
            upper[i][j] = dot(q, col)
            col = [v - upper[i][j]*w for v, w in zip(col, q)]
        upper[j][j] = math.sqrt(dot(col, col))
        basis.append([v / upper[j][j] for v in col])
    beta = [0.] * k
    for j in reversed(range(k)):
        beta[j] = (dot(basis[j], target) - dot(upper[j], beta)) / upper[j][j]
    return beta


def fold009(rows):
    """Enumerate all zero-, one- and two-split shapes for one training fold."""
    x = [f[2] for _, f, _ in rows]
    cost = [c for _, _, c in rows]
    bounds = [(min(col), max(col)) for col in zip(*x)]

    @lru_cache(None)
    def leaf(group):
        wins = [sum(cost[i][a] == min(cost[i]) for i in group) for a in (0, 1)]
        return max(wins), frozenset(a for a in (0, 1) if wins[a] == max(wins))

    def shapes(group, splits):
        if splits == 0:
            yield leaf(group)
            return
        for axis in range(3):
            values = sorted({x[i][axis] for i in group})
            for low, high in zip(values, values[1:]):
                left = tuple(i for i in group if x[i][axis] <= low)
                right = tuple(i for i in group if x[i][axis] >= high)
                for n in range(splits):
                    for u, a in shapes(left, n):
                        for v, b in shapes(right, splits-1-n):
                            yield u + v, (axis, low, high, a, b)

    # Every label is observed. Maximizing hits automatically minimizes misses.
    best, tied = (-1, 0), []
    for size in range(3):
        for hits, shape in shapes(tuple(range(len(x))), size):
            score = hits, -size
            if score > best:
                best, tied = score, []
            if score == best:
                tied.append(shape)

    def predict(query):
        def possible(tree):
            if isinstance(tree, frozenset):
                return tree
            axis, low, high, left, right = tree
            value = query[axis]
            if value <= low:
                return possible(left)
            if value >= high:
                return possible(right)
            return possible(left) | possible(right)
        if all(a <= val <= b for val, (a, b) in zip(query, bounds)):
            actions = set().union(*(possible(t) for t in tied))
            if len(actions) == 1:
                return actions.pop()
    return predict


def train(old=OLD):
    data = calendar(old / "train.json", date(2022, 11, 1), date(2024, 1, 1))
    rows = list(eligible(data, 2023))
    gaps = [(a-b)/6 for _, _, (a, b) in rows]
    beta = ridge([f[1] for _, f, _ in rows], gaps)
    fixed = int(sum(gaps) > 0)
    months = {m: int(sum(a-b for d, _, (a, b) in rows if d.month == m) > 0)
              for m in range(1, 13)}
    models = [fold009(rows[i::12]) for i in range(12)]

    def predict(day, f):
        trailing, vector, signals = f
        linear = int(dot(vector, beta) > 0)
        baseline = [fixed] + [fixed if g is None else int(g > 0) for g in trailing]
        baseline += [months[day.month], linear]
        votes = [m(signals) for m in models]
        n = 12 - votes.count(None)
        old_action = linear
        for a in (0, 1):
            if n >= 3 and votes.count(a) * 3 >= n * 2:
                old_action = a
        return baseline, old_action
    return predict


def match(record, expected, where):
    for field, value in expected.items():
        got = record[field]
        require(type(got) is int and got == value,
                f"{where}.{field} expected {value}, found {got!r}")


def audit(result, roster, predict):
    controls, old, strategies = result["controls"], result["old"], result["strategies"]
    require(isinstance(controls, list) and len(controls) == 7, "Expected seven controls")
    require(isinstance(strategies, list) and strategies, "Missing rescue policies")
    methods = [*controls, old, *strategies]
    ids = [m["id"] for m in methods]
    require(all(isinstance(i, str) and i.strip() for i in ids) and len(set(ids)) == len(ids),
            "Missing or duplicate method ID")
    totals = [dict(sum=0, correct=0) for _ in methods]
    for t in totals[8:]:
        t.update(caught=0, harmed=0, delta=0)
    unanimous = misses = tied = 0
    rows = {r["date"]: r for r in result["rows"]}
    require(len(rows) == len(result["rows"]), "Duplicate date")
    require(set(rows) == {d.isoformat() for d, _, _ in roster}, "Eligibility mismatch")
    for day, f, costs in roster:
        r = rows[day.isoformat()]
        require(r["cost"] == costs and all(type(v) is int for v in r["cost"]),
                f"{day} incorrect slot sums")
        base, prev = predict(day, f)
        require(r["base"] == base, f"{day} expected controls {base}, found {r['base']}")
        require(r["old"] == prev, f"{day} expected C009 action {prev}, found {r['old']}")
        choices = r["actions"]
        require(isinstance(choices, list) and len(choices) == len(strategies),
                f"{day} missing strategy actions")
        require(all(type(a) is int and a in (0, 1) for a in [*r["base"], r["old"], *choices]),
                f"{day} action must be integer 0 or 1")
        best = min(costs)
        for t, a in zip(totals, [*base, prev, *choices]):
            t["sum"] += costs[a]
            t["correct"] += costs[a] == best
        if len(set(base)) != 1:
            require(all(a == prev for a in choices), f"{day} changed a non-unanimous date")
            continue
        unanimous += 1
        shared = costs[base[0]]
        misses += shared > best
        tied += costs[0] == costs[1]
        for t, a in zip(totals[8:], choices):
            gain = shared - costs[a]
            t["caught"] += gain > 0
            t["harmed"] += gain < 0
            t["delta"] += gain
    summary = dict(n=len(rows), unanimous=unanimous, misses=misses)
    match(result, summary, "study")
    for m, t in zip(methods, totals):
        match(m, t, m["id"])
    return dict(**summary, unanimousTies=tied, omitted=334-len(rows),
                methods=[dict(id=i, **t) for i, t in zip(ids, totals)])


def check(root=NEW, old=OLD):
    root, old = Path(root), Path(old)
    model = train(old)
    days = calendar(old / "confirm.json", date(2025, 1, 1), date(2026, 1, 1))
    days.update(calendar(root / "fresh.json", date(2026, 1, 1), date(2026, 12, 1)))
    return audit(read(root / "result.json"), list(eligible(days, 2026)), model)


if __name__ == "__main__":
    try:
        print(json.dumps(check(), indent=2))
    except (OSError, ValueError, KeyError, TypeError) as e:
        sys.exit(f"Grid rescue verification failed: {e}")
