"""Independent calendar and realized-cost audit for the frozen GB grid choices."""
from datetime import date, timedelta
import json
from pathlib import Path
import re
import sys


ROOT = Path(__file__).resolve().parents[1] / "grid-choice-v1"
FIRST = date(2022, 11, 1)
EVALUATE = date(2025, 1, 1)
END = date(2026, 1, 1)
DAY = timedelta(days=1)


def require(ok, message):
    if not ok:
        raise ValueError(message)


def load(path):
    def unique(items):
        obj = {}
        for key, value in items:
            require(key not in obj, f"{path.name} repeats a JSON field {key!r}")
            obj[key] = value
        return obj

    return json.loads(path.read_text(encoding="utf-8-sig"), object_pairs_hook=unique)


def calendar(root):
    records = {}
    expected = FIRST
    for split in ("train", "select", "confirm"):
        days = load(root / (split + ".json"))["days"]
        require(isinstance(days, list) and days, f"Missing {split} calendar")
        for row in days:
            iso = expected.isoformat()
            require(row["date"] == iso, f"{split} expected {iso}, found {row['date']!r}")
            values = row["v"]
            require(isinstance(values, list) and len(values) == 48 and
                    all(v is None or (type(v) is int and v >= 0) for v in values),
                    f"{iso} must have 48 nonnegative integer or null values")
            records[expected] = values
            expected += DAY
    require(expected == END, f"Calendar ends at {expected - DAY}, expected {END - DAY}")
    return records


def eligible(records):
    # Look back by UTC calendar date, never by previous eligible observation.
    costs = {}
    current = EVALUATE
    while current < END:
        day = records[current]
        night, noon = day[4:10], day[24:30]
        history = [records[current - i * DAY] for i in range(1, 29)]
        complete = [None not in day[4:10] + day[24:30] for day in history]
        if (None not in night + noon and None not in history[0] and
                sum(complete[:7]) >= 4 and sum(complete) >= 14):
            costs[current.isoformat()] = (sum(night), sum(noon))
        current += DAY
    return costs


def match_numbers(record, name, **fields):
    for key, expected in fields.items():
        actual = record[key]
        require(type(actual) is int and actual == expected,
                f"{name}.{key} is {actual!r}, expected {expected}")


def check(root=ROOT):
    """Rebuild the roster and all published counts using only actions and raw UTC data."""
    root = Path(root)
    records = calendar(root)
    costs = eligible(records)
    result = load(root / "result.json")
    winner = result["winner"]
    require(isinstance(winner, str) and re.fullmatch(r"C[0-9]{3}", winner),
            "Expected a candidate ID of the form Cnnn")
    bases = result["baselines"]
    require(isinstance(bases, list) and bases, "No baselines to compare")
    ids = [b["id"] for b in bases]
    require(all(isinstance(i, str) and i.strip() for i in ids) and
            len(set(ids)) == len(ids) and winner not in ids, "Invalid or duplicate method ID")
    rows = result["rows"]
    require(isinstance(rows, list), "Expected a list of result rows")
    actions = {}
    for row in rows:
        iso = row["date"]
        require(iso in costs and iso not in actions, f"Unexpected or duplicate result date {iso}")
        require(isinstance(row["base"], list) and len(row["base"]) == len(bases),
                f"{iso} has the wrong number of baseline decisions")
        choices = [row["action"], *row["base"]]
        require(all(type(a) is int and a in (0, 1) for a in choices),
                f"{iso} requires integer decisions 0 (night) or 1 (noon)")
        actions[iso] = choices
    missing = costs.keys() - actions.keys()
    require(not missing, f"Missing eligible dates {sorted(missing)[:5]}")

    sums = [0] * (len(ids) + 1)
    correct = [0] * len(sums)
    paired = [dict(id=i, wins=0, losses=0, ties=0) for i in ids]
    lower = tied_dates = all_miss_win = all_right_loss = 0
    for iso, options in costs.items():
        best = min(options)
        lower += best
        tied_dates += options[0] == options[1]
        values = [options[a] for a in actions[iso]]
        for j, value in enumerate(values):
            sums[j] += value
            correct[j] += value == best
        for stats, rival in zip(paired, values[1:]):
            key = "wins" if values[0] < rival else "losses" if values[0] > rival else "ties"
            stats[key] += 1
        all_miss_win += values[0] < min(values[1:])
        all_right_loss += values[0] > max(values[1:])

    match_numbers(result, winner, scored=len(costs), sum=sums[0], correct=correct[0],
                  allMissWin=all_miss_win, allRightLoss=all_right_loss)
    for j, baseline in enumerate(bases, 1):
        match_numbers(baseline, baseline["id"], sum=sums[j], correct=correct[j])
        paired[j-1].update(sum=sums[j], correct=correct[j], excess=sums[j] - lower)
    return dict(calendarDays=len(records), scored=len(costs),
                omitted=(END - EVALUATE).days - len(costs), tiedDates=tied_dates,
                lowerBound=lower, winner=winner, sum=sums[0], correct=correct[0],
                excess=sums[0] - lower, allMissWin=all_miss_win, allRightLoss=all_right_loss,
                paired=paired)


if __name__ == "__main__":
    try:
        if len(sys.argv) > 2:
            raise ValueError("Usage: python -B tests/check_grid_choice.py [study-folder]")
        print(json.dumps(check(sys.argv[1] if len(sys.argv) == 2 else ROOT), indent=2))
    except (OSError, ValueError, KeyError, TypeError) as error:
        sys.exit(f"Grid choice verification failed: {error}")
