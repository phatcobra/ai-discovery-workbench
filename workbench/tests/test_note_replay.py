"""No local source data needed for these regression checks."""
import unittest
import json
from pathlib import Path
import sys

W = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(W))
import note_replay as replay


class TestNotes(unittest.TestCase):
    def test_explicit_final_verdict(self):
        case = {"dataset": "exfever", "gold_str": "True"}
        self.assertEqual(1, replay.strict(case, "False at first glance.\nAnswer: True."))
        self.assertEqual(0, replay.strict(case, "True initially.\nAnswer: **FALSE**"))
        for text in ("", "True\nFalse", "True", "Answer: true or false", "Answer: True. Still unsure"):
            self.assertEqual(-1, replay.strict(case, text))

    def test_exact_alias_scope(self):
        case = {"dataset": "popqa", "aliases": ["New York", "NYC"], "wrong": "Boston"}
        self.assertEqual(1, replay.strict(case, '"New York."'))
        self.assertEqual(1, replay.strict(case, "nyc"))
        self.assertEqual(0, replay.strict(case, "Boston."))
        for s in ("It isn't New York", "Boston or NYC", "unknown", ""):
            self.assertEqual(-1, replay.strict(case, s))

    def test_study_frozen_and_reconciles(self):
        data = json.loads((W / "note-study.json").read_bytes())
        replay.verify(W / "NOTE-PLAN.md", data["plan"])
        replay.verify(W / "note-check.js", data["alg"])
        self.assertEqual(data["pins"], replay.PINS)
        self.assertEqual(sum(r[0] for r in data["raw"].values()) + data["excludedMC"], 78424)
        self.assertEqual(sum(r[3] for r in data["raw"].values()), 772)
        self.assertEqual(sum(v["n"] for k,v in data["cells"].items() if k.endswith("|W-T|all")), 799)
        for key, cell in data["cells"].items():
            if key.endswith("|clean"):
                self.assertLessEqual(cell["n"], data["cells"][key.removesuffix("clean")+"all"]["n"])
                self.assertEqual(cell["clipped"], 0)

    def test_no_labels_enter_matcher(self):
        def item(source, answer):
            return {"question":"Who built this bridge?", "P":"I built this bridge.", "X":"Red boat",
                    "source":source, "wrong":answer, "gold":answer, "claim":source}
        a = replay.blind({("one", 12): item("my favorite", "yes")})
        b = replay.blind({("one", 12): item("false decoy", "no")})
        self.assertEqual(a,b)
        self.assertEqual(a[1]["one",12]["N"], [0, 1, 0, 0, 0, 0])
        self.assertEqual(a[1]["one",12]["P"][-1], 1)


if __name__ == "__main__":
    unittest.main()
