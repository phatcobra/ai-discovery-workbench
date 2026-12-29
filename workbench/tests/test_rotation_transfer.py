"""Reconstruct the practice examples and replay the model splits without JS."""
import json
import re
import unittest
from fractions import Fraction
from itertools import combinations, combinations_with_replacement, product
from math import comb
from pathlib import Path

if __package__:
    from .test_rotation import MODELS, PAIRS, all_payoffs, original_tasks, raw_voters
else:
    from test_rotation import MODELS, PAIRS, all_payoffs, original_tasks, raw_voters


ROOT = Path(__file__).resolve().parents[1]
LABELS = {
    "routes": [f"{c} closed" for c in "ABCDEFG"],
    "stock": ["Need 28 wraps", "Need 36 fruit portions", "Need 36 drinks",
              "Budget falls to $100", "Only 5 cartons fit"],
    "news": ["Bookings withdrawn", "Staff withdrawn", "Site withdrawn"],
}


def practice(i, option, change):
    """Compute each cell from the printed rules, ignoring stored scores."""
    def numbers(s):
        return list(map(int, re.findall(r"[0-9]+", s)))

    a, b = numbers(option), numbers(change)
    if i == 0:
        return a[0] >= b[0]
    if i == 1:
        return a[0] <= b[0] <= a[1]
    if i == 2:
        return any(sum(subset) == b[0] for n in range(1, len(a)+1)
                   for subset in combinations(a, n))
    if i == 3:
        return a[0] >= b[0] and a[1] >= b[1]
    if i == 4:
        start = 60*b[0] + b[1]
        return 60*a[0] + a[1] <= start and start + 60 <= 60*a[2] + a[3]
    if i == 5:
        return set(option.split(" and ")).isdisjoint(change.removesuffix(" away").split(" and "))
    raise ValueError("Unknown practice case")


def patterns_from_replies():
    inputs = json.loads((ROOT / "family-corrected.json").read_bytes())["evidence"]["inputs"]
    options = original_tasks()
    patterns = {}
    for model, task in product(MODELS, LABELS):
        for i, turn in enumerate(inputs[model][task]):
            codes = json.loads(turn["reply"]["text"].removesuffix("<|eot|>"))["codes"]
            for raw in codes:
                code = raw if task == "routes" else "".join(sorted(raw))
                if code not in options[task]:
                    continue
                labels = [s for s, ok in zip(LABELS[task], options[task][code]) if ok]
                key = json.dumps([task, labels], separators=(",", ":"))
                patterns.setdefault(key, set()).add((model, i))
    return patterns


def team(patterns, tasks, rounds, omit=()):
    matches = {s: {model for model, i in offers if i in rounds}
               for s, offers in patterns.items() if json.loads(s)[0] in tasks and s not in omit}
    keys = sorted(s for s, models in matches.items() if models)
    passes = ["".join("1" if model in matches[s] else "0" for s in keys) for model in MODELS]
    return {"codes": list(MODELS), "scenarios": keys, "passes": passes, "votes": [s.count("1") for s in passes]}


def judge(data, groups):
    coverage = [sum(any(data["passes"][i][j] == "1" for i in group) for group in groups)
                for j in range(len(data["scenarios"]))]
    return {"counts": coverage, "total": sum(coverage), "worst": min(coverage), "denominator": len(groups)}


