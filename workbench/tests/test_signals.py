import json
import sys
import unittest
from pathlib import Path

W=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(W))
sys.path.insert(0,str(W/"tests"))
import circle_proof
from node_runner import run_node
from peek_oracle import oracle


class TestSignals(unittest.TestCase):
    def test_all_ratio_certificate(self):
        proof=circle_proof.check()
        self.assertEqual(proof,json.loads((W/"circle-proof.json").read_bytes()))
        self.assertEqual(len(proof["partitions"]),4140)
        self.assertEqual(len(proof["orders"]),720)
        self.assertEqual(proof["wins"]["4"],8)
        self.assertEqual(proof["counts"]["4"],1701)
        self.assertNotIn("3",proof["wins"])

    def test_labeled_world_oracle(self):
        cases=[[6,1,3,5],[7,1,3,5],[5,2,9,4],[4,7,11,8],[3,2,7,1],[1,1,2,1]]
        cases.extend([[p["example"][k] for k in ("n","short","long","target")]
                      for p in json.loads((W/"signal-study.json").read_bytes())["grid"]["profiles"]])
        code="""const p=require('./peek-search');
        console.log(JSON.stringify(JSON.parse(require('fs').readFileSync(0,'utf8')).map(([n,short,long,target])=>{
         const r=p.analyze({n,short,long,target});
         return {counts:r.caps.map(t=>t.wins),visible:r.visible}
        })))"""
        output=run_node(["-e",code],stdin_data=json.dumps(cases),cwd=W,text=True,
                              capture_output=True,check=True,timeout=30)
        self.assertEqual(json.loads(output.stdout),[oracle(*a) for a in cases])

    def test_every_threshold(self):
        grid=json.loads((W/"signal-study.json").read_bytes())["grid"]
        self.assertEqual(len(grid["profiles"]),9)
        for s,l,target,j in grid["records"]:
            p=grid["profiles"][j]
            for m in range(64):
                self.assertEqual(int(p["possible"][m]),circle_proof.bound(m.bit_count(),s,l)<target)
        self.assertEqual(len(grid["records"]),1143)


if __name__=="__main__":
    unittest.main()
