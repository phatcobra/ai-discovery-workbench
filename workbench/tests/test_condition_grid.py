"""Independent forward checks for two whole neighborhoods and the frozen study."""
import json
import sys
import unittest
from itertools import product
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))
from node_runner import node_output
from test_flow_difference import succeeds


def problem_rows():
    js = """
const F=require('./flow-loop'),C=require('./flow-condition');
const rows=[];
for (const group of ['backup_problems','long_problems','hidden_changes']){
 for(const [j,p] of require('./tests/'+group+'.json').entries()){
   const {d,map}=F.abstract(p);
   for(const r of (group==='hidden_changes'?[1,2]:[1])){
     const {report:t,condition}=C.analyze(d,r);
     rows.push({d,map,group,j,r,t,condition});
   }
 }
}
console.log(JSON.stringify(rows))
"""
    return json.loads(node_output(["-e", js], cwd=ROOT))


def inputs(d, r):
    b = d["base"]
    ranges = [range(max(0, x-r), min(c, x+r)+1) for x, c in
              zip(b["start"]+[b["limit"]], d["cap"]+[60])]
    for values in product(*ranges):
        yield {"start": list(values[:-1]), "limit": values[-1], "min": b["min"]}


def cost(moves, w):
    return sum(moves[i]["cost"] for i in w)


def winning(d, s, words):
    for w in words:
        if succeeds(d, w, s):
            yield w


class ConditionGrid(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows = problem_rows()

    def test_all_orders_every_setting(self):
        totals = [0]*5
        for row in self.rows:
            d, t, cond = row["d"], row["t"], row["condition"]
            moves = d["moves"]
            words = [w for n in range(5) for w in product(range(len(moves)), repeat=n)]
            self.assertEqual(set(words), {tuple(p["word"]) for p in t["records"]})
            self.assertEqual(len(words), t["programs"])
            coverage = {w: 0 for w in words}
            simple = longer = unique = matched = fallback = 0
            by_start = []
            for s in inputs(d, row["r"]):
                yes = list(winning(d, s, words))
                for w in yes:
                    coverage[w] += 1
                brief = any(len(w) <= 2 for w in yes)
                simple += brief
                v = s["start"]+[s["limit"]]
                if yes and not brief:
                    longer += 1
                    unique += len(yes) == 1
                    gap = sum(abs(x-y) for x, y in zip(v, d["base"]["start"]+[d["base"]["limit"]]))
                    by_start.append((len(yes), gap, v))
                if cond:
                    guard = cond["fallback"]["box"]
                    if all(a <= x <= b for a, x, b in zip(guard["lo"], v, guard["hi"])):
                        fallback += 1
                        chosen = tuple(t["records"][t["rare"]["selected"]]["word"])
                        self.assertIn(chosen, yes)
                        self.assertFalse(brief)
                if cond and all(a <= x <= b for a, x, b in zip(cond["box"]["lo"], v, cond["box"]["hi"])):
                    chosen = tuple(t["records"][t["rare"]["selected"]]["word"])
                    self.assertIn(chosen, yes)
                    self.assertFalse(brief)
                    if cond["sole"]:
                        self.assertEqual(yes, [chosen])
                    matched += 1
            self.assertEqual(coverage, {tuple(rec["word"]): int(rec["passes"]) for rec in t["records"]})
            self.assertEqual([simple, longer, unique], [int(t[k]) for k in ("ordinary", "additional", "unique")])
            if longer:
                self.assertEqual(int(cond["size"]), matched)
                self.assertEqual(int(cond["fallback"]["size"]), fallback)
                for rec in cond["evidence"]:
                    self.assertTrue(succeeds(d, t["records"][rec["other"]]["word"], rec["s"]))
                rare = t["rare"]
                self.assertEqual(min(by_start), (len(rare["good"]), rare["distance"], rare["s"]["start"]+[rare["s"]["limit"]]))
                self.assertEqual(min(v[1] for v in by_start), t["closest"]["distance"])
            else:
                self.assertIsNone(t["rare"])
                self.assertIsNone(cond)
            if row["r"] == 1:
                for i, k in enumerate(["total", "ordinary", "additional", "unique", "uncovered"]):
                    totals[i] += int(t[k])
        self.assertEqual(totals, [1560, 875, 100, 10, 585])

    def test_lantern_all_affordable_lengths(self):
        row = next(x for x in self.rows if x["group"] == "hidden_changes" and x["j"] == 3 and x["r"] == 2)
        d, mapping = row["d"], row["map"]
        self.assertNotIn(4, mapping)
        def terminal(s, w=()):
            if succeeds(d, w, s):
                yield tuple(mapping[i] for i in w)
                return
            for i in range(len(mapping)):
                if cost(d["moves"], w+(i,)) <= s["limit"]:
                    yield from terminal(s, w+(i,))
        # Check all affordable sequences until first success, with no 4-step cutoff.
        for stars in (0, 1):
            for turns in range(5, 9):
                s = {"start": [3, 3, stars], "min": [0, 0, 5], "limit": turns}
                self.assertEqual(list(terminal(s)), [(3, 2, 3)])
        self.assertTrue(succeeds(d, [mapping.index(1)], d["base"]))
        self.assertFalse(succeeds(d, [mapping.index(2), mapping.index(3), mapping.index(3)],
                                  {"start": [3, 3, 0], "min": [0, 0, 5], "limit": 6}))


if __name__ == "__main__":
    unittest.main()
