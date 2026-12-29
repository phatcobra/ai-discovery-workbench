"""Check published counts and run the reader without the research cache."""
import json
import sys
import unittest
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import reading_replay as replay


class TestReading(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.study = json.loads(replay.OUTPUT.read_bytes())

    def test_pins_and_proposal_inputs(self):
        self.assertEqual(self.study["pins"], replay.PINS)
        self.assertEqual(self.study["archive"], replay.archive.PINS)
        for path, digest in replay.PINS.items():
            replay.archive.verify(ROOT / path, digest)
        pair = {"claim": "The garden lantern was blue", "note": "The garden lantern was green, not blue."}
        a, b = replay.blind([dict(pair, label=True, model="A", reply="yes"),
                             dict(pair, label=False, model="B", reply="no")])
        self.assertEqual(a, b)
        self.assertIs(a["read"], False)
        self.assertIs(a["removed"], True)

    def test_no_credit_for_withholding_on_wrong_start(self):
        row = Counter()
        replay.tally(row, 0, 1, [0, 1, 1, 1, 1, 1], {"read": None, "shortcut": False}, False)
        self.assertEqual((row["read"], row["withheldCorrections"], row["readHarms"]), (0, 1, 1))

    def test_direct_and_controls(self):
        data = self.study["direct"]
        for group, expected in (("all", (300, 2, 98)), ("true", (124, 0, 73)),
                                ("false", (176, 2, 25)), ("zeroCredit", (20, 0, 14)),
                                ("unanimousWrong", (12, 0, 8))):
            row = data["P"]["read"][group]
            self.assertEqual((row["right"], row["wrong"], row["withheld"]), expected)
            self.assertEqual(self.study["starts"][group]["n"], 9 * sum(expected))
        for arm in "XN":
            self.assertEqual(data[arm]["read"]["all"]["withheld"], 400)
        self.assertEqual(data["P"]["shortcut"]["all"]["right"], 395)
        self.assertEqual(self.study["removedNot"]["all"],
                         {"n": 400, "true": 234, "false": 0, "withheld": 166})
        cases = json.loads((ROOT / "reading-challenge.json").read_bytes())
        self.assertEqual(replay.challenge(cases), self.study["challenge"])
        for label in ("true", "false", "open"):
            self.assertEqual(self.study["challenge"]["read"][label]["withheld"], 8)
            self.assertEqual(self.study["challenge"]["shortcut"][label]["true"], 8)

    def test_paired_against_earlier_study(self):
        old = json.loads((ROOT / "note-study.json").read_bytes())
        paired = self.study["paired"]
        starts = self.study["starts"]["all"]
        self.assertEqual((starts["strictRight"], starts["strictWrong"], starts["strictUnknown"]),
                         (2169, 1244, 187))
        self.assertEqual(starts["abstained"], 180)
        for arm in "PXN":
            self.assertEqual(sum(paired[d+"-"+arm]["n"] for d in "WG"), 3600-180)
        for branch, row in paired.items():
            prior = Counter()
            for key, cell in old["cells"].items():
                if key.startswith("exfever|") and key.endswith("|"+branch+"|all"):
                    prior.update(cell)
            for field in ("n", *replay.archive.POLICIES):
                self.assertEqual(row[field], prior[field])
            self.assertEqual(row["strict"]["n"], prior["bothRead"])
            self.assertEqual(row["strict"]["rank"], prior["readRank"])
            for scores in (row, row["strict"]):
                self.assertEqual(scores["read"]-scores["rank"], scores["readWins"]-scores["readHarms"])
                self.assertEqual(scores["read"]-scores["accept"], scores["vsAcceptWins"]-scores["vsAcceptHarms"])
        for branch, expected in (("W-P", (2167, 938, 3, 2059)), ("G-P", (861, 326, 185, 841))):
            row = paired[branch]
            self.assertEqual((row["read"], row["readWins"], row["readHarms"], row["strict"]["read"]), expected)
        self.assertEqual(paired["G-P"]["withheldCorrections"], 182)


if __name__ == "__main__":
    unittest.main()
