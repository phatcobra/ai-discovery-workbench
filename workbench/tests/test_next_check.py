"""Independent finite transcript checks of personal decisions, offline."""
import json
import sys
import unittest
from functools import lru_cache
from itertools import combinations, combinations_with_replacement
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fixture_stream import FixtureStream
from node_runner import node_output

ROOT = Path(__file__).resolve().parents[1]


def table(scores, readings, errors=1):
    return {
        "goal": "Pick an option that works",
        "options": [f"Option {i}" for i in range(len(scores[0]))],
        "rows": [{"name": f"Situation {j}", "scores": list(s), "source": f"Record {j}"}
              for j, s in enumerate(scores)],
        "tests": [{"name": f"Check {q}", "truth": list(map(int, column))}
               for q, column in enumerate(readings)],
        "errors": errors,
    }


def compare(data):
    """Enumerate fixed transcripts, then test each adaptive budget separately."""
    answers = [t["truth"] for t in data["tests"]]
    questions = range(len(answers))
    errors = data["errors"]
    choices = [{a for a, mark in enumerate(row["scores"]) if mark == "+"}
               for row in data["rows"]]

    def valid(schedule):
        # Repeated readings have distinct positions. Keep an intersection of
        # options for *all* situations explaining each complete transcript.
        shared = {}
        for i, passing in enumerate(choices):
            exact = tuple(answers[q][i] for q in schedule)
            variants = [exact]
            for count in range(1, errors + 1):
                for bad in combinations(range(len(exact)), count):
                    variants.append(tuple(v ^ (i in bad) for i, v in enumerate(exact)))
            for transcript in variants:
                shared[transcript] = shared.get(transcript, passing) & passing
                if not shared[transcript]:
                    return False
        return True

    # Asking each question 2e+1 times determines its true answer.
    # No per-check limit is imposed on the enumerated schedules.
    limit = (1 + 2 * errors) * len(questions)
    fixed = None
    for size in range(limit + 1):
        winners = [tuple(s.count(q) for q in questions)
                   for s in combinations_with_replacement(questions, size) if valid(s)]
        if winners:
            fixed = size
            break

    @lru_cache(None)
    def feasible(rows, budget):
        if not rows or set.intersection(*(choices[i] for i, _ in rows)):
            return True
        if budget == 0:
            return False
        for q in questions:
            for reply in (0, 1):
                updated = [(i, left - (answers[q][i] != reply)) for i, left in rows]
                if not feasible(tuple(v for v in updated if v[1] >= 0), budget - 1):
                    break
            else:
                return True
        return False

    initial = tuple((i, errors) for i in range(len(choices)))
    depth = next((d for d in range(limit + 1) if feasible(initial, d)), None)
    return depth, fixed, winners


def run_node(tables, *, kits=False):
    script = """
    const N = require('./next-check');
    const tables = JSON.parse(require('fs').readFileSync(0, 'utf8'));
    if (process.argv[1] === "kits") tables.push(N.kits(0), N.kits(1));
    const results = tables.map(d=>{
      const c=N.compile(d), initial=c.start(), before=c.solve(initial);
      const challenges=d.options.map((_,i)=>c.challenge(initial,i));
      const after=c.replay([]);
      const missing=before.question===null ? null :
        c.replay([{q:before.question,answer:null,source:"unavailable"}]);
      return {data:d,before,after,missing,challenges,fixed:c.fixed()};
    });
    process.stdout.write(JSON.stringify(results));
    """
    return json.loads(node_output(
        ["-e", script, "kits" if kits else "personal"], cwd=ROOT,
        stdin_data=json.dumps(tables).encode("utf-8"), timeout=10))


class NextCheck(unittest.TestCase):
    def check_table(self, result):
        data = result["data"]
        adaptive, fixed, winners = compare(data)
        self.assertEqual(result["before"]["depth"], adaptive)
        self.assertEqual(result["after"]["next"], result["before"])
        self.assertEqual(result["fixed"]["depth"], fixed)
        if winners:
            self.assertEqual(result["fixed"]["ties"], len(winners))
            self.assertIn(tuple(result["fixed"]["times"]), winners)
        for i, groups in enumerate(result["challenges"]):
            self.assertEqual(groups, {mark: [j for j, row in enumerate(data["rows"])
                                            if row["scores"][i] == mark]
                                      for mark in "+-?!"})
        if result["missing"] is not None:
            # An unavailable check conveys no evidence, but the future
            # strategy must be optimal after losing that measurement.
            q = result["before"]["question"]
            remaining = [t for i, t in enumerate(data["tests"]) if i != q]
            cost, _, _ = compare(dict(data, tests=remaining))
            self.assertEqual(result["missing"]["next"]["depth"], cost)
            self.assertEqual(result["missing"]["possible"], list(range(len(data["rows"]))))

    def test_kit_pairs_do_not_determine_a_universal_load(self):
        for result in run_node([], kits=True):
            self.check_table(result)
            data = result["data"]
            scores = [r["scores"] for r in data["rows"]]
            self.assertEqual(len(scores), 5)
            self.assertTrue(all(any(a == b == "+" for a, b in zip(x, y))
                                for x, y in combinations(scores, 2)))
            self.assertEqual(result["after"]["safe"], [])
            self.assertEqual([t["truth"] for t in data["tests"]],
                             [[1, 1, 0, 0, 0], [0, 0, 1, 1, 0], [1, 0, 0, 0, 1]])
            self.assertEqual((result["before"]["depth"], result["fixed"]["depth"]),
                             (4, 5) if data["errors"] else (2, 2))

    def test_shared_options_coherent_unknowns_and_conflicts(self):
        cases = [table(["++-", "+-+", "-++"], ["000"]),
                 table(["+?", "!+"], ["01"]),
                 table(["+?", "!?","-+"], ["011", "001"]),
                 table(["+-", "+!"], []),
                 table(["+?", "?+"], [])]
        results = run_node(cases)
        for result in results:
            self.check_table(result)
        self.assertEqual([r["before"]["depth"] for r in results], [None, 3, None, 0, None])
        self.assertEqual(results[0]["after"]["obstacle"], [0, 1, 2])
        self.assertEqual(results[1]["missing"]["safe"], [])
        self.assertEqual(results[1]["missing"]["obstacle"], [0, 1])
        self.assertEqual(results[2]["after"]["obstacle"], [1])

    def test_seeded_personal_tables(self):
        rng = FixtureStream("next_check")
        cases = []
        for i in range(60):
            n, m = rng.randint(2, 6), rng.randint(2, 5)
            scores = [[rng.choice("+-?!") for _ in range(m)] for _ in range(n)]
            if i % 4:
                for row in scores:
                    row[rng.randrange(m)] = "+"
            checks = [[rng.randrange(2) for _ in range(n)] for _ in range(1 + i % 3)]
            cases.extend(table(scores, checks, errors=e) for e in (0, 1, 2))
        results = run_node(cases)
        self.assertEqual(len(results), len(cases))
        for i, result in enumerate(results):
            with self.subTest(index=i):
                self.check_table(result)


if __name__ == "__main__":
    unittest.main()
