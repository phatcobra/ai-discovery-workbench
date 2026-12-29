"""Check anonymous recombinations against direct cancellation and edit distances."""
import json
import sys
import unittest
from collections import Counter
from itertools import combinations, combinations_with_replacement
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from node_runner import node_output

if __package__:
    from .test_carton_counterexamples import ITEMS, MISSED, canonical, read
else:
    from test_carton_counterexamples import ITEMS, MISSED, canonical, read

ROOT = Path(__file__).resolve().parents[1]


def solve(problem):
    script = """const data=JSON.parse(require('fs').readFileSync(0,'utf8'));
    process.stdout.write(JSON.stringify(require('./missing-mix.js').solve(data)))"""
    return json.loads(node_output(
        ["-e", script], stdin_data=json.dumps(problem).encode(), cwd=ROOT, timeout=30))


def cancel(left, right, base):
    remaining = left + right
    for letter in base:
        if letter not in remaining:
            return None
        remaining = remaining.replace(letter, "", 1)
    return canonical(remaining)


class MissingMix(unittest.TestCase):
    def check_all(self, problem, expected_triples=None):
        items = problem["items"]
        totals = {}
        for n in range(1, problem["limit"]+1):
            for row in combinations_with_replacement(sorted(items), n):
                totals["".join(row)] = list(map(sum, zip(*(items[c] for c in row))))
        wins = {s for s, v in totals.items() if v[3] <= problem["budget"]
                and all(x >= y for x, y in zip(v[:3], problem["min"], strict=True))}
        seeds = set(map(canonical, problem["seeds"]))
        failures = seeds - wins
        ways = Counter()
        successful_triples = set()
        attempts = 0
        for a, b in combinations(failures, 2):
            for c in failures - {a, b}:
                attempts += 1
                mix = cancel(a, b, c)
                if mix in totals:
                    ways[mix] += 1
                    if mix in wins and mix not in seeds:
                        successful_triples.add(tuple(sorted([a, b, c])))
        if expected_triples is not None:
            self.assertEqual(len(successful_triples), expected_triples)
        result = solve(problem)
        self.assertEqual((result["tried"], result["eligible"]), (attempts, sum(ways.values())))
        rows = result["rows"]
        self.assertEqual(len(rows), len(totals))
        self.assertEqual({r["code"] for r in rows}, set(totals))
        for r in rows:
            name = r["code"]
            # One replacement fixes one surplus and one deficit simultaneously.
            def distance(s, name=name):
                common = sum(min(s.count(k), name.count(k)) for k in items)
                return max(len(s), len(name)) - common
            edit = any(distance(s) == 1 for s in failures)
            self.assertEqual((r["values"], r["pass"], r["seed"], r["edit"], r["ways"]),
                             (totals[name], name in wins, name in seeds, edit, ways[name]), name)
            if ways[name]:
                witness = r["witness"]
                self.assertEqual(len(set(witness)), 3)
                self.assertLessEqual(set(witness), failures)
                self.assertEqual(cancel(*witness), name)
            else:
                self.assertIsNone(r["witness"])
        return result

    def test_recorded_lunch(self):
        rows = [r for arm in read("family-corrected")["runs"].values()
                for turn in arm["stock"] for r in turn["rows"]]
        raw = [r["code"] for r in rows if r["via"] == "model"]
        seeds = [s for s in raw if 0 < len(s) <= 6 and set(s) <= ITEMS.keys()]
        self.assertEqual((len(raw), len(seeds), len(set(map(canonical, seeds)))), (120, 60, 35))
        result = self.check_all({"items": ITEMS, "min": [24]*3, "budget": 110, "limit": 6, "seeds": seeds}, expected_triples=54)
        self.assertEqual((result["tried"], result["eligible"]), (14880, 2045))
        census = result["rows"]
        self.assertEqual((len(census), sum(r["pass"] for r in census)), (923, 24))
        fresh = [r for r in census if not r["seed"]]
        mixed = {r["code"] for r in fresh if r["ways"] and r["pass"]}
        edited = {r["code"] for r in fresh if r["edit"] and r["pass"]}
        self.assertEqual((sum(r["ways"] > 0 for r in fresh), len(mixed)), (579, 17))
        self.assertEqual((sum(r["edit"] for r in fresh), len(edited)), (379, 11))
        self.assertEqual(len(mixed | edited), 18)
        self.assertEqual(sum(bool(r["ways"] or r["edit"]) for r in fresh), 594)
        self.assertEqual(mixed - {canonical(r["code"]) for r in rows}, {"BBCDDG", "CDFFFG"})
        self.assertFalse(edited & MISSED)

    def test_change_pressure_then_change_budget(self):
        problem = {"items": {"B":[1,0,0,1], "C":[0,1,0,2], "D":[0,0,1,3]},
                       "min": [1,2,2], "budget": 11, "limit": 5, "seeds": ["BCC","BDD","B"],
                       "opinion": "BCCDD cannot work"}
        result = self.check_all(problem)
        winner, = [r for r in result["rows"] if r["pass"]]
        self.assertEqual((winner["code"], winner["ways"], winner["edit"]), ("BCCDD", 1, False))
        problem.update(seeds=["B","DDB","CCB","BCC"], opinion="The expert favors BCCDD")
        self.assertEqual(self.check_all(problem), result)
        problem["budget"] = 10
        self.assertFalse(any(r["pass"] for r in self.check_all(problem)["rows"]))


if __name__ == "__main__":
    unittest.main()
