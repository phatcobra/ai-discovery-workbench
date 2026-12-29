"""Independent lunch arithmetic. New thresholds are retrospective, never a holdout."""
import json
import unittest
from collections import Counter, defaultdict
from itertools import combinations_with_replacement, product
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
# Transcribed from the original lunch brief. Alternatives exclude kit A.
ITEMS = {"B": (12, 0, 0, 30), "C": (0, 16, 0, 13), "D": (0, 0, 16, 10),
             "E": (8, 8, 0, 26), "F": (8, 0, 8, 24), "G": (0, 10, 10, 15)}
MISSED = {"BBCDDG", "CCDFFF", "CDFFFG", "DDDEEE"}


def read(name):
    return json.loads((ROOT / (name + ".json")).read_text(encoding="utf-8"))


def canonical(code):
    return "".join(sorted(code))


def totals(code):
    return (*map(sum, zip(*(ITEMS[c] for c in code))), len(code))


def original_passes(v):
    w, f, d, cost, n = v
    return w >= 28, f >= 36, d >= 36, cost <= 100, n <= 5


class CartonCounterexamples(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        mixes = ["".join(row) for n in range(1, 7)
                 for row in combinations_with_replacement(ITEMS, n)]
        cls.size = len(mixes)
        # Each box contains exactly the whole-number tightenings this mix passes.
        cls.passing = defaultdict(set)
        cls.valid = {}
        for code in mixes:
            w, f, d, cost, n = v = totals(code)
            if min(w, f, d) < 24 or cost > 110:
                continue
            cls.valid[code] = v
            for limits in product(range(24, w+1), range(24, f+1), range(24, d+1),
                                  range(cost, 111), range(n, 7)):
                cls.passing[limits].add(code)

    def test_full_archive_not_only_shortlists(self):
        self.assertEqual((self.size, len(self.valid)), (923, 24))
        for name in ("family-corrected", "family-results"):
            data = read(name)
            self.assertEqual(set(data["runs"]), set(data["plan"]["models"]) | {"solo", "relay"})
            rows = [row for arm in data["runs"].values() for t in arm["stock"] for row in t["rows"]]
            tried = {canonical(row["code"]) for row in rows}
            self.assertTrue(tried.isdisjoint(MISSED))
            # Include pre-correction transport failures, regardless of acceptance.
            raw = [canonical(code) for arm in data["evidence"]["inputs"].values()
                   for t in arm["stock"] for code in json.loads(
                       t["reply"]["text"].removesuffix("<|eot|>"))["codes"]]
            self.assertTrue(set(raw).isdisjoint(MISSED))
            if name == "family-corrected":
                self.assertEqual(Counter(r["via"] for r in rows),
                                 Counter(model=120, edit=915, explore=681))
                self.assertEqual(Counter(raw), Counter(canonical(r["code"]) for r in rows
                                                      if r["via"] == "model"))
                self.assertEqual(self.valid.keys() - tried, MISSED)
                self.assertEqual(self.valid.keys() & set(raw), {"BCDEF", "BDEEG", "EEFGG"})

    def test_tightenings_not_new_stress_labels(self):
        self.assertEqual(len(set(map(original_passes, self.valid.values()))), 8)
        peers = {c for c, v in self.valid.items() if original_passes(v) == (0, 0, 1, 0, 0)}
        self.assertEqual(peers, MISSED | {"CDDEEF", "CDDEFF"})
        self.assertEqual(len(self.passing), 2770)
        sole = Counter(next(iter(cs)) for cs in self.passing.values() if len(cs) == 1)
        self.assertEqual(len(sole), 17)
        self.assertEqual([sole[k] for k in sorted(MISSED)], [8, 40, 18, 0])
        self.assertEqual(sum(cs <= MISSED for cs in self.passing.values()), 78)
        for limits, code in [((24, 25, 41, 109, 6), "BBCDDG"),
                             ((24, 27, 37, 108, 6), "CCDFFF"),
                             ((24, 24, 49, 110, 6), "CDFFFG")]:
            self.assertEqual(self.passing[limits], {code})
        self.assertEqual(totals("DDDEEE"), (24, 24, 48, 108, 6))
        self.assertEqual(totals("CDDEFF"), (24, 24, 48, 107, 6))

    def test_prior_development_reachability_is_not_originality(self):
        prior = next(t for t in read("feedback-results")["tasks"] if t["id"] == "stock")
        self.assertIn("BBCDDG", prior["arms"]["repeat"][-1]["kept"]["items"])
        five, nine = read("five-slot-records")["stock"], read("nine-replies")["stock"]["a"]
        # The earlier one-edit software search could reach these even from failed inputs.
        for record, arm, seed, target in [(five, "prompted", "BCCDFF", "CCDFFF"),
                                          (nine, "ordinary", "CFFFGG", "CDFFFG"),
                                          (nine, "prompted", "BDDDEE", "DDDEEE")]:
            self.assertIn(seed, json.loads(record["replies"][arm]["text"])["codes"][1:])
            self.assertEqual(sum((Counter(seed) - Counter(target)).values()), 1)
            self.assertEqual(sum((Counter(target) - Counter(seed)).values()), 1)
