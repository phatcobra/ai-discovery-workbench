"""Recompute bounded, paired arithmetic checks. No model or file I/O."""
from datetime import datetime
from decimal import Decimal
from fractions import Fraction
from random import SystemRandom
import re

UNITS = ("bps", "percent", "usd", "seconds", "count", "score", "ratio", "points")
DIRECTIONS = {"higher": 1, "lower": -1}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def exact(obj, fields, label):
    require(type(obj) is dict and obj.keys() == set(fields), label + ": wrong fields")


def identifier(value):
    require(type(value) is str and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,63}", value),
            "invalid identifier")
    return value


def timestamp(value):
    require(type(value) is str and re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z", value),
            "expected UTC timestamp with seconds")
    try:
        return datetime.strptime(value, "%Y-%m-%dT%H:%M:%SZ")
    except ValueError:
        raise ValueError("invalid UTC timestamp") from None


def number(value):
    require(type(value) in (int, Decimal), "measurement must be a JSON number")
    value = Decimal(value)
    require(value.is_finite() and abs(value.as_tuple().exponent) <= 12
            and value.copy_abs() <= 10**15, "measurement outside precision or range")
    return Fraction(value)


def quantity(x):
    """Exact rational, plus a rounded string for display only."""
    return {"exact": str(x), "display": format(Decimal(x.numerator) / Decimal(x.denominator), ".12g")}


def validate_policy(p):
    exact(p, ("version", "baseline", "candidates", "minimum_n", "minimum_groups",
              "from", "until", "as_of", "rules"), "policy")
    require(type(p["version"]) is int and p["version"] == 1, "unsupported policy version")
    base = identifier(p["baseline"])
    candidates = p["candidates"]
    require(type(candidates) is list and 1 <= len(candidates) <= 100, "expected 1 to 100 candidates")
    systems = [base] + [identifier(c) for c in candidates]
    require(len({s.casefold() for s in systems}) == len(systems), "duplicate system ID")
    for field in ("minimum_n", "minimum_groups"):
        require(type(p[field]) is int and 1 <= p[field] <= 1000000, "invalid " + field)
    start, end, cutoff = (timestamp(p[key]) for key in ("from", "until", "as_of"))
    require(start < end <= cutoff, "invalid evaluation window")
    rules = p["rules"]
    require(type(rules) is dict and 1 <= len(rules) <= 32, "expected 1 to 32 rules")
    require(len({identifier(k).casefold() for k in rules}) == len(rules), "duplicate metric")
    for r in rules.values():
        exact(r, ("unit", "direction", "limit", "min_improvement"), "rule")
        require(r["unit"] in UNITS and type(r["direction"]) is str
                and r["direction"] in DIRECTIONS, "unsupported unit or direction")
        number(r["limit"])
        number(r["min_improvement"])
    return systems


def aggregate(p, records):
    systems = validate_policy(p)
    exact(records, ("units", "rows"), "records")
    units = {k: r["unit"] for k, r in p["rules"].items()}
    require(records["units"] == units, "units must match the policy exactly")
    rows = records["rows"]
    require(type(rows) is list and 1 <= len(rows) <= 1000000, "no usable rows or row limit exceeded")
    total = {s: {k: Fraction() for k in units} for s in systems}
    ids, groups = set(), set()
    for i, row in enumerate(rows, 1):
        try:
            exact(row, ("event", "group", "known_at", "decision_at", "settled_at", "results"), "row")
            event = identifier(row["event"]).casefold()
            require(event not in ids, "duplicate event")
            ids.add(event)
            groups.add(identifier(row["group"]).casefold())
            for key in ("known_at", "decision_at", "settled_at"):
                timestamp(row[key])
            # All timestamps are canonical, fixed-length UTC strings.
            require(p["from"] <= row["decision_at"] < p["until"], "outside evaluation window")
            require(row["known_at"] <= row["decision_at"] < row["settled_at"] <= p["as_of"],
                    "late information or unavailable settlement")
            exact(row["results"], systems, "paired systems")
            for s, metrics in row["results"].items():
                exact(metrics, units, "metrics")
                for k, item in metrics.items():
                    exact(item, ("value", "cost"), "observation")
                    cost = number(item["cost"])
                    require(cost >= 0, "negative cost")
                    value = number(item["value"])
                    if units[k] == "count":
                        require(value.denominator == cost.denominator == 1 and value >= 0,
                                "raw counts and count costs must be nonnegative integers")
                    sign = DIRECTIONS[p["rules"][k]["direction"]]
                    total[s][k] += value - sign * cost
        except ValueError as e:
            raise ValueError(f"row {i}: {e}") from None
    means = {s: {k: x / len(rows) for k, x in scores.items()} for s, scores in total.items()}
    return means, len(rows), len(groups)


def decide(policy, records):
    """All comparisons are inclusive. Returns checks, never a release decision by itself."""
    means, n, groups = aggregate(policy, records)
    checks = [
        {"check": "minimum_n", "actual": n, "required": policy["minimum_n"],
         "met": n >= policy["minimum_n"]},
        {"check": "minimum_groups", "actual": groups, "required": policy["minimum_groups"],
         "met": groups >= policy["minimum_groups"]},
    ]
    for s in policy["candidates"]:
        for key, rule in policy["rules"].items():
            score = means[s][key]
            ref = means[policy["baseline"]][key]
            sign = DIRECTIONS[rule["direction"]]
            delta = sign * (score - ref)
            limit = number(rule["limit"])
            target = number(rule["min_improvement"])
            checks.append({
                "candidate": s, "metric": key, "unit": rule["unit"], "direction": rule["direction"],
                "mean": quantity(score), "limit": quantity(limit), "baseline_mean": quantity(ref),
                "improvement": quantity(delta), "min_improvement": quantity(target),
                "limit_met": sign * (score - limit) >= 0, "improvement_met": delta >= target,
                "met": sign * (score - limit) >= 0 and delta >= target,
            })
    return checks


def blind(policy, records):
    """All labels are removed before output. Local mapping is a separate return value."""
    means, n, groups = aggregate(policy, records)
    rng = SystemRandom()
    reserved = {key.casefold() for key in (*means, *policy["rules"])}
    reserved.update(row[field].casefold() for row in records["rows"] for field in ("event", "group"))

    def aliases(prefix, keys):
        keys = list(keys)
        rng.shuffle(keys)
        # Switch the whole prefix if any alias could be mistaken for an input ID.
        while any(f"{prefix}{i:03d}".casefold() in reserved for i in range(1, len(keys) + 1)):
            prefix += "X"
        return {f"{prefix}{i:03d}": k for i, k in enumerate(keys, 1)}

    systems = aliases("S", means)
    metrics = aliases("M", policy["rules"])
    public = {
        "status": "REVIEW_ONLY", "n": n, "groups": groups,
        "metrics": {alias: {k: policy["rules"][key][k] for k in ("direction", "unit")}
                    for alias, key in metrics.items()},
        "means": {alias: {m: quantity(means[s][key]) for m, key in metrics.items()}
                  for alias, s in systems.items()},
    }
    return public, {"systems": systems, "metrics": metrics}

