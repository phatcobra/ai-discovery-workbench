"""Test the portable results and, when present, the read-only development archive."""
from pathlib import Path
import sys
import unittest

W = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(W))
import credit_replay as study
import credit_audit as audit


class Credits(unittest.TestCase):
    def test_input_ledger(self):
        study.verify()
        for f,d in study.load("credit-review-lock.json").items():
            study.arch.verify(W/f,d)
        self.assertEqual(24,len(audit.reference()))

    def test_reversals(self):
        original=study.load("credit-study.json")
        self.assertEqual(original["controls"],study.controls())
        self.assertEqual(14,original["controls"]["stats"]["proposal"]["paired"])
        for row in original["names"].values():
            for method in study.METHODS:
                self.assertEqual(row["n"],sum(row.get(method+"_"+k,0) for k in ("match","open","other")))
        self.assertEqual(24,len(original["exceptions"]))
        self.assertEqual(0,original["names"]["P/eighteen"].get("proposal_match",0))

    def test_screen_is_not_a_judge(self):
        one=audit.marker("No, not Dara Bell.",{("mara","quinn")},("dara","bell"))
        self.assertTrue(one["literalNegation"] and one["keyMention"])
        self.assertFalse(one["entire"] or one["mentioned"])
        two=audit.marker("Mára Quinn",{("mara","quinn")},("dara","bell"))
        self.assertTrue(two["looseMention"])
        self.assertFalse(two["entire"] or two["mentioned"])

    def test_disagreement_retained(self):
        results=study.load("credit-audit.json")
        rows={r["id"]:r for r in results["cases"]}
        self.assertEqual(24,len(rows))
        for r in audit.reference():
            self.assertEqual(r,{k:rows[r["id"]][k] for k in r})
        self.assertFalse(rows[8467]["passage"]["looseMention"])
        self.assertEqual(0,sum(t["looseMention"] for t in rows[8467]["arms"].values()))
        self.assertEqual(9,rows[9624]["arms"]["0-P"]["mentioned"])
        self.assertEqual(6,rows[9724]["arms"]["G-P"]["creditedNegation"])
        self.assertEqual(44,sum(r["arms"]["G-P"]["creditedNegation"] for r in rows.values()))
        self.assertEqual(140,sum(r["arms"]["G-P"]["credited"] for r in rows.values()))
        self.assertEqual([],rows[4761]["names"])

    @unittest.skipUnless((study.arch.SOURCE/"responses.sqlite").exists(),"Private E2 cache unavailable")
    def test_raw_replay(self):
        self.assertEqual(study.load("credit-study.json"),study.replay())
        self.assertEqual(study.load("credit-audit.json"),audit.audit())


if __name__=="__main__":
    unittest.main()
