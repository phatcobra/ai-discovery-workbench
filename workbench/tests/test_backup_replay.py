"""Offline checks of the backup study, using exhaustive Python outcome enumeration."""
from itertools import combinations
import json
from pathlib import Path
import unittest

if __package__:
    from .test_flow_replay import directions, passes
else:
    from test_flow_replay import directions, passes


ROOT = Path(__file__).resolve().parents[1]


def canonical(case):
    return tuple(case["start"]), tuple(case["min"]), case["limit"]


def above_one_fifth(x, y):
    """Compare absolute correlation to 0.20 without rounding the boundary."""
    n, a, b = len(x), sum(x), sum(y)
    denominator = a * (n - a) * b * (n - b)
    if denominator == 0:
        # Agreement fallback for a constant input, centered and rescaled.
        unequal = sum(l != r for l, r in zip(x, y, strict=True))
        return 5 * abs(n - 2 * unequal) > n
    both = sum(l * r for l, r in zip(x, y, strict=True))
    return 25 * (n * both - a * b) ** 2 > denominator


def impossible(d, word):
    steps = [d["moves"][i] for i in word]
    return (sum(m["cost"] for m in steps) > 60 or
            any(value > capacity
                for move in steps
                for vector in [move["take"], *move["give"]]
                for value, capacity in zip(vector, d["cap"], strict=True)))


class BackupReplay(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.experiments = json.loads((ROOT / "backup-study.json").read_bytes())["experiments"]

    def test_contract_count_partitions_and_dimensions(self):
        contracts = set()
        self.assertEqual(len(self.experiments), 8)
        for index, e in enumerate(self.experiments):
            with self.subTest(contract=index):
                d = e["d"]
                contracts.add(json.dumps(d, sort_keys=True))
                self.assertEqual(set(d), {"cap", "base", "moves"})
                self.assertTrue(d["cap"])
                self.assertTrue(d["moves"])
                for move in d["moves"]:
                    self.assertEqual(set(move), {"cost", "take", "give"})
                    self.assertIn(move["cost"], range(1, 61))
                    self.assertIn(len(move["give"]), (1, 2))
                    for vec in [move["take"], *move["give"]]:
                        self.assertEqual(len(vec), len(d["cap"]))
                        self.assertTrue(all(type(v) is int and v >= 0 for v in vec))
                self.assertTrue(e["probes"])
                self.assertEqual(len(e["validation"]), 12)
                self.assertEqual(len(e["cases"]), 48)
                self.assertEqual(len(e["outcomes"]), 48)
                for case in [d["base"], *e["probes"], *e["validation"], *e["cases"]]:
                    self.assertEqual(set(case), {"start", "min", "limit"})
                    self.assertIn(case["limit"], range(61))
                    for vector in (case["start"], case["min"]):
                        self.assertEqual(len(vector), len(d["cap"]))
                        self.assertTrue(all(type(x) is int and 0 <= x <= c
                                            for x, c in zip(vector, d["cap"], strict=True)))
                development = {canonical(d["base"]), *map(canonical, e["probes"])}
                validation = set(map(canonical, e["validation"]))
                comparison = set(map(canonical, e["cases"]))
                self.assertEqual(len(validation), 12)
                self.assertEqual(len(comparison), 48)
                self.assertFalse(development & validation)
                self.assertFalse(development & comparison)
                self.assertFalse(validation & comparison)
        self.assertEqual(len(contracts), 8)

    def test_every_gate_signature_and_verified_bit(self):
        for index, e in enumerate(self.experiments):
            d = e["d"]
            self.assertTrue(e["rows"])
            self.assertEqual(len({r["id"] for r in e["rows"]}), len(e["rows"]))
            for row in e["rows"]:
                word = row["word"]
                with self.subTest(contract=index, trial=row["id"]):
                    self.assertIsInstance(row["id"], str)
                    self.assertIsInstance(word, list)
                    self.assertTrue(all(type(i) is int and 0 <= i < len(d["moves"]) for i in word))
                    self.assertEqual(row["signature"], directions(d["moves"], word))
                    self.assertIsInstance(row["cheap"], str)
                    if row["cheap"]:
                        self.assertTrue(impossible(d, word), "An unverified procedure could be legal")
                        self.assertIsNone(row["vector"])
                        self.assertIsNone(row["validation"])
                        continue
                    for field, cases in [("vector", e["probes"]), ("validation", e["validation"])]:
                        expected = [int(passes(d["moves"], word, d["cap"], case)) for case in cases]
                        self.assertEqual(row[field], expected)
                        self.assertTrue(all(type(bit) is int for bit in row[field]))

    def test_strict_backups_are_mutually_distinct(self):
        for index, e in enumerate(self.experiments):
            with self.subTest(contract=index):
                rows = {r["id"]: r for r in e["rows"] if not r["cheap"]}
                if e["anchor"] is None:
                    self.assertEqual(e["strict"], [])
                    self.assertIsNone(e["loose"])
                    continue
                portfolio = [e["anchor"], *e["strict"]]
                self.assertEqual(len(portfolio), len(set(portfolio)))
                self.assertTrue(set(portfolio) <= rows.keys())
                if e["loose"] is not None:
                    self.assertIn(e["loose"], rows)
                    self.assertNotEqual(e["loose"], e["anchor"])
                for left, right in combinations(portfolio, 2):
                    a, b = rows[left], rows[right]
                    self.assertTrue(set(a["signature"]).isdisjoint(b["signature"]))
                    self.assertNotEqual(a["vector"], b["vector"])
                    self.assertFalse(above_one_fifth(a["vector"], b["vector"]))

    def test_all_comparison_choices_and_abstentions(self):
        for index, e in enumerate(self.experiments):
            d, anchor = e["d"], e["anchor"]
            base = [] if anchor is None else [anchor]
            strict = e["strict"] if base else []
            loose = [e["loose"]] if base and e["loose"] is not None else []
            rows = {r["id"]: r["word"] for r in e["rows"]}
            pools = {
                "fixed": set(base),
                "guarded": set(base + strict),
                "first": set(base + strict[:1]),
                "loose": set(base + loose),
                "short": {k for k, w in rows.items() if len(w) <= 2},
                "all": set(rows),
            }
            for j, (case, recorded) in enumerate(zip(e["cases"], e["outcomes"], strict=True)):
                # Include even cheap rejections. No score, verdict, or vector is
                # trusted as an oracle for any comparison outcome.
                working = {k for k, w in rows.items() if passes(d["moves"], w, d["cap"], case)}
                for method, pool in pools.items():
                    with self.subTest(contract=index, case=j, method=method):
                        actual = recorded[method]
                        possible = working & pool
                        if not possible:
                            self.assertIsNone(actual)
                        else:
                            self.assertIn(actual, possible)
                            if method in ("guarded", "first", "loose") and anchor in working:
                                self.assertEqual(actual, anchor)


if __name__ == "__main__":
    unittest.main()
