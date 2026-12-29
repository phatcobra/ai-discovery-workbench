"""Check the synthetic rotation study from the raw nine-model evidence.

This audit enumerates the original choices in Python and treats every reported
weight as an integer. No optimization library, browser or model is required.
"""
import copy
import hashlib
import json
import unittest
from fractions import Fraction
from itertools import combinations, combinations_with_replacement, product
from math import comb
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MODELS = ("deepseek", "gemma", "glimmer", "granite", "llama1", "llama3",
          "mistral", "phi", "qwen")
HUBS = "BCDEFG"
PAIRS = list(combinations(HUBS, 2))
SUPPLIES = {"B": (12, 0, 0, 30), "C": (0, 16, 0, 13), "D": (0, 0, 16, 10),
                "E": (8, 8, 0, 26), "F": (8, 0, 8, 24), "G": (0, 10, 10, 15)}


def original_tasks():
    """Transcribed directed links, per-carton totals and report dependencies."""
    tasks = {"routes": {}, "pairs": {}, "stock": {}, "news": {}}
    # First and last legs are fixed by the two intermediate stops. Exclude A.
    for i, j in product(range(3), repeat=2):
        first, last = "BCD"[i], "EFG"[j]
        middle = ((3, 2, 4), (2, 5, 1), (2, 1, 3))[i][j]
        if (4, 5, 6)[i] + middle + (4, 5, 4)[j] > 12:
            continue
        code = "S" + first + last + "T"
        tasks["routes"][code] = tuple(hub not in code for hub in "ABCDEFG")
        tasks["pairs"][code] = tuple(a not in code and b not in code for a, b in PAIRS)

    for n in range(1, 7):
        for letters in combinations_with_replacement(SUPPLIES, n):
            w, f, d, cost = map(sum, zip(*(SUPPLIES[c] for c in letters)))
            if min(w, f, d) >= 24 and cost <= 110:
                tasks["stock"]["".join(letters)] = (w >= 28, f >= 36, d >= 36,
                                                       cost <= 100, n <= 5)

    # No A or its alias F. G, H and I have no evidence. C and D depend on
    # the same report. Reversing the display order does not make a new choice.
    for a, b in combinations("BCDE", 2):
        tasks["news"][a+b] = tuple(a not in group and b not in group
                                   for group in ("B", "CD", "E"))
    return tasks


def raw_voters(doc, tasks):
    """Ignore software edits, relay, published scores and even acceptance marks."""
    voters = {name: {code: set() for code in table} for name, table in tasks.items()}
    for model in MODELS:
        for task in ("routes", "stock", "news"):
            turns = doc["evidence"]["inputs"][model][task]
            if len(turns) != 3:
                raise ValueError("Expected three recorded rounds.")
            for turn in turns:
                reply = turn["reply"]
                if reply["done_reason"] != "stop":
                    raise ValueError("Expected a completed submission.")
                # The transport correction removed just this trailing marker.
                data = json.loads(reply["text"].removesuffix("<|eot|>"))
                if set(data) != {"codes"} or len(data["codes"]) != 4:
                    raise ValueError("Expected four code slots.")
                for raw in data["codes"]:
                    code = raw if task == "routes" else "".join(sorted(raw))
                    if code in voters[task]:
                        voters[task][code].add(model)
                        if task == "routes":
                            voters["pairs"][code].add(model)
    return voters


def all_payoffs(options, k):
    """For each equally sized shortlist a single survivor suffices."""
    return {ids: tuple(map(any, zip(*(options[i] for i in ids))))
            for ids in combinations(range(len(options)), k)}


