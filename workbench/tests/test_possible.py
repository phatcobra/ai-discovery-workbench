import hashlib
import json
import sys
import unittest
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import ordinary_jobs as ordinary
import station_check as ref


class TestSchedules(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.jobs=json.loads((ROOT/"six-jobs.json").read_bytes())
        cls.doc=json.loads((ROOT/"possible-study.json").read_bytes())

    def test_sources(self):
        for name,key in self.doc["files"].items():
            self.assertEqual(hashlib.sha256((ROOT/name).read_bytes()).hexdigest(),key,name)
        self.assertEqual(self.doc["reading"]["counts"],{"yes": 8,"no": 8,"open": 8})

    def test_alternative_by_enumeration(self):
        options=ref.all_orders(self.jobs,55)
        self.assertEqual(len(options),53)
        late=[s for s,(_,times) in options.items() if times[0]>=8]
        self.assertEqual(late,[self.doc["study"]["plan"]["signature"]])
        for at in [8,26,27]:
            planned=ordinary.solve(self.jobs,55,[at]+[0]*5)["active"]
            self.assertEqual(planned,late if at<=26 else [])
        active=ordinary.solve(self.jobs,55)["active"]
        self.assertEqual(len(active),22)
        self.assertEqual(max(options[s][1][0] for s in active),7)
        self.assertEqual(max(options[s][1][0] for s in options),26)
        self.assertEqual([max(options[s][1][j] for s in options)for j in range(0,36,6)],
                         [26,0,3,11,13,14])

    def test_recompute_arrivals(self):
        saved=self.doc["study"]
        self.assertEqual([x["ready"] for x in saved["arrival"]],list(range(28)))
        self.assertEqual(saved["arrival"][8],{"ready":8,"available":1,"fixed":0,"replanned":1})
        self.assertEqual(len(saved["cover"]),2)
        self.assertFalse(any(r["finish"]<=55 for r in saved["ordinary"]["greedy"]))


if __name__=="__main__":
    unittest.main()
