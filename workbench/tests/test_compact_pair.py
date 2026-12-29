"""Check the small-memory rule against the original facts, including discarded reports."""
import json
import sys
import unittest
from itertools import combinations, combinations_with_replacement, product
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from node_runner import node_output

ROOT = Path(__file__).resolve().parents[1]
PAIRS = tuple(product(range(3), range(3, 6)))
GRAPHS = tuple(
    tuple(edge for edge in PAIRS if edge not in removed)
    for n in range(4) for removed in combinations(PAIRS, n)
    if len({u for edge in removed for u in edge}) == 2 * n
)
CLOSURES = tuple(sum(1 << v for v in blocked)
                 for n in range(3) for blocked in combinations(range(6), n))


# A binary transcript is visited once, regardless of the number of physical
# situations that could produce it. The independent masks keep ALL answers
# since the first query, even when the compact strategy forgets some.
WALK = r"""
const rule = require('./paired-rule.js');
const {graphs,closures,limit} = JSON.parse(require('fs').readFileSync(0,'utf8'));
const all = (1 << closures.length) - 1;
const shut = Array.from({length:6}, (_,i) =>
  closures.reduce((m,x,j) => m | ((x >> i & 1) << j), 0));
const stats = [];
for (let e=0; e<=limit; ++e) for (const edges of graphs) {
  const bound = 3*e + 3;
  const legal = edges.map(([u,v]) => 6*u + v);
  let longest = 0, leaves = 0, witnessed = 0;
  function walk(s, slots, worlds, depth, trace) {
    function fail(msg) {
      throw Error(JSON.stringify({e,edges,trace,depth,msg}));
    }
    // Check non-mutation on both reply branches for the first few steps.
    const snapshot = depth<=2 ? JSON.stringify(s) : null;
    const {pick,ask} = rule.decide(s);
    if (snapshot!==null && JSON.stringify(s)!==snapshot) fail("decision mutated input");
    if (pick!==undefined && pick!==null) {
      if (!Array.isArray(pick) || pick.length!==2 ||
          !pick.every(Number.isInteger) || pick[0]<0 || pick[0]>=3 ||
          pick[1]<3 || pick[1]>=6 || !legal.includes(6*pick[0]+pick[1])) fail("illegal pair");
      if (worlds & (shut[pick[0]] | shut[pick[1]])) fail("possible closure hits pick");
      longest=Math.max(longest,depth);
      leaves++;
      witnessed|=worlds;
      return;
    }
    if (depth>=bound) fail("over budget");
    if (!Number.isInteger(ask) || ask<0 || ask>=6) fail("invalid question");
    for (const bit of [0,1]) {
      const match = bit ? all ^ shut[ask] : shut[ask];
      const next = [];
      let possible = 0;
      for (let k=0; k<=e; ++k) {
        next[k]=(slots[k] & match) | (k ? slots[k-1] & ~match : 0);
        possible |= next[k];
      }
      if (!possible) continue;
      walk(rule.advance(s,bit), next, possible, depth+1, trace+bit);
      if (snapshot!==null && JSON.stringify(s)!==snapshot) fail("advance mutated input");
    }
  }
  const start = Array(e+1).fill(0);
  start[0]=all;
  walk(rule.start(e,edges),start,all,0,"");
  stats.push([e,longest,leaves,witnessed]);
}
process.stdout.write(JSON.stringify(stats));
"""


def compatible_unions(weights, errors):
    """Overapproximate every possible group of worlds sharing a transcript.

    Any two such worlds agree except at measurements where one of them
    incurred an error. Their weighted disagreement is therefore <= 2e.
    Enumerate all sets satisfying this necessary condition pairwise. Check
    a common action for the WHOLE set, including sets of three or more.
    """
    def close(a, b):
        return sum(cost for i, cost in enumerate(weights)
                   if (a ^ b) & (1 << i)) <= 2 * errors

    def extend(blocked, candidates):
        yield blocked
        for i, x in enumerate(candidates):
            others = [y for y in candidates[i + 1:] if close(x, y)]
            yield from extend(blocked | x, others)

    return set(extend(0, CLOSURES))


class CompactPairs(unittest.TestCase):
    def test_every_feasible_history(self):
        self.assertEqual((len(GRAPHS), len(CLOSURES)), (34, 22))
        limit = 5
        payload = {"graphs": GRAPHS, "closures": CLOSURES, "limit": limit}
        result = node_output(
            ["-e", WALK], stdin_data=json.dumps(payload).encode(),
            cwd=ROOT, timeout=30)
        stats = json.loads(result)
        self.assertEqual(sum(row[2] for row in stats), 1701795)
        self.assertEqual(len(stats), len(GRAPHS) * (limit + 1))
        for i, (e, longest, leaves, seen) in enumerate(stats):
            self.assertEqual(e, i // len(GRAPHS))
            self.assertEqual(longest, 3 * e + 3)
            self.assertGreater(leaves, 0)
            self.assertEqual(seen, (1 << len(CLOSURES)) - 1)

    def test_fixed_construction(self):
        # Two worlds leaving different sole-open resources on a given
        # side need disjoint transcript sets. The two smallest counts on
        # that side must therefore sum to at least 2e+1.
        masks = [[(1 << u) | (1 << v) for u, v in edges] for edges in GRAPHS]
        for e in range(9):
            best = 3 * e + 2
            small = [t for t in combinations_with_replacement(range(best + 1), 3)
                     if sum(t) <= best and t[0] + t[1] >= 2 * e + 1]
            self.assertEqual(small, [(e, e + 1, e + 1)])
            for low in PAIRS:
                weights = [e + int(i not in low) for i in range(6)]
                self.assertEqual(sum(weights), 6 * e + 4)
                for blocked in compatible_unions(weights, e):
                    for edges in masks:
                        self.assertTrue(any(not (route & blocked) for route in edges),
                                        (e, low, blocked, edges))


if __name__ == "__main__":
    unittest.main()
