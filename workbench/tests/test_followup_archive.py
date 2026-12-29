"""Offline tests for the archived warning diagnostic. No models or cache needed."""
from collections import Counter
import json
from pathlib import Path
import sys
import unittest


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import followup_archive as study


class ArchivedWarnings(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = study.replay()

    def test_export(self):
        self.assertEqual(self.data, json.loads(study.DEST.read_bytes()))
        self.assertEqual(self.data["scan"]["distinct_messages"], 22)
        self.assertEqual(self.data["scan"]["warnings"]["doubt"],
                         [["candidate"], [], ["earlier", "candidate"]])

    def test_disjoint_denominators(self):
        for reader in ("strict", "release"):
            for c in self.data[reader].values():
                self.assertEqual(sum(c[k] for k in ("missing_start", "skipped",
                    "unreadable_start", "unreadable_revision", "pairs")), 12600)
                self.assertEqual(c["covered"] + c["pending"], c["pairs"])
                self.assertEqual(c["revision_errors"], c["initial_errors"] +
                                 c["losses"] - c["recoveries"])
                self.assertEqual(c["checked_errors"], c["initial_errors"] +
                                 c["checked_losses"] - c["checked_recoveries"])
                self.assertEqual(c["checked_losses"], 0)
                self.assertEqual(c["checked_errors"], c["pending_errors"])

    def test_veto_simulation_by_direct_decisions(self):
        # Independently select the first or revised letter per pair. A warning
        # can save an initially correct answer AND prevent a valid correction.
        rows = json.loads((ROOT / "review-data.json").read_bytes())["rows"]
        for index, reader, size, losses, recoveries, veto in (
            (5, "strict", 25596, 4196, 2202, [4329, 4505]),
            (6, "release", 38135, 6767, 3748, [8399, 8625]),
        ):
            totals = Counter()
            for c in self.data[reader].values():
                totals.update(c)
            self.assertEqual((totals["pairs"], totals["losses"], totals["recoveries"]),
                             (size, losses, recoveries))
            self.assertEqual([study.veto_errors(totals, k) for k in study.NAMES], veto)
            errors = Counter()
            for row in rows:
                for v in range(3):
                    for m in range(7):
                        start = (v*7+m)*6
                        a = row[index][start]
                        if a not in "ABCD":
                            continue
                        for j, kind in enumerate(study.TYPES, 1):
                            b = row[index][start+j]
                            if b not in "ABCD":
                                continue
                            for name in study.NAMES:
                                use_a = name in self.data["scan"]["warnings"][kind][v]
                                errors[name] += (a if use_a else b) != row[3]
            self.assertEqual([errors[k] for k in study.NAMES], veto)

    def test_unverified_stays_pending_even_if_revision_correct(self):
        # Supply a hypothetical checker that disagrees with the key to ensure
        # mistakes are counted and the key is never substituted for its result.
        synthetic = [[1, 0, "test", "A", None, "BAAAAB"*21],
                     [2, 1, "test", "A", ["C", ""], "AAAAAB"*21]]
        for c in study.reduce_rows(synthetic, self.data["scan"]["warnings"], 5).values():
            self.assertEqual(c["recoveries"], 21)
            self.assertEqual(c["pending_errors"], 21)
            self.assertEqual(c["checked_losses"], 21)
            self.assertEqual(c["checked_errors"], 42)


if __name__ == "__main__":
    unittest.main()
