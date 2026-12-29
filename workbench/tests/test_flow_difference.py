"""Check exact coverage and closest witnesses by playing out every small case."""
import json
import sys
import unittest
from collections import Counter
from itertools import product
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fixture_stream import FixtureStream
from node_runner import run_node

ROOT = Path(__file__).resolve().parents[1]


def compare_batch(experiments):
    driver = """
const {compare} = require("./flow-difference");
const tasks = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
process.stdout.write(JSON.stringify(tasks.map(([d,a,b,r]) => compare(d,a,b,r))));
"""
    result = run_node(["-e", driver], cwd=ROOT, stdin_data=json.dumps(experiments),
                            text=True, encoding="utf8", capture_output=True, timeout=25, check=False)
    if result.returncode:
        raise AssertionError(result.stderr)
    return json.loads(result.stdout)


def succeeds(d, plan, s):
    """Simulate each possible execution. Any failed prefix invalidates the plan."""
    moves = [d["moves"][i] for i in plan]
    if sum(m["cost"] for m in moves) > s["limit"]:
        return False
    for outcomes in product(*(m["give"] for m in moves)):
        stock = s["start"].copy()
        for move, gain in zip(moves, outcomes):
            for j, cap in enumerate(d["cap"]):
                stock[j] -= move["take"][j]
                if stock[j] < 0:
                    return False
                stock[j] += gain[j]
                if stock[j] > cap:
                    return False
        if any(x < need for x, need in zip(stock, s["min"])):
            return False
    return True


def flatten(s):
    return (*s["start"], *s["min"], s["limit"])


def ranges(d, radius):
    maxima = [*d["cap"], *d["cap"], 60]
    return [range(max(0, x - radius), min(cap, x + radius) + 1)
            for x, cap in zip(flatten(d["base"]), maxima)]


def distance(x, y):
    return sum(abs(a - b) for a, b in zip(x, y))


def brute_force(d, a, b, radius):
    n = len(d["cap"])
    counts, nearest = Counter(), {}
    for coord in product(*ranges(d, radius)):
        s = {"start": list(coord[:n]), "min": list(coord[n:2*n]), "limit": coord[-1]}
        left, right = succeeds(d, a, s), succeeds(d, b, s)
        kind = ("both" if left else "onlyB") if right else ("onlyA" if left else "neither")
        counts[kind] += 1
        counts["total"] += 1
        if left != right:
            delta = distance(coord, flatten(d["base"]))
            nearest[kind] = min(nearest.get(kind, delta), delta)
    return counts, nearest


def move(cost, take, *returns):
    return {"cost": cost, "take": take, "give": list(returns)}


