"""Compare full plan coverage against independent exhaustive forward simulations."""
import json
import sys
import unittest
from itertools import product
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fixture_stream import FixtureStream
from node_runner import run_node

ROOT = Path(__file__).resolve().parents[1]


def evaluate(tasks):
    script = """
const {describe, contains} = require("./flow-superset");
const tasks = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
process.stdout.write(JSON.stringify(tasks.map(([d,words]) => {
    const result = words.map(w => describe(d,w));
    return [result, result.map(a => result.map(b => contains(a,b)))];
})));
"""
    run = run_node(["-e", script], cwd=ROOT, stdin_data=json.dumps(tasks),
                         text=True, encoding="utf8", capture_output=True, timeout=30, check=False)
    if run.returncode:
        raise AssertionError(run.stderr)
    return json.loads(run.stdout)


def endpoints(start, moves, cap):
    """Reject a start if any execution fails, including a failed intermediate step."""
    ends = []
    for outcomes in product(*(a["give"] for a in moves)):
        quantities = list(start)
        for action, additive in zip(moves, outcomes):
            for j, maximum in enumerate(cap):
                quantities[j] -= action["take"][j]
                if quantities[j] < 0:
                    return []
                quantities[j] += additive[j]
                if quantities[j] > maximum:
                    return []
        ends.append(quantities)
    return ends


def enumerate_settings(d, word):
    moves = [d["moves"][i] for i in word]
    cost = sum(a["cost"] for a in moves)
    vectors = list(product(*(range(c + 1) for c in d["cap"])))
    passed = set()
    for start in vectors:
        ends = endpoints(start, moves, d["cap"])
        if not ends:
            continue
        for target in vectors:
            if all(all(have >= need for have, need in zip(q, target)) for q in ends):
                for limit in range(61):
                    if cost <= limit:
                        passed.add((start, target, limit))
    if not passed:
        return None, passed
    axes = range(len(d["cap"]))
    # Derive all fields from the explicit passing settings, without backward rules.
    return {
        "lo": [min(x[j] for x, _, _ in passed) for j in axes],
        "hi": [max(x[j] for x, _, _ in passed) for j in axes],
        "shift": [max(y[j] - x[j] for x, y, _ in passed) for j in axes],
        "cost": min(limit for _, _, limit in passed),
        "count": str(len(passed)),
    }, passed


class FlowSuperset(unittest.TestCase):
    def check_tasks(self, tasks):
        results = evaluate(tasks)
        self.assertEqual(len(results), len(tasks))
        for k, ((d, words), (actual, matrix)) in enumerate(zip(tasks, results)):
            with self.subTest(task=k, contract=d):
                expected, sets = zip(*(enumerate_settings(d, w) for w in words))
                self.assertEqual(actual, list(expected))
                self.assertEqual(matrix, [[a.issuperset(b) for b in sets] for a in sets])
                self.assertTrue(all(type(flag) is bool for row in matrix for flag in row))
        return results

    def test_direct_dispatch_and_two_round_trips(self):
        d = {
            "cap": [1, 1, 1],
            "base": {"start": [1, 0, 0], "min": [0, 0, 1], "limit": 6},
            "moves": [
                {"take": [0, 1, 0], "give": [[1, 0, 0]], "cost": 1},
                {"take": [1, 0, 0], "give": [[0, 1, 0]], "cost": 1},
                {"take": [1, 0, 0], "give": [[0, 0, 1]], "cost": 2},
            ],
        }
        words = [[2], [1, 0, 1, 0, 2]]
        (rows, matrix), = self.check_tasks([(d, words)])
        self.assertEqual([x["count"] for x in rows], ["354", "110"])
        self.assertEqual(matrix, [[True, True], [False, True]])
        a, b = [enumerate_settings(d, w)[1] for w in words]
        self.assertEqual((len(a - b), len(b - a), len(a & b), 3904 - len(a | b)),
                         (244, 0, 110, 3550))

    def test_budget_limits_unsafe_paths_and_equal_domains(self):
        d = {
            "cap": [2, 2], "base": {"start": [2, 0], "min": [0, 2], "limit": 1},
            "moves": [
                {"take": [0, 0], "give": [[0, 0]], "cost": 60},
                {"take": [0, 0], "give": [[0, 0]], "cost": 30},
                {"take": [0, 0], "give": [[0, 1], [1, 0]], "cost": 2},
                {"take": [1, 1], "give": [[0, 0]], "cost": 2},
                {"take": [0, 0], "give": [[3, 0], [0, 1]], "cost": 1},
            ],
        }
        words = [[], [0], [1, 1], [0, 1], [4], [2], [2, 3], [3, 2], [2, 2, 2]]
        (rows, matrix), = self.check_tasks([(d, words)])
        self.assertEqual(rows[1], rows[2])
        self.assertTrue(matrix[1][2] and matrix[2][1])
        self.assertEqual([i for i, v in enumerate(rows) if v is None], [3, 4, 8])

    def test_random_complete_domains(self):
        rng = FixtureStream("superset")
        tasks = []
        for dim in [1, 2]:
            for _ in range(24):
                cap = [rng.randint(1, 3) for _ in range(dim)]
                vectors = list(product(*(range(c + 1) for c in cap)))
                moves = [{
                    "take": rng.choice(vectors),
                    "give": rng.sample(vectors, outcomes),
                    "cost": rng.choice([1, 2, 5, 17, 33]),
                } for outcomes in (1, 2, 2)]
                base = {"start": rng.choice(vectors), "min": rng.choice(vectors),
                        "limit": rng.randint(1, 60)}
                words = [[], [0], [1], [2], [1, 2], [2, 1]]
                words += [rng.choices(range(3), k=k) for k in range(2, 7)]
                tasks.append(({"cap": cap, "base": base, "moves": moves}, words))
        self.check_tasks(tasks)

    def test_counts_beyond_safe_integer_precision(self):
        # Exhaust one axis, then use independence for eight identical untouched axes.
        zero = [0] * 8
        d = {"cap": [99] * 8, "base": {"start": zero, "min": zero, "limit": 1},
             "moves": [{"take": zero, "give": [zero], "cost": 1}]}
        (rows, matrix), = evaluate([(d, [[], [0]])])
        one = sum(start >= target for start, target in product(range(100), repeat=2))
        self.assertEqual([r["count"] for r in rows], [str(n * one**8) for n in (61, 60)])
        self.assertEqual(matrix, [[True, True], [False, True]])


if __name__ == "__main__":
    unittest.main()
