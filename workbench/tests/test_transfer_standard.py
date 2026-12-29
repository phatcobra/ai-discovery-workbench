"""Synthetic unit checks. No benchmark data, provider or network access."""
import itertools
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fixture_stream import FixtureStream
from transfer_standard import fit, predict

A = [True, False, False]
B = [False, True, False]
C = [False, False, True]
NONE = [False, False, False]


def size(tree):
    return 0 if isinstance(tree, int) else 1 + size(tree[2]) + size(tree[3])


class StandardTests(unittest.TestCase):
    def test_constant_perfect_and_impossible(self):
        x = [[0, 0], [1, 0], [2, 0]]
        for expected, y in ((1, [[True, True, False], B, B]), (0, [NONE] * 3)):
            models = fit(x, y)
            self.assertEqual(set(models), {"fixed", "stump", "greedy", "nearest"})
            for key, model in models.items():
                self.assertEqual(predict(key, model, x[0]), expected)
            self.assertEqual(models["greedy"], expected)

    def test_midpoint_and_ties(self):
        models = fit([[-5, -5], [3, 3]], [B, A])
        self.assertEqual(models["stump"], [0, -2, 1, 0])
        self.assertEqual(predict("stump", models["stump"], [-1, 500]), 1)
        self.assertEqual(predict("stump", models["stump"], [0, -500]), 0)
        self.assertEqual(models["fixed"], 0)

    def test_zero_gain_then_interaction(self):
        x = [[0, 0], [0, 1], [1, 0], [1, 1]]
        models = fit(x, [A, B, B, A])
        self.assertEqual(size(models["stump"]), 1)
        self.assertEqual(size(models["greedy"]), 3)
        self.assertEqual([predict("greedy", models["greedy"], r) for r in x], [0, 1, 1, 0])

    def test_normalized_distance_tied_votes_and_backup(self):
        # Raw distance would prefer the first point. Normalization favors the second.
        x = [[0, 0, 4], [1000, 1, 4]]
        m = fit(x, [A, B])["nearest"]
        self.assertEqual(predict("nearest", m, [400, 1, 900]), 1)
        m = fit([[0, 0], [2, 0], [4, 0], [6, 0]], [A, C, C, NONE])["nearest"]
        self.assertEqual(predict("nearest", m, [1, 0]), 2)
        self.assertEqual(predict("nearest", m, [6, 0]), 2)

    def test_no_aliasing_roundtrip_and_order_invariance(self):
        x, y = [[0, 0], [0, 2], [2, 0]], [A[:], B[:], C[:]]
        models = fit(x, y)
        saved = json.dumps(models)
        self.assertEqual(json.loads(saved), models)
        reverse = fit(x[::-1], y[::-1])
        for key, model in models.items():
            for row in itertools.product(range(3), repeat=2):
                self.assertEqual(predict(key, model, row), predict(key, reverse[key], row))
        x[0][0] = 99
        y[1][2] = True
        self.assertEqual(saved, json.dumps(models))

    def test_small_exhaustive_stump_reference(self):
        rng = FixtureStream("transfer_stumps")
        for _ in range(15):
            x = [[rng.randrange(5) for _ in range(3)] for _ in range(10)]
            y = [[rng.random() < 0.35 for _ in range(3)] for _ in x]
            models = fit(x, y)
            hits = {k: sum(row[predict(k, m, r)] for r, row in zip(x, y)) for k, m in models.items()}
            best = max(
                sum(row[a if r[f] <= cut else b] for r, row in zip(x, y))
                for f, cut, a, b in itertools.product(range(3), range(5), range(3), range(3))
            )
            self.assertEqual(hits["stump"], best)
            self.assertGreaterEqual(hits["greedy"], best)
            self.assertLessEqual(size(models["greedy"]), 3)
            self.assertLessEqual(size(models["stump"]), 1)

    def test_invalid_rows_fail_closed(self):
        for x, y in (([], []), ([[0, 1]], []), ([[1, True]], [A]), ([[1, 2]], [[1, 0, 0]])):
            with self.assertRaises(ValueError):
                fit(x, y)
        with self.assertRaises(ValueError):
            predict("other", {}, [1, 2])
