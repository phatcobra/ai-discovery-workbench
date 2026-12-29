"""Independent exact comparison of every line crossing, including endpoint ties."""
import json
import sys
import unittest
from fractions import Fraction
from itertools import combinations, combinations_with_replacement
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))
import test_carton_counterexamples as cartons
from fixture_stream import FixtureStream
from node_runner import run_node


def oracle(points):
    values = [tuple(map(Fraction, p)) for p in points]
    unique = set(values)
    # Each candidate score is the line y + w * (x-y). A maximum on any
    # interval also wins at its closed endpoints. Include isolated ties.
    weights = {Fraction(0), Fraction(1)}
    for (x, y), (u, v) in combinations(unique, 2):
        delta = (x-y) - (u-v)
        if delta:
            w = (v-y) / delta
            if 0 <= w <= 1:
                weights.add(w)
    supported = set()
    for w in weights:
        scores = {(x, y): w*x + (1-w)*y for x, y in unique}
        high = max(scores.values())
        supported.update(p for p in unique if scores[p] == high)
    efficient = {(x, y) for x, y in unique if not any(
        u >= x and v >= y and (u > x or v > y) for u, v in unique
    )}
    return [(p in efficient, p in supported) for p in values]


def batch(rows):
    program = """
const {audit} = require('./weight-blind');
const rows = JSON.parse(require('node:fs').readFileSync(0,'utf8'));
process.stdout.write(JSON.stringify(rows.map(points =>
  audit(points).map(row => [row.efficient, row.supported]))));
"""
    run = run_node(["-e", program], cwd=ROOT, stdin_data=json.dumps(rows),
                         capture_output=True, text=True, encoding="utf-8", timeout=30, check=False)
    if run.returncode:
        raise AssertionError(run.stderr)
    return json.loads(run.stdout)


def catalogue():
    rows = {}
    for n in range(1, 7):
        for letters in combinations_with_replacement(cartons.ITEMS, n):
            code = "".join(letters)
            wraps, fruit, drinks, price, count = cartons.totals(code)
            if min(wraps, fruit, drinks) >= 24 and price <= 110:
                rows[code] = wraps, fruit, drinks, -price, -count
    return rows


class WeightBlind(unittest.TestCase):
    def compare(self, sets):
        actual = batch(sets)
        self.assertEqual(len(actual), len(sets))
        for i, (points, found) in enumerate(zip(sets, actual)):
            with self.subTest(case=i):
                self.assertEqual(len(found), len(points))
                for row, (e, s) in zip(found, oracle(points)):
                    self.assertIs(row[0], e)
                    self.assertIs(row[1], s)
        return actual

    def test_endpoint_only_and_exact_ties(self):
        near_half = "0.4" + "9"*61
        self.assertEqual(len(near_half), 64)
        segment = [["0", "1"], ["1", "0"], ["0.5", "0.5"], [".50", "+0.500"]]
        tiny = "0." + "0"*61 + "1"
        data = [
            [["0", "-0"]],
            [["1", "1"], ["1", "0"], ["0", "1"], ["0", "0"]],
            segment,
            segment[:2] + [["0.5", near_half]],
            [["0", "1"], ["3", "0"], [tiny, "1"], ["0", "0"]],
            [["9"*64, "0"], ["9"*63+"8", tiny], ["9"*63+"7", "1"]],
            [["0", "2"], ["1", "1"], ["2", "0"]]*83 + [["1", "1"]],
        ]
        out = self.compare(data)
        self.assertEqual(out[1], [[True, True], [False, True], [False, True], [False, False]])
        self.assertEqual(out[2], [[True, True]] * 4)
        self.assertEqual(out[3][-1], [True, False])
        self.assertEqual(out[5][1], [True, False])

    def test_relabel_reorder_and_scale(self):
        rng = FixtureStream("weights")
        sets = []
        for _ in range(60):
            points = [[str(rng.randint(-8, 8)), str(rng.randint(-8, 8))]
                      for _ in range(rng.randint(1, 12))]
            sets.extend([points, points[::-1], [[y, x] for x, y in points],
                         [[str(int(x)*73-44), str(int(y)*2+87)] for x, y in points]])
        out = self.compare(sets)
        for i in range(0, len(out), 4):
            self.assertEqual(out[i], out[i+1][::-1])
            self.assertEqual(out[i], out[i+2])
            self.assertEqual(out[i], out[i+3])

    def test_all_ten_lunch_metric_pairs(self):
        data = catalogue()
        self.assertEqual(len(data), 24)
        pairs = list(combinations(range(5), 2))
        sets = [[[str(row[i]), str(row[j])] for row in data.values()] for i, j in pairs]
        out = self.compare(sets)
        missed = {pair: {k for k, (e, s) in zip(data, rows) if e and not s}
                  for pair, rows in zip(pairs, out)}
        self.assertEqual({k: v for k, v in missed.items() if v}, {
            (1, 2): {"CCDFFF", "CDDEEF"},
            (1, 3): {"CEFFG", "EEFGG"},
            (2, 3): {"CFFFG", "EFFGG"},
        })
        # An order unreachable by any fruit/price weight can still be
        # uniquely feasible when those same two measurements are hard limits.
        self.assertEqual([k for k, (_, fruit, _, neg_price, _) in data.items()
                          if fruit >= 36 and neg_price >= -106], ["EEFGG"])


if __name__ == "__main__":
    unittest.main()
