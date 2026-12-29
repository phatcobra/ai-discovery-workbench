"""Independent bounded planning audit for the archived backup study.

Uses only the original permitted actions, capacities, read charges, and the
recorded scenario inputs. A counted sequence ends on guaranteed success or
when it cannot legally continue. Branches of nature do not multiply counts.
"""
import json
import unittest
from functools import cache
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def solve(raw, case):
    """Minimum guaranteed costs and terminal fixed action-string counts.

    Positive action costs bound the recursion by the actual budget. Reading
    stock splits a nonsingleton belief into singletons, even for a free read,
    so reading again without taking a positive-cost action is never useful.
    """
    cap = tuple(stock["cap"] for stock in raw["stocks"])
    target = tuple(case["min"])
    actions = [a for a in raw["actions"] if not a.get("off", False)]
    read_cost = raw.get("readCost", 0)
    if read_cost < 0 or any(a["cost"] <= 0 for a in actions):
        raise ValueError("Invalid step cost or inventory read charge")

    def advance(possibilities, action):
        after = set()
        for state in possibilities:
            left = tuple(x - t for x, t in zip(state, action["take"], strict=True))
            if min(left) < 0:
                return None
            for outcome in action["give"]:
                new = tuple(x + y for x, y in zip(left, outcome, strict=True))
                if any(x > c for x, c in zip(new, cap, strict=True)):
                    return None
                after.add(new)
        return frozenset(after)

    @cache
    def visit(possibilities, remaining):
        if all(all(x >= y for x, y in zip(state, target, strict=True))
               for state in possibilities):
            return 0, 0, 1, 0
        fixed_costs, adaptive_costs = [], []
        wins = dead = 0
        for action in actions:
            charge = action["cost"]
            if charge > remaining:
                continue
            after = advance(possibilities, action)
            if after is None:
                continue
            # Distinct actions and paid loops count even when states coincide.
            fixed, adaptive, hits, misses = visit(after, remaining - charge)
            wins += hits
            dead += misses
            if fixed is not None:
                fixed_costs.append(charge + fixed)
            if adaptive is not None:
                adaptive_costs.append(charge + adaptive)
        if wins + dead == 0:
            dead = 1

        # The controller may pay to read now or wait, and must have a
        # continuation in every possible state. Reads never count as words.
        if len(possibilities) > 1 and read_cost <= remaining:
            branches = [visit(frozenset([s]), remaining - read_cost)[1]
                        for s in possibilities]
            if None not in branches:
                adaptive_costs.append(read_cost + max(branches))
        return min(fixed_costs, default=None), min(adaptive_costs, default=None), wins, dead

    try:
        f, a, wins, dead = visit(frozenset([tuple(case["start"])]), case["limit"])
        return {"fixed": f, "adaptive": a, "wins": wins, "dead": dead}
    finally:
        visit.cache_clear()


def replay():
    """Finish all searches before looking up recorded comparison outcomes."""
    inputs = json.loads((ROOT / "tests" / "backup_problems.json").read_bytes())
    study = json.loads((ROOT / "backup-study.json").read_bytes())["experiments"]
    computed = [[solve(raw, case) for case in experiment["cases"]]
                for raw, experiment in zip(inputs, study, strict=True)]
    return computed, study


class SearchLimits(unittest.TestCase):
    def test_count_paid_loops_but_stop_at_first_success(self):
        raw = {"stocks": [{"cap": 6}], "actions": [
            {"take": [0], "give": [[1]], "cost": 1},
            {"take": [0], "give": [[0]], "cost": 1},
            {"take": [0], "give": [[5]], "cost": 1, "off": True},
        ]}
        case = {"start": [0], "min": [5], "limit": 6}
        # Five advances, or one idle before one of those five advances.
        self.assertEqual(solve(raw, case), {"fixed": 5, "adaptive": 5, "wins": 6, "dead": 57})
        self.assertEqual(solve(raw, dict(case, start=[5])),
                         {"fixed": 0, "adaptive": 0, "wins": 1, "dead": 0})

    def test_read_all_outcomes_and_reject_partial_overflow(self):
        raw = {"stocks": [{"cap": 1}] * 4, "readCost": 1, "actions": [
            {"take": [1, 0, 0, 0], "give": [[0, 1, 0, 0], [0, 0, 1, 0]], "cost": 1},
            {"take": [0, 1, 0, 0], "give": [[0, 0, 0, 1]], "cost": 2},
            {"take": [0, 0, 1, 0], "give": [[0, 0, 0, 1]], "cost": 3},
            {"take": [1, 0, 0, 0], "give": [[0, 0, 0, 1], [0, 0, 0, 2]], "cost": 1},
        ]}
        case = {"start": [1, 0, 0, 0], "min": [0, 0, 0, 1], "limit": 5}
        self.assertEqual(solve(raw, case), {"fixed": None, "adaptive": 5, "wins": 0, "dead": 1})
        self.assertIsNone(solve(raw, dict(case, limit=4))["adaptive"])
        self.assertEqual(solve(dict(raw, readCost=0), case)["adaptive"], 4)
        shortcut = {"take": [1, 0, 0, 0], "give": [[0, 0, 0, 1]], "cost": 6}
        raw["actions"].append(shortcut)
        self.assertEqual(solve(raw, dict(case, limit=6)),
                         {"fixed": 6, "adaptive": 5, "wins": 1, "dead": 1})

    def test_exact_feasibility_of_all_archived_cases(self):
        computed, old = replay()
        self.assertEqual(len(computed), 8)
        for i, (answers, experiment) in enumerate(zip(computed, old, strict=True)):
            self.assertEqual(len(answers), 48)
            recorded = experiment["outcomes"]
            moves = experiment["d"]["moves"]
            prices = {row["id"]: sum(moves[k]["cost"] for k in row["word"])
                      for row in experiment["rows"]}
            for j, (result, outcome) in enumerate(zip(answers, recorded, strict=True)):
                with self.subTest(contract=i, case=j):
                    self.assertGreater(result["wins"] + result["dead"], 0)
                    self.assertEqual(result["wins"] > 0, result["fixed"] is not None)
                    self.assertEqual(outcome["all"] is not None, result["fixed"] is not None)
                    if outcome["all"] is not None:
                        self.assertEqual(prices[outcome["all"]], result["fixed"])
                    # An empirical equality here, not a general property of reading.
                    self.assertEqual(result["adaptive"], result["fixed"])
        all_cases = [x for group in computed for x in group]
        self.assertEqual([sum(x["fixed"] is not None for x in group) for group in computed],
                         [30, 19, 35, 40, 24, 24, 22, 13])
        self.assertEqual(sum(x["fixed"] == 0 for x in all_cases), 36)
        self.assertEqual(sum(x["adaptive"] is None for x in all_cases), 177)
        self.assertEqual(sum(x["wins"] for x in all_cases), 735)
        self.assertEqual(sum(x["dead"] for x in all_cases), 1355)


if __name__ == "__main__":
    unittest.main()
