"""Cross-check all indicator costs via independent Python budget feasibility."""
import json
import sys
import unittest
from itertools import pairwise, product
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
sys.path.insert(0, str(HERE))
import indicator_oracle as oracle
import indicator_stress as stress
from fixture_stream import FixtureStream
from node_runner import run_node

BATCH = """
const F=require('./flow-loop'),I=require('./indicator-search');
const tasks=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
process.stdout.write(JSON.stringify(tasks.map(raw=>{
 const r=I.solve(F.abstract(raw).d,raw.readCost);
 if(r.status!=="complete")throw Error(r.reason);
 return r.rows.map(x=>[x.sensor,x.front.map(p=>[p.cost,p.reads])])
})));
"""


def examples():
    return [p for name in ["long_problems", "backup_problems", "indicator_designs"]
            for p in json.loads((HERE/(name+".json")).read_bytes())]


def small(seed=71):
    rng = FixtureStream("indicators", seed=seed)
    for _ in range(90):
        n = rng.randint(1, 3)
        cap = [rng.randint(1, 4) for _ in range(n)]
        stocks = [{"name": str(j), "cap": c, "start": rng.randint(0, c), "min": rng.randint(0, c)}
                  for j, c in enumerate(cap)]
        actions = []
        def vec(limits=cap):
            return [rng.randint(0, min(c, 2)) for c in limits]
        for k in range(rng.randint(1, 3)):
            give = sorted({tuple(vec()) for _ in range(2)})
            m = {"cost": k+1, "take": vec(), "give": give, "name": "A"+str(k)}
            actions.append(m)
        yield {"goal": "Goal", "unit": "block", "readCost": rng.randint(0, 2), "stocks": stocks,
                   "actions": actions, "limit": rng.randint(1, 7)}


def compare(tasks):
    call = run_node(["-e", BATCH], cwd=HERE.parent, check=True, timeout=95,
                          stdin_data=json.dumps(tasks).encode())
    totals = [0, 0]
    for index, (raw, rows) in enumerate(zip(tasks, json.loads(call.stdout), strict=True)):
        tested = set()
        for sensor, front in rows:
            for left, right in pairwise(front):
                if not (left[0] > right[0] and left[1] < right[1]):
                    raise AssertionError((index, sensor, front))
        for cap in (0, 1, 2, None):
            expect = {k: oracle.solve(raw, k, max_reads=cap) for k in ("none", "full", "adaptive")}
            expect.update(oracle.costs(raw, "pair", max_reads=cap))
            if max(s["cap"] for s in raw["stocks"]) <= 8:
                expect.update(oracle.costs(raw, "any_one", max_reads=cap))
            actual = {}
            for s, front in rows:
                key = s if isinstance(s, str) else tuple(s)
                actual[key] = min((cost for cost, reads in front if cap is None or reads <= cap), default=None)
                tested.add(key)
            if actual != expect or len(actual) != len(rows):
                bad = [k for k in set(actual) | set(expect) if k not in actual or k not in expect or actual[k] != expect[k]]
                raise AssertionError((index, cap, bad[:5]))
            totals[1] += len(actual)
        totals[0] += len(tested)
    return totals


class FixedIndicator(unittest.TestCase):
    def test_every_question_and_read_budget(self):
        counts = compare(examples())
        self.assertGreater(counts[0], 3000)
        self.assertEqual(counts[1], counts[0]*4)

    def test_small_inventory_oracle(self):
        counts = compare(list(small()))
        self.assertGreater(counts[0], 1200)

    def test_handwritten_witness(self):
        skate = examples()[4]
        for mode in ("any_one", "pair"):
            self.assertEqual(stress.skate_witness(skate, mode), {9: 2, 10: 3})

    def test_skate_prices(self):
        # Direct formula from the terminal action counts of the chosen policies.
        pairs = []
        for a, b, c, d, r in product((1, 2), (1, 2), (1, 2, 3), (4, 5, 6), (0, 1, 2)):
            if (a, b, c, d, r) == (1, 1, 2, 5, 1):
                continue
            full = 3*a + 3*b + c + 2*r
            chosen = max(full, 2*a + b + d + 2*r)
            pairs.append((chosen, full+r, full))
        self.assertEqual(sum(x<y for x,y,_ in pairs), 66)
        self.assertEqual(sum(x>y for x,y,_ in pairs), 5)
        self.assertEqual(sum(x>y for x,_,y in pairs), 12)
        self.assertEqual(sum(x<=13<y for x,y,_ in pairs), 12)
        self.assertEqual(sum(y<=13<x for x,y,_ in pairs), 0)


if __name__ == "__main__":
    print("19 development problems", compare(examples()))
    print("90 generated problems", compare(list(small())))