class TestRotationTransfer(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.saved = json.loads((ROOT / "rotation-results.json").read_bytes())
        cls.patterns = patterns_from_replies()

    def check_solution(self, data, k, report):
        """Prove optimality with both integer witnesses. Enumerate all fixed ties."""
        table = all_payoffs([[c == "1" for c in row] for row in data["passes"]], k)
        sol = report["solution"]
        q, n, d = sol["scenarios"], sol["numerator"], sol["denominator"]
        self.assertTrue(type(d) is int and d > 0 and type(n) is int and 0 <= n <= d)
        self.assertEqual(len(q), len(data["scenarios"]))
        self.assertTrue(all(type(x) is int and x >= 0 for x in q))
        self.assertEqual(sum(q), d)
        self.assertEqual(max(sum(x for x, bit in zip(q, v) if bit) for v in table.values()), n)
        plans = []
        for p in sol["plans"]:
            ids = tuple(p["ids"])
            self.assertIn(ids, table)
            self.assertTrue(type(p["weight"]) is int and 0 < p["weight"] <= d)
            plans.extend([ids]*p["weight"])
        self.assertEqual(len(plans), d)
        self.assertEqual(judge(data, plans)["worst"], n)
        fixed = max(table, key=lambda ids: sum(table[ids]))
        self.assertEqual(report["fixed"], {"ids": list(fixed), "covered": sum(table[fixed])})
        self.assertEqual(report["uniform"], {"numerator": min(map(sum, zip(*table.values()))),
                                                 "denominator": len(table)})
        patterns = set(table.values())
        total = comb(len(patterns)+d-1, d)
        rarity = {"length": d, "patterns": len(patterns)}
        if total > 150000:
            rarity["limited"] = True
        else:
            rarity["all"] = total
            rarity["optimal"] = sum(min(map(sum, zip(*groups))) == n
                                    for groups in combinations_with_replacement(patterns, d))
        self.assertEqual(report["rarity"], rarity)
        methods = {"schedule": plans, "fixed": [fixed], "uniform": list(table)}
        if "votes" in data:
            top = sorted(range(len(data["codes"])), key=lambda i: -data["votes"][i])[:k]
            popular = tuple(sorted(top))
            self.assertEqual(report["popular"], {"ids": list(popular), "covered": sum(table[popular])})
            methods["popular"] = [popular]
        return methods

    def test_examples_and_team(self):
        cases = json.loads((ROOT / "tests/rotation_cases.json").read_bytes())
        self.assertEqual(len(cases), 6)
        self.assertEqual(len(self.saved["reports"]), 45)
        for i, case in enumerate(cases):
            rows = ["".join(str(int(practice(i, a, b))) for b in case["scenarios"])
                    for a in case["options"]]
            self.assertEqual(rows, case["passes"])
        for name in [f"sample{i}" for i in range(6)] + ["team"]:
            records = [r for r in self.saved["reports"] if r["id"] == name]
            self.assertEqual(sorted(r["k"] for r in records), [1, 2, 3])
            if name == "team":
                data = team(self.patterns, LABELS, range(3))
                self.assertEqual(len(data["scenarios"]), 13)
            else:
                data = dict(cases[int(name[-1])])
                data["codes"] = data.pop("options")
            for r in records:
                with self.subTest(name=name, k=r["k"]):
                    self.assertEqual({key: r[key] for key in data}, data)
                    self.check_solution(data, r["k"], r)

    def test_three_option_catalogues(self):
        # Complement the one- and two-option coverage in test_rotation.py.
        tasks = original_tasks()
        votes = raw_voters(json.loads((ROOT / "family-corrected.json").read_bytes()), tasks)
        labels = dict(LABELS, pairs=[a+b+" closed" for a, b in PAIRS])
        expected = set(product(tasks, ("archive", "full")))
        for row in self.saved["reports"]:
            name, scope = row["id"], row["scope"]
            if row["k"] != 3 or name not in tasks:
                continue
            expected.remove((name, scope))
            codes = sorted(c for c in tasks[name] if scope == "full" or votes[name][c])
            data = {"codes": codes, "scenarios": labels[name], "votes": [len(votes[name][c]) for c in codes],
                        "passes": ["".join(str(int(x)) for x in tasks[name][c]) for c in codes]}
            self.assertEqual({key: row[key] for key in data}, data)
            self.check_solution(data, 3, row)
        self.assertFalse(expected)

    def test_all_task_and_round_splits(self):
        expected = set(product((*LABELS, "later"), [1, 2, 3]))
        totals = {}
        for row in self.saved["folds"]:
            name, k = row["excluded"], row["k"]
            expected.remove((name, k))
            later = name == "later"
            train = team(self.patterns, set(LABELS) - {name}, [0] if later else range(3))
            target = team(self.patterns, LABELS if later else [name], [1, 2] if later else range(3),
                          train["scenarios"])
            self.assertEqual(train, row["train"])
            self.assertEqual(target, row["target"])
            methods = self.check_solution(train, k, row["fit"])
            if later:
                self.assertEqual(target["scenarios"], [])
                self.assertIsNone(row["scores"])
                continue
            scores = {method: judge(target, groups) for method, groups in methods.items()}
            self.assertEqual(scores, row["scores"])
            if k == 2:
                for method, score in scores.items():
                    value = Fraction(score["total"], score["denominator"])
                    totals[method] = totals.get(method, 0) + value
        self.assertFalse(expected)
        self.assertEqual(totals, {"schedule": 9, "fixed": 10, "popular": 11, "uniform": Fraction(299, 36)})


if __name__ == "__main__":
    unittest.main()
