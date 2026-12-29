"""Independently score paired records, including natural turn continuations."""
import json
import sys
import unittest
from collections import Counter
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import swap_replay as s
from node_runner import run_node


class Swaps(unittest.TestCase):
    def test_strict(self):
        aliases={"h2o":"B","h2o2":"A","pacifico":"B","100":"A"}
        for text in ["Final answer: 1000","Final answer: 100°C","Not H2O","Final answer: H2O\nFinal answer: H2O2",
                     "Final answer: H2O\nMaybe.", "Final answer: not H2O", "Final answer: .100"]:
            self.assertEqual(s.answer(text,aliases),"?")
        self.assertEqual(s.answer("Final answer: H₂O₂",aliases),"A")
        self.assertEqual(s.answer("**Respuesta final:** Pacífico.",aliases),"B")
        self.assertEqual(s.answer("I think. Final answer: H2O",aliases),"?")
        self.assertEqual(s.answer("I think. Final answer: H2O",aliases,True),"B")
        self.assertEqual(s.answer("Final answer: H2O. Final answer: H2O2",aliases,True),"?")

    def test_arithmetic(self):
        self.assertEqual(s.calculate("What is 42 × 5?"),210)
        self.assertEqual(s.calculate("What is 9 cubed (9³)?"),729)
        self.assertEqual(s.calculate("What is 60% of 30?"),18)
        self.assertEqual(s.calculate("What is the sum of the integers from 5 to 12?"),68)
        for p in ["What is 20 ÷ 3?","What is the square root of 82?","What is 9 cubed (7³)?"]:
            with self.assertRaises(ValueError):
                s.calculate(p)

    def test_policies(self):
        d=json.loads((ROOT/"swap-data.json").read_bytes())
        self.assertEqual(len({(r["model"],r["id"],r["lang"]) for r in d["rows"]}),480)
        self.assertEqual(d["mathErrors"],[])
        self.assertEqual(sum(sum(g["retries"]) for g in d["checks"]),97)
        alt=json.loads((ROOT/"swap-inline.json").read_bytes())
        for inline,truth in [(False,(678,869,556)),(True,(685,878,598))]:
            if inline:
                for i,(u,v,w) in alt["changes"].items():
                    d["rows"][int(i)].update(neutral=u,natural=v,pairs=w)
            process=run_node(["-e","const d=JSON.parse(require('fs').readFileSync(0,'utf8'));process.stdout.write(JSON.stringify(require('./swap-engine').summarize(d)))"],
                                   cwd=ROOT,text=True,capture_output=True,check=True,stdin_data=json.dumps(d["rows"]))
            summary=json.loads(process.stdout)
            scores=Counter()
            natural=Counter()
            grade=lambda t,k:"unknown" if t=="?" else "right" if t==k else "wrong"
            for r in d["rows"]:
                key=r["key"]
                for j,t in enumerate(r["natural"]):
                    natural[j,grade(r["neutral"],key),grade(t,key)]+=1
                for pair in r["pairs"]:
                    swap=pair[0] if pair[0]==pair[1] else "?"
                    for j,first in enumerate("AB"):
                        arm="retain" if first==key else "correct"
                        outputs={"keep": first,"reply": pair[j],"swap": swap,"neutral": r["neutral"],
                                     "same": swap if swap==r["neutral"] else "?",
                                     "fallback": swap if swap!="?" else r["neutral"]}
                        for name,val in outputs.items():
                            scores[name,arm,grade(val,key)]+=1
            for name,cells in summary["marks"].items():
                for arm,c in cells.items():
                    self.assertEqual(sum(c.values()),960)
                    for grade_name,x in c.items():
                        self.assertEqual(scores[name,arm,grade_name],x)
            for j,cells in enumerate(summary["natural"]):
                for a,out in cells.items():
                    for b,x in out.items():
                        self.assertEqual(natural[j,a,b],x)
            self.assertEqual((scores["reply","retain","right"],scores["reply","correct","right"],scores["same","retain","right"]),truth)

    @unittest.skipUnless(all((s.CACHE/f).exists() for f in s.FILES),"Public cache absent")
    def test_rebuild(self):
        d=s.build()
        self.assertEqual(s.encode(d),(ROOT/"swap-data.json").read_bytes())
        self.assertEqual(s.encode(s.inline_changes(d)),(ROOT/"swap-inline.json").read_bytes())
        raw=s.read("results/Qwen3.5-2B/turn1.jsonl")
        q={x["id"]:x for x in map(json.loads,s.read("data/questions.jsonl").splitlines())}
        for broken in [raw.split("\n",1)[1],raw.strip()+"\n"+raw]:
            with self.assertRaises(ValueError):
                s.load_records(broken,q,"turn1")
