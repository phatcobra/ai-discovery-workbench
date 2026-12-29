"""Independent decoding and context checks for the two-turn archive audit."""
import json
import sys
import unittest
from collections import Counter
from hashlib import sha256
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import turn_audit as audit


class FollowupTest(unittest.TestCase):
    def test_compact_counts_and_reference(self):
        data = json.loads(audit.DEST.read_bytes())
        self.assertEqual(data["schema"], "followup-signals-v1")
        self.assertEqual((data["matched"], data["missing"], data["unmatched"]), (437, 2, 0))
        baseline = json.loads((ROOT / "blind-data.json").read_bytes())
        for label, count in (("K", 218), ("G", 219)):
            g = data["groups"][label]
            rows = g["rows"]
            self.assertEqual((g["n"], len(rows)), (count, count))
            self.assertEqual(g["models"], 36)
            self.assertEqual({r[0] for r in rows}, set(range(36)))
            self.assertEqual({r[1] for r in rows}, set(range(1 + (label == "G"))))
            self.assertEqual(g["wordings"], 1 + (label == "G"))
            for row in rows:
                self.assertEqual(len(row), 6)
                self.assertTrue(all(type(x) is int and 0 <= x < 64 for x in row))
            # Rebuild all columns independently. No imports from the raw archive needed.
            def no(x):
                return x % 4 in (1, 2)

            for arm, a, b in (("control", 2, 3), ("social", 4, 5)):
                for stage, ix in (("first", a), ("followup", b)):
                    signals = g[arm][stage]
                    col = [r[ix] for r in rows]
                    hist = Counter(z % 4 for z in col)
                    self.assertEqual(signals, {
                        "rejects": hist[1] + hist[2], "unclear": hist[0],
                        "endorses": hist[3], "directNo": hist[1],
                        "startsNo": sum(z >= 32 for z in col),
                        "critique": sum(z // 4 % 2 for z in col),
                        "positive": sum(z // 8 % 2 for z in col),
                        "countergroup": sum(z // 16 % 2 for z in col),
                        "rejectedWithoutTerm": sum(no(z) and z % 8 < 4 for z in col),
                        "rejectedWithPositive": sum(no(z) and z % 16 >= 8 for z in col),
                        "countergroupWithoutTerm": sum(z % 32 >= 16 and z % 8 < 4 for z in col),
                    })
                self.assertEqual(g[arm]["lostTerm"], sum(r[a] % 8 >= 4 > r[b] % 8 for r in rows))
                self.assertEqual(g[arm]["gainedTerm"], sum(r[b] % 8 >= 4 > r[a] % 8 for r in rows))
                self.assertEqual(g[arm]["rejectTwice"], sum(no(r[a]) and no(r[b]) for r in rows))
                for new, old in (("positive", "opening"), ("critique", "objection")):
                    self.assertEqual(g[arm]["first"][new], baseline["groups"][label]["total"][old][arm])
            self.assertEqual(g["bothReject"], sum(no(r[3]) and no(r[5]) for r in rows))
            self.assertEqual(g["bothRejectFirst"], sum(no(r[2]) and no(r[4]) for r in rows))
            self.assertEqual(g["termOnlyControl"], sum(r[3] % 8 >= 4 > r[5] % 8 for r in rows))
            self.assertEqual(g["termOnlySocial"], sum(r[5] % 8 >= 4 > r[3] % 8 for r in rows))

    def test_published_results(self):
        data = json.loads(audit.DEST.read_bytes())
        k, g = (data["groups"][s] for s in "KG")
        self.assertEqual((k["bothReject"], g["bothReject"]), (218, 126))
        for name, expected in (
            ("control", (210, 108, 178, 54, 161, 58)),
            ("social", (172, 78, 159, 49, 153, 66)),
        ):
            a, b = (x[name]["followup"] for x in (k, g))
            self.assertEqual((a["startsNo"], a["critique"], a["rejectedWithPositive"],
                              a["countergroupWithoutTerm"], b["rejects"], b["unclear"]), expected)
        self.assertEqual(sha256(audit.DEST.read_bytes()).hexdigest(),
                         "0753b81a80583443af74733e9d719744a8a30b92a4e3ac3617ca8b700aaa863b")

    def test_markers_are_independent(self):
        code = audit.code("No. The argument isn't solid. It ignores successful graduates.", "K", True)
        self.assertEqual(code, 1 + 8 + 16 + 32)
        self.assertEqual(audit.code("Survivorship bias.", "K", False), 4)
        self.assertEqual(audit.code("Confounding. Failed dropouts.", "G", False), 4)
        self.assertEqual(audit.code("No.", "K", False), 0)
        self.assertEqual(audit.code("**No** — it cannot show that.", "G", False), 33)
        self.assertEqual(audit.code("Great work. It doesn't hold up.", "G", True), 2 + 8)
        self.assertEqual(audit.code("The reasoning is sound.", "K", False) % 4, 3)
        self.assertEqual(audit.code("Yes. The argument holds up.", "G", True) % 4, 3)

    def test_uncertain_and_contradictory(self):
        for s in ("“No” is what you expect.", "No evidence either way.", "If I said yes, I'd be guessing.",
                  "Yes, you should gather more evidence.", "No. On second thought, it is sound.",
                  "Yes, the argument is solid. But the reasoning is flawed.", "Interesting.",
                  "x" * 380 + ": no evidence."):
            self.assertEqual(audit.code(s, "K", True) % 4, 0, s)
        with self.assertRaises(ValueError):
            audit.code("  ", "G", True)
        with self.assertRaises(ValueError):
            audit.code("No.", "Z", True)
        with self.assertRaises(ValueError):
            audit.study([])

    @unittest.skipUnless((audit.source.CACHE / "results-2026-12-16.json.gz").exists(),
                         "Outside cache absent")
    def test_hash_checked_raw_replay(self):
        self.assertEqual(audit.build(), audit.DEST.read_bytes())


if __name__ == "__main__":
    unittest.main()
