"""Enumerate the original four cell counts independently of the JS solver."""
import json
import sys
import unittest
from collections import defaultdict
from fractions import Fraction
from itertools import product
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from node_runner import run_node

ROOT = Path(__file__).resolve().parents[1]


def run_js(method, inputs, fields):
    program = """
        const engine = require('./matched.js')
        const [method, inputs, fields] = JSON.parse(require('fs').readFileSync(0, 'utf8'))
        const out = inputs.map(x => {
            const result = engine[method](x)
            return fields.map(k => {
                if (!Object.hasOwn(result, k)) throw Error('missing field ' + k)
                return result[k]
            })
        })
        process.stdout.write(JSON.stringify(out))
    """
    result = run_node(
        ["-e", program], stdin_data=json.dumps([method, inputs, fields]),
        check=True, capture_output=True, text=True, cwd=ROOT, timeout=30,
    )
    return json.loads(result.stdout)


def enumerate_tables(sizes, increasing):
    """Start with complete observations, then group by what the user knows."""
    indexed = defaultdict(list)
    for cells in product(*(range(1, n) for n in sizes)):
        if increasing:
            p, q, r, s = (Fraction(x, n) for x, n in zip(cells, sizes))
            if not (p < q < s and p < r < s):
                continue
        w, x, y, z = cells
        # Compare observed rates of A among selected people with and without B.
        with_b = Fraction(z, x + z)
        without_b = Fraction(y, w + y)
        sign = (with_b > without_b) - (with_b < without_b)
        indexed[sum(cells), y + z, x + z].append((z, sign))
    return indexed


def first_balanced(k):
    """Try every increasing table in order of largest count, up to 36."""
    for d in range(1, 37):
        # In the most demanding direction d grows by k and needs one more
        # unselected case. A larger group cannot repair a reversed ordering.
        n = d + k + 1
        candidates = []
        for a, b, c in product(range(1, d), repeat=3):
            if not (a < b and a < c and a * d == b * c):
                continue
            for t in range(-k, k + 1):
                w, x, y, z = a + t, b - t, c - t, d + t
                if not (0 < w < x < z < n and w < y < z):
                    break
            else:
                candidates.append([a, b, c, d])
        if candidates:
            return n, candidates
    raise AssertionError(f"No design with largest selected count up to 36 for k={k}")


class MatchedTables(unittest.TestCase):
    def compare(self, sizes, increasing, cases):
        indexed = enumerate_tables(sizes, increasing)
        requests = []
        expected = []
        for total, a, b, known in cases:
            requests.append({"sizes": sizes, "total": total, "a": a, "b": b,
                                 "increasing": increasing, "known": known})
            lo, hi = known or (0, total)
            matches = [(z, sign) for z, sign in indexed.get((total, a, b), ())
                       if lo <= z <= hi]
            joint = [z for z, _ in matches]
            signs = [sign for _, sign in matches]
            expected.append([len(matches), min(joint, default=None), max(joint, default=None),
                             [signs.count(v) for v in (-1, 0, 1)]])
        actual = run_js("solve", requests, ["count", "min", "max", "signs"])
        self.assertEqual(len(actual), len(requests))
        for case, oracle, answer in zip(requests, expected, actual):
            self.assertEqual(oracle, answer, case)

    def test_all_margins_including_impossible(self):
        for sizes in ((2, 2, 2, 2), (4, 5, 6, 7), (7, 5, 4, 6)):
            for increasing in (False, True):
                self.compare(sizes, increasing, (
                    (t, a, b, None)
                    for t in range(1, sum(sizes) + 1)
                    for a, b in product(range(t + 1), repeat=2)
                ))

    def test_every_interval_and_exact_joint_count(self):
        for sizes, total, a, b in (((14,) * 4, 27, 18, 18),
                                   ((10, 13, 12, 15), 24, 16, 15)):
            for increasing in (False, True):
                self.compare(sizes, increasing, (
                    (total, a, b, [lo, hi])
                    for lo in range(total + 1)
                    for hi in range(lo, total + 1)
                ))

    def test_smallest_balanced_design(self):
        ks = [1, 2, 3]
        designs = run_js("design", ks, ["n", "counts"])
        self.assertEqual(len(designs), len(ks))
        for k, (n, cells) in zip(ks, designs):
            smallest, candidates = first_balanced(k)
            self.assertEqual(smallest, n, k)
            self.assertIn(cells, candidates, k)


if __name__ == "__main__":
    unittest.main()
