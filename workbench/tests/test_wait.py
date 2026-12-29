"""Recompute the results without treating the score as proof of optimality."""
import unittest
import json
import sys
import subprocess
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import wait_certificate
import overrun_oracle


def dashboard():
    js = """
    const S=require('./recovery-search'),six=require('./six-jobs.json');
    const pilot=require('./wait-examples.json')[0];
    console.log(JSON.stringify([S.solve(six,55),S.solve(pilot.jobs,pilot.h)]))
    """
    return json.loads(subprocess.check_output(["node","-e",js],cwd=ROOT,timeout=30))


class TestOverruns(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.ft,cls.pilot=dashboard()

    def test_twenty_steps(self):
        a,b=wait_certificate.solve()
        self.assertEqual([a.score,b.score],[92,97])
        r=self.pilot
        self.assertEqual(len(r["cases"]),40)
        for solution,mode,times,choice in [(a,"early","starts","early"),(b,"best","timing","flex")]:
            row=r["cases"][r[choice]]
            self.assertEqual(list(solution.tolerances),row[mode])
            self.assertEqual(list(solution.starts),row[times])
        self.assertEqual(sum(c["score"]==97 for c in r["cases"]),1)

    def test_order_oracle(self):
        expected=overrun_oracle.replay()
        self.assertEqual(len(expected),53)
        self.assertEqual(len(self.ft["cases"]),53)
        for r in self.ft["cases"]:
            ref=expected[r["signature"]]
            for key,mode in [("static","fixed"),("earliest","early"),("latest","late")]:
                self.assertEqual(r[mode],ref[key])
        self.assertEqual(self.ft["scores"],[68,98,98,122])
        self.assertTrue(all(r["score"]==r["earlyScore"] for r in self.ft["cases"]))

    def test_timing_control(self):
        name="ADCFBE/BDFEAC/ACBEDF/CFDABE/BEDFCA/CFBEAD"
        starts=overrun_oracle.orders()[name][1]
        starts[2]=26
        self.assertIsNone(overrun_oracle.recover(starts,20,1))
        starts[2]=27
        repaired=overrun_oracle.recover(starts,20,6)
        self.assertTrue(overrun_oracle.validate(starts,20,6,repaired))
        self.assertIsNone(overrun_oracle.recover(starts,20,7))

    def test_results(self):
        results=json.loads((ROOT/"wait-study.json").read_bytes())["results"]
        for name,expected in {"variation":(37,0,37,31),"unchanged":(32,0,32,26),
                              "generated":(2720,280,1425,0),"projection":(85,5,40,0)}.items():
            rows=results[name]["rows"]
            viable=[r for r in rows if type(r[1]) is int]
            self.assertTrue(all(r[2]<=r[3]<=r[4]<=r[5] for r in viable))
            self.assertEqual((len(viable),sum(r[1]=="unknown" for r in rows),
                              sum(r[3]>r[2] for r in viable),sum(r[4]>r[3] for r in viable)),expected)
            self.assertEqual([w["id"] for w in results[name]["wins"]],
                             [i for i,r in enumerate(rows) if type(r[1]) is int and r[4]>r[3]])


if __name__=="__main__":
    unittest.main()
