"""Blind long-plan generator checked by exhaustive forward replay on original step numbers."""
import json
import sys
import unittest
from collections import defaultdict
from itertools import product
from math import prod
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from node_runner import run_node

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent


def problems():
    return [problem for name in ("long", "backup")
            for problem in json.loads((HERE / (name + "_problems.json")).read_text(encoding="utf8"))]


def generated(tasks):
    script = """
const F = require("./flow-loop"), K = require("./flow-kernel"), L = require("./flow-orders");
const tasks = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
process.stdout.write(JSON.stringify(tasks.map(([raw,depth]) => {
  const {d,map} = F.abstract(raw);
  const {words} = L.orders(d,depth,6000);
  const rebind = w => w.map(i => map[i]);
  const passed = words.filter(w => K.verify(d,K.compile(d,w),d.base).pass);
  return [words.map(rebind),passed.map(rebind)];
})));
"""
    run = run_node(["-e", script], cwd=ROOT, stdin_data=json.dumps(tasks),
                         text=True, encoding="utf8", capture_output=True, timeout=30, check=False)
    if run.returncode:
        raise AssertionError(run.stderr)
    return json.loads(run.stdout)


def replay(steps, cap, start):
    """Simulate every outcome, including trajectories that violate prefix constraints."""
    physical = True
    ends = []
    for results in product(*(a["give"] for a in steps)):
        q = list(start)
        for step, gain in zip(steps, results):
            for j, maximum in enumerate(cap):
                q[j] -= step["take"][j]
                if q[j] < 0:
                    physical = False
                q[j] += gain[j]
                if q[j] > maximum:
                    physical = False
        ends.append(q)
    return tuple(map(min, zip(*ends))), physical


def exhaust(problem, depth):
    moves = [i for i, action in enumerate(problem["actions"], 1) if not action.get("off")]
    start = [s["start"] for s in problem["stocks"]]
    cap = [s["cap"] for s in problem["stocks"]]
    target = [s["min"] for s in problem["stocks"]]
    eligible, passed = set(), set()
    count = 0
    for n in range(depth + 2, 7):
        for word in product(moves, repeat=n):
            count += 1
            steps = [problem["actions"][i - 1] for i in word]
            if sum(a["cost"] for a in steps) > problem["limit"]:
                continue
            worst, physical = replay(steps, cap, start)
            if any(x < y for x, y in zip(worst, target)):
                continue
            eligible.add(word)
            if physical:
                passed.add(word)
    return count, eligible, passed


def behavior(problem, word):
    """Each legal start determines failure or a box of supported final targets."""
    steps = [problem["actions"][i - 1] for i in word]
    cap = [s["cap"] for s in problem["stocks"]]
    profile = []
    for start in product(*(range(c + 1) for c in cap)):
        worst, physical = replay(steps, cap, start)
        profile.append(worst if physical else None)
    return sum(a["cost"] for a in steps), tuple(profile)


def coverage(groups):
    """Count all targets and budgets admitted by each distinct full behavior."""
    return sorted((len(words), (61 - cost) * sum(prod(x + 1 for x in end)
                   for end in profile if end is not None))
                  for (cost, profile), words in groups.items())


class FlowOrders(unittest.TestCase):
    def test_complete_five_and_six_step_replay(self):
        tasks = [(p, 3) for p in problems()]
        results = generated(tasks)
        self.assertEqual(len(tasks), 16)
        self.assertEqual(len(results), len(tasks))
        expected = {0: (60, 40), 6: (720, 102)}
        profiles = {
            0: [(20, 5292), (20, 15876)],
            6: [(12, 2760), (12, 55200), (18, 27600), (24, 16560), (36, 5520)],
        }
        examined = 0
        for i, ((problem, depth), (words, successes)) in enumerate(zip(tasks, results)):
            with self.subTest(problem=problem["goal"]):
                count, allowed, verified = exhaust(problem, depth)
                examined += count
                self.assertEqual((len(allowed), len(verified)), expected.get(i, (0, 0)))
                self.assertEqual(sorted(map(tuple, words)), sorted(allowed))
                self.assertEqual(sorted(map(tuple, successes)), sorted(verified))
                self.assertTrue(all(len(w) == 6 for w in verified))
                groups = defaultdict(list)
                for w in verified:
                    groups[behavior(problem, w)].append(w)
                self.assertEqual(coverage(groups), profiles.get(i, []))
        self.assertEqual(examined, 159678)

    def test_lower_length_boundary_and_excluded_alias(self):
        # Positive examples at every length. The unused action would also meet
        # the final requirement, so accidentally enabling it changes the answer.
        raw = {
            "goal": "At least one item", "unit": "tick", "limit": 6,
            "stocks": [{"name": "items", "start": 0, "min": 1, "cap": 6}],
            "actions": [
                {"name": "Forbidden", "cost": 1, "take": [0], "give": [[3]], "off": True},
                {"name": "Add", "cost": 1, "take": [0], "give": [[1]]},
                {"name": "Add variable", "cost": 1, "take": [0], "give": [[1], [2]]},
            ],
        }
        tasks = [(raw, depth) for depth in range(1, 5)]
        results = generated(tasks)
        self.assertEqual(len(results), len(tasks))
        for (problem, depth), (words, successes) in zip(tasks, results):
            with self.subTest(depth=depth):
                _, allowed, verified = exhaust(problem, depth)
                self.assertEqual({len(w) for w in words}, set(range(depth + 2, 7)))
                self.assertEqual(sorted(map(tuple, words)), sorted(allowed))
                self.assertEqual(sorted(map(tuple, successes)), sorted(verified))


if __name__ == "__main__":
    unittest.main()
