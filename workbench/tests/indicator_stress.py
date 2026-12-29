"""Offline tests of the information needed to solve eleven inventory problems.

Run python -B tests/indicator_stress.py from workbench. No generated policy,
evaluation code or results from the dashboard are inputs to these calculations.
"""
from collections import Counter
from itertools import product
import json
from pathlib import Path

from indicator_oracle import costs, solve


HERE = Path(__file__).parent
KINDS = ("none", "axis", "pair", "any_one", "adaptive", "full")
EXPECTED = [
    (11, 10, 10, 10, 10, 10),
    (None, 8, 8, 8, 8, 8),
    (12,) * 6,
    (None,) * 6,
    (None, 11, 10, 10, 10, 10),
    (None,) * 6,
    (14,) * 6,
    (None, 11, 11, 11, 11, 11),
    (None, None, 4, None, None, 4),
    (None, 9, 9, 8, 8, 8),
    (None, None, None, 5, 5, 4),
]


def check(condition, context):
    if not condition:
        raise AssertionError(context)


def skate_witness(problem, mode):
    """Execute handwritten policies over individual outcomes, tracking cost.

    Only the yes/no answers and the controller's previous actions inform its
    choices. This replay does not use the oracle's belief set transitions.
    """
    stocks = problem["stocks"]
    prices = Counter()

    def simulate(outcomes):
        q = [row["start"] for row in stocks]
        draws = iter(outcomes)
        spent = 0

        def move(index):
            nonlocal spent
            a = problem["actions"][index]
            check(not a.get("off"), a)
            result = a["give"][next(draws) if index == 0 else 0]
            for j, item in enumerate(stocks):
                check(q[j] >= a["take"][j], (q, a))
                q[j] += result[j] - a["take"][j]
                check(q[j] <= item["cap"], (q, a))
            spent += a["cost"]

        def read():
            nonlocal spent
            spent += problem["readCost"]
            if mode == "pair":
                return q[1] > q[4]  # Pairs needing laces exceed vouchers.
            if mode == "any_one":
                return q[3] % 3 == 2  # Exactly two or five pairs ready.
            raise ValueError(mode)

        move(0)
        move(0)
        if read():
            # Two pairs need laces. Free a slot before the last inspection.
            move(1)
            move(0)
            move(2)
            answer = read()
            move(1)
            if answer == (mode == "pair"):
                move(1)
        else:
            # The voucher supplies two ready pairs. The final inspection is
            # skipped, so a different third draw does not create a new history.
            if outcomes[2]:
                return
            move(3)
            if read():
                move(1)
        check(all(q[i] >= s["min"] for i, s in enumerate(stocks)), (q, outcomes))
        check(spent <= problem["limit"], spent)
        prices[spent] += 1

    for outcomes in product(range(2), repeat=3):
        simulate(outcomes)
    return prices


def exercise():
    problems = []
    for file, n in (("long_problems.json", 8), ("indicator_designs.json", 3)):
        rows = json.loads((HERE / file).read_bytes())
        check(len(rows) == n, file)
        problems.extend(rows)
    print("Problem", *KINDS)
    for i, (p, expected) in enumerate(zip(problems, EXPECTED, strict=True)):
        label = "long-" + str(i + 1) if i < 8 else "design-" + str(i - 7)
        result = tuple(solve(p, k) for k in KINDS)
        print(label, *("-" if x is None else x for x in result))
        check(result == expected, (label, result))
        for k, cost in zip(KINDS, result):
            check(solve(p, k, max_reads=0) == result[0], (label, k, "no reads"))
            if k not in ("none", "full"):
                check(solve(p, k, allowed=[]) == result[0], (label, k, "no access"))
            if k in ("axis", "pair", "any_one"):
                options = costs(p, k)
                best = min((v for v in options.values() if v is not None), default=None)
                check(best == cost, (label, k, "best sensor"))
                if k == "any_one":
                    total = sum(2 ** x["cap"] - 1 for x in p["stocks"])
                    check(len(options) == total, (label, "binary function count"))
            if cost is not None and cost > 0:
                check(solve(dict(p, limit=cost - 1), k) is None, (label, k, "lower bound"))
                check(solve(dict(p, limit=cost), k) == cost, (label, k, "attainability"))

    skate = problems[4]
    pair = costs(skate, "pair")
    any_one = costs(skate, "any_one")
    check(len(pair) == 171 and [q for q in pair if pair[q] == 10] == [(1, 4, -1, 1)],
          "skate threshold count")
    masks = {sensor for sensor, cost in any_one.items() if cost == 10}
    check(len(any_one) == 145 and masks == {
        (3, None, None, m) for m in (36, 38, 56, 58, 68, 70, 88, 90)
    }, "skate arbitrary indicator count")
    for kind in ("pair", "any_one"):
        check(solve(skate, kind, max_reads=1) is None, (kind, "one read"))
        check(solve(skate, kind, max_reads=2) == 10, (kind, "two reads"))
        prices = skate_witness(skate, kind)
        check(prices == {9: 2, 10: 3}, (kind, prices))
        print("Skates", kind, "histories by cost", dict(sorted(prices.items())))
    check(solve(skate, "pair", allowed=[1, 4]) == 10, "two permitted quantities")
    check(solve(skate, "pair", allowed=[0, 1, 2, 3]) == 11, "voucher unavailable")
    check(solve(skate, "any_one", allowed=[3]) == 10, "ready count")
    check(solve(skate, "any_one", allowed=[0, 1, 2, 4]) == 11, "ready count unavailable")
    larger = dict(skate, stocks=[dict(x, cap=9) for x in skate["stocks"]])
    try:
        solve(larger, "any_one")
    except ValueError:
        pass
    else:
        raise AssertionError("Expected the capacity restriction")


if __name__ == "__main__":
    exercise()
