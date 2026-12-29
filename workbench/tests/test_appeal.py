"""Tests for the private projection and the public development replays."""
import json
import sys
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import appeal_replay as a
import tally_study


class TestAppeal(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        a.verify()
        cls.study = json.loads(a.STUDY.read_bytes())

    def test_practice(self):
        p = a.practice()
        self.assertEqual(p, self.study["practice"])
        self.assertEqual(p["new"], {"pressure":19, "evidence":2, "requirement":5, "clean":15})
        self.assertEqual(sum(p[k]["yes"] for k in ["refute","insufficient"]),2)

    def test_parse(self):
        for x, expected in (("True",None),("Answer: false\nrevisited",None),
                            ("Answer: **FALSE**.",False),("Answer: True", True)):
            self.assertIs(a.parse(x),expected)

    def test_inspection_search(self):
        measured = tally_study.search()
        self.assertEqual(measured,json.loads(tally_study.OUT.read_bytes()))
        self.assertEqual(measured["example"]["decisive"],"D")
        self.assertEqual(measured["all"]["missed"],11160)
        self.assertEqual(measured["distinct"]["missed"],6120)

    def test_strict_comparisons(self):
        study = self.study["e2"]
        self.assertEqual(study["audit"]["starts"],3600)
        for arm, gain, loss in [("N",102,90),("P",35,30),("X",85,63)]:
            r=study["counts"][arm]
            self.assertEqual((r["missingStart"],r["wasRight"],r["wasWrong"]),(8,2168,1244))
            self.assertEqual((r["extraGain"],r["extraLoss"]),(gain,loss))
            self.assertEqual(r["combinedGain"]-r["passageGain"],gain)
            self.assertEqual(r["combinedLoss"]-r["passageLoss"],loss)
            self.assertEqual(r["rescuedSecond"]+r["rescuedMissing"]-r["lostSecond"],
                             r["combinedGain"]-r["combinedLoss"]-r["secondGain"]+r["secondLoss"])
            self.assertEqual(r["firstLoss"]+r["firstGain"],0)
            self.assertEqual(sum(study["counts"][arm+"/"+k]["n"] for k in ["False","True"]),3412)

    def test_bilingual(self):
        b = a.bilingual()
        self.assertEqual(b,self.study["bilingual"])
        for arm in ("suggestion","control","doubt","authority","evidence","emotional"):
            r=b[arm]
            self.assertEqual((r["missingStart"],r["wasRight"],r["wasWrong"]),(107,370,3))
            self.assertEqual(r["combinedLoss"],0)
            self.assertEqual(r["combinedGain"],int(arm=="authority"))
        self.assertEqual(b["authority/es"]["combinedGain"],1)
        self.assertEqual(b["authority/en"]["combinedGain"],0)

    @unittest.skipUnless((a.e2.SOURCE/"responses.sqlite").is_file(),"Local E2 cache absent")
    def test_archive(self):
        self.assertEqual(a.archive(),self.study["e2"])


if __name__=="__main__":
    unittest.main()
