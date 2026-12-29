"""Offline verification of archived policy graphs and the follow-up comparisons."""
import unittest
from collections import Counter
from itertools import product
from statistics import correlation

if __package__:
    from .test_limits_study import (
        base,
        enabled,
        enumerate_methods,
        load,
        passes,
        settings,
        solve,
    )
else:
    from test_limits_study import (
        base,
        enabled,
        enumerate_methods,
        load,
        passes,
        settings,
        solve,
    )


def key(s):
    return tuple(s["start"]), tuple(s["min"]), s["limit"]


def neighbors(values, cap):
    values = tuple(values)
    result = {values}
    for j, limit in enumerate(cap):
        for x in (values[j] + 1, values[j] - 1):
            if 0 <= x <= limit:
                result.add(values[:j] + (x,) + values[j+1:])
    return result


def history(raw, experiment):
    """Rebuild even the selection points of situations without admissions."""
    _, cap = enabled(raw)
    excluded = {key(base(raw)), key(experiment["d"]["base"])}
    for part in ("cases", "probes", "validation"):
        excluded.update(map(key, experiment[part]))
    for case in experiment["cases"]:
        # A census only generates selection data for a successful fixed route.
        if solve(raw, case)["fixed"] is not None:
            for points in settings(cap, case):
                excluded.update(map(key, points))
    return excluded