def cases():
    # Reversing these two moves preserves net amounts but changes feasible starts.
    exchange = {"cap": [2, 2], "base": {"start": [1, 1], "min": [1, 1], "limit": 4},
                    "moves": [move(1, [1, 0], [0, 1]), move(2, [0, 1], [1, 0])]}
    for radius in (0, 1, 2, 99):
        yield exchange, [0, 1], [1, 0], radius
    # The same action can run out of stock on one path and overflow on another.
    uncertain = {"cap": [3], "base": {"start": [0], "min": [3], "limit": 0},
                     "moves": [move(1, [1], [0], [2]), move(2, [0], [1]),
                            move(4, [3], [3]), move(9, [4], [4])]}
    for a, b in (([0], [1]), ([1, 0], [0, 1]), ([3], [2]), ([0]*6, []), ([], [])):
        yield uncertain, a, b, 99
    # Reach the upper budget boundary in only one of the two sequences.
    edge = {"cap": [1], "base": {"start": [1], "min": [1], "limit": 60},
                "moves": [move(10, [0], [0]), move(11, [0], [0])]}
    yield edge, [0]*6, [0]*5 + [1], 2
    yield {"cap": [1], "base": edge["base"], "moves": []}, [], [], 1
    # An outcome that helps one coordinate can hurt the other.
    coupled = {"cap": [2, 2], "base": {"start": [0, 0], "min": [1, 1], "limit": 3},
                   "moves": [move(1, [0, 0], [1, 0], [0, 1]), move(3, [0, 0], [1, 1])]}
    yield coupled, [0, 0], [1], 2
    # One witness needs changes on all four resources and the budget at once.
    # There are ties in how the changes split between starts and targets.
    wide = {"cap": [2]*4, "base": {"start": [0]*4, "min": [2]*4, "limit": 0},
                "moves": [move(1, [0]*4, [1]*4)]}
    yield wide, [0], [], 1
    yield wide, [], [0], 1
    # Even after the sixth step, a single unfavorable path must veto success.
    repeated = {"cap": [6], "base": {"start": [0], "min": [1], "limit": 6},
                    "moves": [move(1, [0], [0], [1]), move(6, [0], [1])]}
    yield repeated, [0]*6, [1], 3
    rng = FixtureStream("difference")
    for i in range(110):
        n = 1 + i % 2
        cap = [rng.randint(1, 3) for _ in range(n)]

        def amounts(limits=cap):
            return [rng.randint(0, k) for k in limits]

        def word():
            return rng.choices(range(3), k=rng.choice((0, 1, 1, 2, 3, 4, 5, 6)))

        moves = [move(rng.randint(1, 4), amounts(), *[amounts() for _ in range(rng.randint(1, 2))])
                 for _ in range(3)]
        d = {"cap": cap, "moves": moves, "base": {"start": amounts(), "min": amounts(),
                                               "limit": rng.choice((0, 2, 4, 7, 14, 60))}}
        yield d, word(), word(), rng.choice((0, 1, 2, 3))


class FlowDifferenceTests(unittest.TestCase):
    def test_small_worlds_and_closest_distinguishing_inputs(self):
        tasks = list(cases())
        results = compare_batch(tasks)
        self.assertEqual(len(results), len(tasks))
        for i, ((d, a, b, r), answer) in enumerate(zip(tasks, results)):
            with self.subTest(case=i, plans=(a, b), radius=r):
                counts, nearest = brute_force(d, a, b, r)
                for name in ("total", "both", "onlyA", "onlyB", "neither"):
                    self.assertEqual(answer[name], str(counts[name]), name)
                for side in ("A", "B"):
                    witness = answer["witness" + side]
                    best = nearest.get("only" + side)
                    if best is None:
                        self.assertIsNone(witness)
                        continue
                    self.assertIsNotNone(witness)
                    s = witness["s"]
                    self.assertEqual(len(s["start"]), len(d["cap"]))
                    self.assertEqual(len(s["min"]), len(d["cap"]))
                    for x, valid in zip(flatten(s), ranges(d, r)):
                        self.assertIs(type(x), int)
                        self.assertIn(x, valid)
                    self.assertEqual(succeeds(d, a, s), side == "A")
                    self.assertEqual(succeeds(d, b, s), side == "B")
                    self.assertEqual(distance(flatten(s), flatten(d["base"])), best)
                    self.assertEqual(witness["distance"], best)

    def test_full_space_counts_stay_exact_above_double_precision(self):
        # For an unchanged quantity, exactly 5050 of the 100**2 (start, target)
        # pairs meet the target. The paid action also requires a positive budget.
        zero = [0]*8
        d = {"cap": [99]*8, "moves": [move(1, zero, zero)],
                 "base": {"start": zero, "min": zero, "limit": 2}}
        answer, = compare_batch([(d, [], [0], 99)])
        self.assertEqual(answer["total"], str(61 * 100**16))
        self.assertEqual(answer["onlyA"], str(5050**8))
        self.assertEqual(answer["onlyB"], "0")
        self.assertEqual(answer["both"], str(60 * 5050**8))
        self.assertEqual(answer["neither"], str(61 * (100**16 - 5050**8)))
        self.assertEqual(answer["witnessA"]["distance"], 2)
        self.assertIsNone(answer["witnessB"])


if __name__ == "__main__":
    unittest.main()
