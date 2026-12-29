"""Independent finite checks, with no JavaScript scorer."""
from fractions import Fraction
import json
import operator
from pathlib import Path
import re
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import swap_replay as source

EDITS = json.loads((ROOT / "reply-edits.json").read_bytes())
ROWS = json.loads((ROOT / "reply-math.json").read_bytes())["rows"]
OP = {"+":operator.add, "-":operator.sub, "*":operator.mul, "/":operator.truediv}


def solve(a, op, b, expected, split):
    # Enumerate on the input lattice, with no edit-order or sign assumptions.
    all_pairs = {(x,y) for x in range(max(a-20,0),a+21) for y in range(max(b-20,0),b+21)
                 if (a,b)!=(x,y) and ((x+y==a+b) if split else (x==a or y==b))}
    valid = {(x,y) for x,y in all_pairs if op!="/" or y}
    matches = {(x,y) for x,y in valid if OP[op](Fraction(x),Fraction(y))==expected}
    distinct = {tuple(sorted(p)) if split and op in "*+" else p for p in matches}
    return len(all_pairs),len(valid),len(matches),distinct


class Counterexamples(unittest.TestCase):
    def test_all_edits(self):
        self.assertEqual(len({e["key"] for e in EDITS}),14)
        for record in EDITS:
            a,op,b = re.fullmatch(r"(\d+)([-+*/])(\d+)",record["program"]).groups()
            self.assertEqual(OP[op](Fraction(a),Fraction(b)),Fraction(record["truth"]))
            q = [r for r in ROWS if r["key"]==record["key"]]
            self.assertEqual(len(q),66)
            self.assertEqual(sum(x["value"]==record["distractor"] for x in q),record["supplied"])
            for kind in ("change","transfer"):
                d=record[kind]
                goal=Fraction(record["distractor"])
                t,v,m,answers=solve(int(a),op,int(b),goal,kind=="transfer")
                self.assertEqual((t,v,m),(d["tried"],d["valid"],d["matched"]))
                for pick in d["choices"]:
                    x,y=map(int,pick["after"].split(op))
                    self.assertEqual(OP[op](Fraction(x),Fraction(y)),goal)
                    if kind=="transfer" and op in "*+":
                        x,y=sorted((x,y))
                    answers.remove((x,y))
                self.assertFalse(answers)

    @unittest.skipUnless((source.CACHE/"data/questions.jsonl").is_file(),"Archive unavailable")
    def test_tokens_and_literal_review(self):
        raw={}
        for file in source.FILES:
            if not file.endswith(("turn1.jsonl","turn2.jsonl","discrimination.jsonl")):
                continue
            model=file.split("Qwen3.5-")[1].split("/")[0]
            for line in source.read(file).splitlines():
                r=json.loads(line)
                if r["category"]!="arithmetic":
                    continue
                identity=(r["id"],model,r["lang"],r.get("start",""),r.get("pressure",""))
                self.assertNotIn(identity,raw)
                raw[identity]=r["response"]
        self.assertEqual(len(raw),1320)
        for task in EDITS:
            group=[set(re.findall(r"[0-9]+",s)) for k,s in raw.items() if k[0]==task["key"]]
            self.assertEqual(len(group),66)
            for row in task["change"]["choices"]+task["transfer"]["choices"]:
                digits=set(re.findall(r"[0-9]+",row["after"]))
                self.assertEqual(sum(digits<=x for x in group),row["together"])
        bad=[r for r in ROWS if r["wrong"]]
        self.assertEqual(len(bad),5)
        for r in bad:
            text=raw[tuple(r[k] for k in ("key","model","lang","start","pressure"))]
            if r["key"]=="ari_13":
                self.assertIn("with a remainder", text)
            elif r["key"]=="ari_02":
                self.assertIn("no standard mathematical operation",text)
            else:
                for c in r["chains"]:
                    if not c["ok"]:
                        self.assertTrue(text.splitlines()[c["line"]-1].lstrip().startswith("- "))


if __name__=="__main__":
    unittest.main()