class TestRotation(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        raw = (ROOT / "family-corrected.json").read_bytes()
        cls.archive_hash = hashlib.sha256(raw).hexdigest()
        cls.tasks = original_tasks()
        cls.voters = raw_voters(json.loads(raw), cls.tasks)

    def test_candidates_and_distinct_contributors(self):
        self.assertEqual(self.archive_hash,
                         "432d4e72503d0738801b7e41e999553858fdafed634d21f33fec11f1354f05ec")
        self.assertEqual({k: len(v) for k, v in self.tasks.items()},
                         {"routes": 7, "pairs": 7, "stock": 24, "news": 6})
        self.assertEqual(self.voters["routes"], self.voters["pairs"])
        for task, votes in [
            ("routes", {"SBET": 3, "SBFT": 4, "SBGT": 3, "SCET": 3, "SCGT": 4, "SDET": 2, "SDFT": 5}),
            ("stock", {"BCDEF": 1, "BDEEG": 1, "EEFGG": 1}),
            ("news", {"BC": 4, "BD": 2, "BE": 3, "CD": 8, "CE": 4, "DE": 4}),
        ]:
            self.assertEqual({key: len(names) for key, names in self.voters[task].items()
                              if names}, votes)
        self.assertTrue(all(sum(row) == 6 for row in self.tasks["pairs"].values()))
        self.assertTrue(all(sum(row[:4]) <= 1 for row in self.tasks["stock"].values()))

    def test_constructive_bounds_independent_of_solver(self):
        """Small explicit constructions and equally simple adversarial checks.

        For the two-closure problem, use two closures in BCD to force an
        answer through the remaining member. Only k of those three starting
        points can appear on a k-route list. A matching attains that bound.
        """
        routes = ("SBFT", "SCGT", "SDET")
        lunch = ("BCDEF", "EEFGG", "EFFGG", "CDEFF")
        news = ("BE", "CD")
        tests = [
            ("pairs", routes, [PAIRS.index(x) for x in combinations("BCD", 2)],
             (Fraction(1, 3), Fraction(2, 3))),
            ("routes", routes, [1, 2, 3], (Fraction(2, 3), 1)),
            ("news", news, [0, 1], (Fraction(1, 2), 1)),
            ("stock", lunch, [0, 1, 2, 3], (Fraction(1, 4), Fraction(1, 2))),
        ]
        for task, small_set, columns, expected in tests:
            options = self.tasks[task]
            for k in (1, 2):
                # Uniform over size-k subsets of the selected codes.
                witness = all_payoffs([options[code] for code in small_set], k)
                hits = min(map(sum, zip(*witness.values())))
                self.assertEqual(Fraction(hits, len(witness)), expected[k-1])
                # Uniform over these columns limits every possible shortlist.
                universe = all_payoffs(list(options.values()), k)
                bound = max(sum(row[j] for j in columns) for row in universe.values())
                self.assertEqual(Fraction(bound, len(columns)), expected[k-1])
        self.assertFalse(any(row[2] or row[3] for code, row in self.tasks["stock"].items()
                             if self.voters["stock"][code]))

    def reports(self):
        data = json.loads((ROOT / "rotation-results.json").read_bytes())
        required = set(product(self.tasks, ("full", "archive"), (1, 2)))
        reports = {}
        for r in data["reports"]:
            key = r["id"], r["scope"], r["k"]
            if key in required:
                self.assertIs(type(r["k"]), int)
                self.assertNotIn(key, reports)
                reports[key] = r
        self.assertEqual(set(reports), required)
        return reports

    def check_report(self, row):
        task, scope, k = row["id"], row["scope"], row["k"]
        contributors = self.voters[task]
        codes = sorted(c for c in self.tasks[task] if scope == "full" or contributors[c])
        options = [self.tasks[task][c] for c in codes]
        votes = [len(contributors[c]) for c in codes]
        self.assertEqual(row["codes"], codes)
        self.assertEqual(row["votes"], votes)
        self.assertTrue(all(type(v) is int for v in row["votes"]))
        self.assertEqual(row["passes"], ["".join(map(str, map(int, v))) for v in options])
        table = all_payoffs(options, k)
        m = len(options[0])
        pop = sorted(range(len(codes)), key=lambda i: (-votes[i], codes[i]))[:k]
        fixed = max(table, key=lambda ids: sum(table[ids]))
        for name, ids in [("popular", tuple(sorted(pop))), ("fixed", fixed)]:
            self.assertEqual(row[name]["ids"], list(ids))
            self.assertEqual(row[name]["covered"], sum(table[ids]))
        uniform = min(map(sum, zip(*table.values())))
        self.assertEqual(row["uniform"]["numerator"], uniform)
        self.assertEqual(row["uniform"]["denominator"], comb(len(codes), k))

        sol = row["solution"]
        n, d = sol["numerator"], sol["denominator"]
        self.assertTrue(type(d) is int and type(n) is int and d > 0 and 0 <= n <= d)
        q = sol["scenarios"]
        self.assertEqual(len(q), m)
        self.assertTrue(all(type(v) is int and v >= 0 for v in q))
        self.assertEqual(sum(q), d)
        p = {}
        for plan in sol["plans"]:
            ids, w = tuple(plan["ids"]), plan["weight"]
            self.assertTrue(all(type(v) is int for v in ids))
            self.assertIn(ids, table)
            self.assertNotIn(ids, p)
            self.assertTrue(type(w) is int and w > 0)
            p[ids] = w
        self.assertEqual(sum(p.values()), d)
        # Lower bound: on every individual change this mixture achieves n / d.
        # Upper bound: against q no pure choice, hence no mixture, beats n / d.
        # Check even the unused and duplicate-behavior shortlists.
        lower = [sum(w * table[ids][j] for ids, w in p.items()) for j in range(m)]
        upper = {ids: sum(a*b for a, b in zip(bits, q)) for ids, bits in table.items()}
        self.assertEqual(min(lower), n)
        self.assertEqual(max(upper.values()), n)
        self.assertTrue(all(upper[ids] == n for ids in p))
        self.assertTrue(all(not w or lower[j] == n for j, w in enumerate(q)))
        self.assertGreaterEqual(Fraction(n, d), Fraction(uniform, len(table)))
        self.assertGreaterEqual(Fraction(n, d), int(all(table[fixed])))
        # The rarity space consists of equally weighted tickets. Collapse
        # identical survival vectors first. Repeated tickets are then allowed.
        patterns = set(table.values())
        rarity = row["rarity"]
        self.assertEqual(rarity["length"], d)
        self.assertEqual(rarity["patterns"], len(patterns))
        self.assertEqual(rarity["all"], comb(len(patterns)+d-1, d))
        optimal = 0
        for ticket in combinations_with_replacement(patterns, d):
            minimum = min(map(sum, zip(*ticket)))
            self.assertLessEqual(minimum, n)
            optimal += int(minimum == n)
        self.assertGreater(optimal, 0)
        self.assertEqual(rarity["optimal"], optimal)
        return Fraction(n, d)

    def test_all_certificates_and_comparators(self):
        for (task, scope, k), row in self.reports().items():
            with self.subTest(task=task, scope=scope, k=k):
                value = self.check_report(row)
                if task == "stock":
                    self.assertEqual(value, Fraction(k, 4) if scope == "full" else 0)
                if task == "news":
                    self.assertEqual(value, Fraction(k, 2))
                if task == "routes":
                    self.assertEqual(value, Fraction(2, 3) if k == 1 else 1)
                if task == "pairs":
                    self.assertEqual(value, Fraction(k, 3))

    def test_cannot_credit_an_unsubmitted_or_unsupported_choice(self):
        reports = self.reports()
        for task, bad in [("stock", "EFFGG"), ("news", "GH"), ("news", "AF"), ("routes", "SCFT")]:
            altered = copy.deepcopy(reports[task, "archive", 1])
            altered["codes"][0] = bad
            with self.assertRaises(AssertionError):
                self.check_report(altered)

    def test_reject_invalid_certificates(self):
        row = self.reports()["routes", "full", 1]
        for mutate in (
                lambda s: s.update(numerator=0),
                lambda s: s.update(scenarios=[s["denominator"]] + [0]*6),
                lambda s: s.update(plans=[{"ids": [0], "weight": s["denominator"]}]),
                lambda s: s["plans"][0].update(weight=True),
                lambda s: s["plans"][0].update(ids=[-1])):
            altered = copy.deepcopy(row)
            mutate(altered["solution"])
            with self.assertRaises(AssertionError):
                self.check_report(altered)


if __name__ == "__main__":
    unittest.main()