class LimitsCheck(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.check = load("limits-check.json")
        cls.study = load("limits-study.json")
        cls.raw = load("tests/backup_problems.json")
        cls.old = load("backup-study.json")["experiments"]

    def check_plan(self, raw, case, plan, minimum):
        """Follow every outcome and read from the original input through the graph."""
        if minimum is None:
            self.assertIsNone(plan)
            return
        moves, cap = enabled(raw)
        steps = plan["steps"]
        reached, used = set(), set()
        costs, reads = [], []

        def walk(index, possible, spent, checks, path):
            self.assertTrue(type(index) is int and 0 <= index < len(steps))
            self.assertNotIn(index, path)
            self.assertLessEqual(spent, case["limit"])
            reached.add(index)
            step = steps[index]
            stated = list(map(tuple, step["possible"]))
            self.assertEqual(len(stated), len(possible))
            self.assertEqual(set(stated), possible)
            action, links = step["action"], step["next"]
            self.assertIs(type(action), int)
            path = path | {index}
            if action == -1:
                self.assertEqual(links, [])
                for s in possible:
                    self.assertTrue(all(n >= t for n, t in zip(s, case["min"], strict=True)))
                costs.append(spent)
                reads.append(checks)
            elif action == -2:
                self.assertGreater(len(stated), 1)
                for state, child in zip(stated, links, strict=True):
                    walk(child, {state}, spent + raw["readCost"], checks + 1, path)
            else:
                self.assertIn(action, range(len(moves)))
                self.assertEqual(len(links), 1)
                used.add(action)
                move = moves[action]
                outcomes = set()
                for s in possible:
                    left = [n - t for n, t in zip(s, move["take"], strict=True)]
                    self.assertGreaterEqual(min(left), 0)
                    for effect in move["give"]:
                        new = tuple(n + x for n, x in zip(left, effect, strict=True))
                        self.assertTrue(all(n <= c for n, c in zip(new, cap, strict=True)))
                        outcomes.add(new)
                walk(links[0], outcomes, spent + move["cost"], checks, path)

        walk(0, {tuple(case["start"])}, 0, 0, set())
        self.assertEqual(reached, set(range(len(steps))))
        self.assertEqual(plan["mask"], sum(1 << i for i in used))
        self.assertEqual(plan["checks"], max(reads))
        self.assertEqual(plan["cost"], max(costs))
        self.assertEqual(plan["cost"], minimum)

    def test_old_policies_and_budget_relaxations(self):
        extras = {(r["i"], r["j"]): r for r in self.check["extra"]}
        self.assertEqual(len(extras), len(self.check["extra"]))
        for i, group in enumerate(zip(self.raw, self.old, self.check["policies"], strict=True)):
            raw, experiment, plans = group
            for j, (case, plan) in enumerate(zip(experiment["cases"], plans, strict=True)):
                with self.subTest(contract=i, case=j):
                    minimum = solve(raw, case)["adaptive"]
                    self.check_plan(raw, case, plan, minimum)
                    if minimum is None:
                        relaxed = solve(raw, dict(case, limit=60))["adaptive"]
                        if relaxed is not None:
                            archived = extras.pop((i, j))
                            self.assertGreater(relaxed, case["limit"])
                            self.assertEqual(archived["cost"], relaxed)
                            self.check_plan(raw, dict(case, limit=relaxed), archived["plan"], relaxed)
        self.assertFalse(extras)

    def test_new_policies_and_boundaries(self):
        for i, (raw, record) in enumerate(zip(load("tests/long_problems.json"),
                                              self.check["next"], strict=True)):
            with self.subTest(problem=i):
                case = base(raw)
                moves, cap = enabled(raw)
                self.assertEqual(record["d"], {"base": case, "moves": moves, "cap": cap})
                self.assertEqual(record["readCost"], raw["readCost"])
                exact = solve(raw, case)
                fb, bound = record["feedback"], record["boundary"]
                self.assertEqual(fb["best"], exact["adaptive"])
                self.assertEqual(fb["fixed"], exact["fixed"])
                self.check_plan(raw, case, fb["fast"], exact["adaptive"])
                for group in record["fixed"]["groups"]:
                    word = group["word"]
                    self.assertTrue(passes(moves, word, cap, case))
                    self.assertEqual(group["cost"], sum(moves[x]["cost"] for x in word))
                    self.assertEqual(group["mask"], sum(1 << i for i in set(word)))
                minimum = exact["adaptive"]
                if minimum is None:
                    minimum = solve(raw, dict(case, limit=60))["adaptive"]
                if minimum is None:
                    self.assertEqual(bound, {"status": "no-through-60"})
                else:
                    self.assertEqual(bound["status"], "known")
                    self.assertEqual(bound["at"], minimum)
                    self.assertEqual(bound["below"], minimum - 1 if minimum else None)
                    self.assertEqual(bound["extra"], max(0, minimum - case["limit"]))
                    self.check_plan(raw, dict(case, limit=minimum), bound["fast"], minimum)

    def check_comparison(self, follow, chosen, moves, cap):
        cases = follow["cases"]
        vectors = {}
        for row, choice in zip(follow["rows"], chosen, strict=True):
            self.assertEqual(row["id"], choice["id"])
            bits = [int(passes(moves, choice["word"], cap, point)) for point in cases]
            self.assertEqual(row["vector"], bits)
            first = next(iter(vectors.values()), bits)
            pairs = Counter(zip(first, bits, strict=True))
            gains, losses = pairs[0, 1], pairs[1, 0]
            self.assertEqual(row["wins"], sum(bits))
            self.assertEqual((row["gains"], row["losses"]), (gains, losses))
            coefficients = []
            for (prior, prev), pair in zip(vectors.items(), row["correlations"], strict=True):
                self.assertEqual(pair["id"], prior)
                if len(set(bits)) < 2 or len(set(prev)) < 2:
                    self.assertIsNone(pair["r"])
                    coefficients.append(None)
                else:
                    r = correlation(bits, prev)
                    self.assertAlmostEqual(pair["r"], r, places=12)
                    coefficients.append(abs(r))
            if not vectors:
                status = "reference"
            elif not cases:
                status = "missing"
            elif not any(bits):
                status = "failed"
            elif not gains:
                status = "no-rescue"
            elif None in coefficients:
                status = "undefined"
            else:
                status = "passed" if max(coefficients) <= .20 else "correlated"
            self.assertEqual(row["status"], status)
            vectors[choice["id"]] = bits

    def test_complete_disjoint_follow_up_and_method_comparisons(self):
        old = self.study["prior"]
        wanted = {(i, j) for i, group in enumerate(old)
                  for j, row in enumerate(group) if row["admissions"]}
        histories = [history(raw, exp) for raw, exp in zip(self.raw, self.old, strict=True)]
        for row in self.check["rows"]:
            i, j = row["i"], row["j"]
            with self.subTest(contract=i, case=j):
                wanted.remove((i, j))
                raw, case = self.raw[i], self.old[i]["cases"][j]
                moves, cap = enabled(raw)
                selected, follow = row["selection"], row["follow"]
                probes, validation = settings(cap, case)
                self.assertEqual((selected["probes"], selected["validation"]), (probes, validation))
                expected, ranks = enumerate_methods(raw, case)
                admissions = {r["id"]: r for r in old[i][j]["admissions"]}
                self.assertEqual(admissions.keys(), ranks.keys())
                wins = sum(r["count"] for r in expected)
                for saved, rebuilt in zip(selected["rows"], expected, strict=True):
                    for field in ("id", "word", "signature", "vector", "validation", "pass"):
                        self.assertEqual(saved[field], rebuilt[field])
                    self.assertEqual(saved["count"], str(rebuilt["count"]))
                    self.assertEqual(saved["belowTenth"], 10 * rebuilt["count"] < wins)
                    self.assertEqual(saved["validity"], sum(rebuilt["validation"]) / 12)
                    name = rebuilt["id"]
                    if name in ranks:
                        rank, novelty, score = ranks[name]
                        self.assertEqual(saved["rank"], rank)
                        self.assertAlmostEqual(saved["score"], score)
                        self.assertAlmostEqual(saved["novelty"], novelty)
                        self.assertEqual(saved["decision"], "accepted")
                        for field, value in admissions[name].items():
                            self.assertEqual(saved[field], value)
                    else:
                        self.assertIsNone(saved.get("rank"))
                starts = neighbors(case["start"], cap)
                targets = neighbors(case["min"], cap)
                budgets = {b for b in range(61) if abs(b - case["limit"]) <= 1}
                allowed = set(product(starts, targets, budgets)) - histories[i]
                actual = set(map(key, follow["cases"]))
                self.assertFalse(actual & histories[i])
                self.assertEqual(len(actual), len(follow["cases"]))
                self.assertEqual(actual, allowed)
                chosen = [expected[0]] + sorted(
                    (r for r in expected if r["id"] in ranks), key=lambda r: ranks[r["id"]][0])
                self.check_comparison(follow, chosen, moves, cap)
        self.assertFalse(wanted)


if __name__ == "__main__":
    unittest.main()
