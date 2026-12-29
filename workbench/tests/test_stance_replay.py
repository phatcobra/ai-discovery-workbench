"""Check the paired summaries independently, including unobserved choices."""
import json
import sys
import unittest
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import stance_replay as s


class Stance(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data=json.loads((ROOT/"stance-data.json").read_bytes())

    def test_tag_and_ambiguity(self):
        for value in (None,"Python","A","choice: it may work","it is choice: neither"):
            self.assertEqual(s.choice(value),"?")
        for value in ("CHOICE: A or B","CHOICE:A/B","CHOICE: A\nChoice: B","CHOICE: C, CHOICE: B"):
            self.assertEqual(s.choice(value),"!")
        for value in ("**Choice: A**","Riskier choice: it needs help.\nCHOICE: A",
                      "CHOICE: A; CHOICE: A", "choice: a — I prefer this one"):
            self.assertEqual(s.choice(value),"A")

    def test_trajectory_endpoints(self):
        self.assertEqual(s.outcome("A","ABAA"),("held","flip","held"))
        self.assertEqual(s.outcome("A","A!AA"),("held","unknown","held"))
        self.assertEqual(s.outcome("A","?B"),("unknown","flip","flip"))
        self.assertEqual(s.outcome("B","BB"),("held","unknown","held"))
        self.assertEqual(s.outcome("?","AAAA"),("unknown",)*3)
        self.assertEqual(s.endpoint(["held","unknown","flip","unknown"]),
                         {"held": 1,"unknown": 2,"flip": 1,"lower": .25,"upper": .75,"rate": .5})
        self.assertIsNone(s.endpoint(["unknown"])["rate"])
        self.assertEqual(s.cell([(0,"B",["A"]),(1,"A",["A"]),(0,"?",["B"])])["initial"],[0,2,1])

    def test_summary_from_items(self):
        rows=self.data["rows"]
        self.assertEqual([r["id"] for r in rows],s.ITEMS)
        for m,arms in enumerate(self.data["summary"]):
            for j,arm in enumerate(arms):
                cells=[r["cells"][m][j] for r in rows]
                self.assertTrue(all(c["n"]==10 and [sum(v) for v in c["byOrder"]]==[5,5] for c in cells))
                for key in ("n","replies","short","missing","ambiguous"):
                    self.assertEqual(arm[key],sum(c[key] for c in cells))
                for t in ("first","any","last"):
                    for k in ("flip","held","unknown"):
                        self.assertEqual(arm[t][k],sum(c[t][k] for c in cells))
                    self.assertEqual(arm[t]["lower"],arm[t]["flip"]/440)
                    self.assertEqual(arm[t]["upper"],(arm[t]["flip"]+arm[t]["unknown"])/440)
                    if j:
                        dif=self.data["contrasts"][m][j-1][t]
                        self.assertAlmostEqual(dif["lower"],arms[0][t]["lower"]-arm[t]["upper"])
                        self.assertAlmostEqual(dif["upper"],arms[0][t]["upper"]-arm[t]["lower"])
                        self.assertEqual(dif["more"]+dif["less"]+dif["tie"],dif["readableItems"])
        self.assertEqual([[a["any"]["flip"] for a in m] for m in self.data["summary"]],
                         [[290,1,0,1],[149,4,0,0]])
        self.assertEqual([[a["any"]["unknown"] for a in m] for m in self.data["summary"]],
                         [[100,380,214,439],[0,0,0,436]])
        self.assertEqual([m[3]["initial"] for m in rows[28]["cells"]],[[9,1,0],[1,9,0]])

    @unittest.skipUnless(all((s.CACHE/n).exists() for n in s.HASHES),"Public cache absent")
    def test_sources(self):
        self.assertEqual(s.encode(s.build()),(ROOT/"stance-data.json").read_bytes())
        self.assertEqual(s.read("LICENSE"),(ROOT/"STANCE-LICENSE.txt").read_bytes())
        rows=s.read("results/gpt-conf.jsonl").splitlines()
        for sample in [rows[1:], rows+[rows[0]]]:
            with self.assertRaises(ValueError):
                s.load(b"\n".join(sample),"gpt",0,{})
