"""Independent accounting, disjointness and time-order checks from frozen files."""
import hashlib
import json
import sys
import unittest
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import selector_run as run


def read(name):
    return json.loads((ROOT/name).read_bytes())

def digest(x):
    return hashlib.sha256(json.dumps(x,sort_keys=True,ensure_ascii=True,separators=(",",":")).encode()).hexdigest()

class SelectorTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.d=read("selector-results.json")

    def test_disjoint(self):
        old=read("transfer-results.json")["remote"]["results"]
        prior={(p["task"]["family"],tuple(v)) for p in old for v in p["x"]+[t[0] for t in p["rows"]]}
        worlds={digest([p["task"]["family"],p["task"]["parameters"]]) for p in old}
        for t,p,planned in zip(self.d["tasks"],self.d["public"],self.d["planned"],strict=True):
            k=digest([t["family"],t["parameters"]])
            self.assertNotIn(k,worlds)
            worlds.add(k)
            for v in p["x"]+[t["x"] for t in planned]:
                key=(t["family"],tuple(v))
                self.assertNotIn(key,prior)
                prior.add(key)

    def test_locks(self):
        d=self.d
        self.assertEqual(d["protocol"],"01358a87546506356dee7d99c953c57acc541fe9a46ab3cffff8062cd44a110e")
        self.assertEqual(d["protocol"],digest(run.contract()))
        self.assertEqual(d["training"],digest(d["public"]))
        self.assertEqual(d["lock"],digest({"protocol": d["protocol"],"training": d["training"],"models": d["models"]}))
        self.assertEqual(d["decisionHash"],digest(d["planned"]))
        self.assertEqual(read("selector-summary.json"),run.package(d))
        self.assertEqual(d["summary"],run.stats(d["rows"],d["planned"]))
        times=[d["times"][k] for k in ("protocol","trainDraw","lock","testDraw","decisions","scored")]
        self.assertEqual(sorted(times),times)

    def test_values(self):
        d=self.d
        totals=[0]*4
        changed=gained=lost=ties=0
        self.assertEqual(len(d["tasks"]),120)
        for i,plans in enumerate(d["planned"]):
            self.assertEqual(len(plans),96)
            self.assertEqual(len(d["public"][i]["x"]),24)
            for plan,label in zip(plans,d["rows"][i]["labels"],strict=True):
                self.assertEqual(label,run.worlds.evaluate(d["tasks"][i],plan["x"]))
                g,s,p,_e=plan["choices"]
                self.assertIn(p,(g,s))
                if g!=p:
                    changed+=1
                    self.assertGreaterEqual(plan["margin"],0.05)
                    self.assertTrue(any(row[s] and not row[g] for row in d["public"][i]["y"]))
                    history=d["public"][i]["x"]
                    self.assertTrue(all(min(col)<=v<=max(col) for v,col in zip(plan["x"],zip(*history))))
                    gained+=label[p] and not label[g]
                    lost+=label[g] and not label[p]
                    ties+=label[g]==label[p]
                for j,a in enumerate(plan["choices"]):
                    totals[j]+=a>=0 and label[a]
        self.assertEqual(totals,[6206,6218,6401,6560])
        self.assertEqual((changed,gained,lost,ties),(1054,286,91,677))

if __name__=="__main__":unittest.main()
