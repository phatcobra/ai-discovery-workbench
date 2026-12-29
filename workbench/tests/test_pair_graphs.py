"""Independent 3 × 3 audit. All topologies, 0–2 closures and up to one error."""
import json
import sys
import unittest
from collections import Counter
from functools import lru_cache
from itertools import combinations, product
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from node_runner import run_node

ROOT = Path(__file__).resolve().parents[1]
HUBS = "BCDEFG"
EDGES = [a + b for a, b in product(HUBS[:3], HUBS[3:])]
WORLD = [sum(1 << i for i, e in enumerate(EDGES) if set(c).intersection(e))
         for k in range(3) for c in combinations(HUBS, k)]


def bits(mask):
    return [1 << i for i in range(9) if mask & (1 << i)]


@lru_cache(None)
def common(asked, observed):
    # Compatible worlds differ from the report on at most one queried edge.
    # An impossible transcript imposes no restriction on a valid policy.
    safe = 511
    for blocked in WORLD:
        if ((blocked ^ observed) & asked).bit_count() <= 1:
            safe &= ~blocked
    return safe


@lru_cache(None)
def transcripts(asked):
    return tuple(sorted({(blocked & asked) ^ error for blocked in WORLD
                         for error in [0, *bits(asked)]}))


@lru_cache(None)
def fixed_masks(asked):
    return {common(asked, r) for r in transcripts(asked)}


def fixed(graph):
    for k in range(graph.bit_count() + 1):
        count = sum(all(graph & choices for choices in fixed_masks(sum(selected)))
                    for selected in combinations(bits(graph), k))
        if count:
            return k, count
    return None, 0


def adaptive(graph, size, prefix=0):
    # Asking everything would allow simulation of any adaptive strategy.
    if size is None:
        return None

    @lru_cache(None)
    def works(asked, observed, left):
        if graph & common(asked, observed):
            return True
        if not left:
            return False
        return any(works(asked | b, observed, left - 1) and
                   works(asked | b, observed | b, left - 1)
                   for b in bits(graph ^ asked))

    for depth in range(prefix, size + 1):
        for selected in combinations(bits(graph), prefix):
            asked = sum(selected)
            if all(works(asked, r, depth - prefix) for r in transcripts(asked)):
                return depth
    raise AssertionError("A working fixed set must also allow an adaptive solution")


@lru_cache(None)
def oracle():
    results = []
    for g in range(512):
        size, count = fixed(g)
        results.append((adaptive(g, size), size, count))
    return results


class PairGraphs(unittest.TestCase):
    def test_topologies_and_exact_minima(self):
        self.assertEqual(len(WORLD), 22)
        results = oracle()
        patterns = Counter((g.bit_count(), *row) for g, row in enumerate(results)
                           if row[0] is not None)
        self.assertEqual(patterns, {
            (6, 5, 6, 1): 6, (7, 5, 6, 1): 18, (7, 5, 7, 1): 18,
            (8, 5, 6, 2): 9, (9, 5, 6, 42): 1,
        })
        self.assertEqual(results.count((None, None, 0)), 460)
        for g, (depth, size, _) in enumerate(results):
            degrees = [sum(bool(g & (1 << i)) for i, e in enumerate(EDGES) if v in e)
                       for v in HUBS]
            self.assertEqual(depth is not None, g.bit_count() >= 7 or min(degrees) == 2, g)
            self.assertEqual(size == 6, min(degrees) >= 2, g)

    def test_first_adaptive_turn(self):
        cycle = sum(1 << EDGES.index(e) for e in ["BE", "BF", "CF", "CG", "DE", "DG"])
        other = sum(1 << EDGES.index(e) for e in ["BE", "BF", "BG", "CE", "CF", "CG", "DE"])
        self.assertEqual(adaptive(cycle, 6, prefix=4), 5)
        self.assertEqual(adaptive(other, 7, prefix=2), 5)
        self.assertGreater(adaptive(other, 7, prefix=3), 5)

    def test_browser_engine_agrees_on_every_graph(self):
        program = """
        const S = require('./switchboard.js');
        const all = Array.from({length:512}, (_,mask) => {
          const graph = S.graph(mask), r = S.solve(graph);
          return [r.depth,r.fixed.size,r.fixed.count,graph.options,
                  mask ? graph.situations.map(s=>s.answers) : []];
        });
        process.stdout.write(JSON.stringify(all));
        """
        run = run_node(["-e", program], cwd=ROOT, capture_output=True,
                             text=True, timeout=60, check=False)
        self.assertEqual(run.returncode, 0, run.stderr)
        actual = json.loads(run.stdout)
        self.assertEqual(len(actual), 512)
        for g, (got, expected) in enumerate(zip(actual, oracle())):
            self.assertEqual(tuple(got[:3]), expected, f"graph {g}")
            if g:
                self.assertEqual(got[3], ["S"+e+"T" for i,e in enumerate(EDGES) if g & (1<<i)])
                self.assertEqual(got[4], ["".join("1" if m & b else "0" for b in bits(g)) for m in WORLD])


if __name__ == "__main__":
    unittest.main()
