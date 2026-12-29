"""Replay the frozen cost limits and admissions using explicit Python state sets."""
import json
import unittest
from collections import Counter
from itertools import product
from pathlib import Path

if __package__:
    from .test_flow_replay import directions, necessary, passes, reselect
    from .test_search_limits import solve
else:
    from test_flow_replay import directions, necessary, passes, reselect
    from test_search_limits import solve


ROOT = Path(__file__).resolve().parents[1]


def load(filename):
    return json.loads((ROOT / filename).read_bytes())


def base(raw):
    return {"start": [s["start"] for s in raw["stocks"]],
                "min": [s["min"] for s in raw["stocks"]], "limit": raw["limit"]}


def enabled(raw):
    """Index moves in the order of the numeric wire representation."""
    def key(x):
        return json.dumps(x, separators=(",", ":"))
    moves = [{"cost": a["cost"], "take": a["take"], "give": sorted(a["give"], key=key)}
             for a in raw["actions"] if not a.get("off")]
    return sorted(moves, key=key), [s["cap"] for s in raw["stocks"]]


def winners(moves, cap, case):
    """Enumerate whole successful words, with no route grouping or dominance pruning."""
    todo = [(0, (), [tuple(case["start"])])]
    while todo:
        cost, word, possibilities = todo.pop()
        if all(all(n >= need for n, need in zip(s, case["min"], strict=True))
               for s in possibilities):
            yield cost, word
            continue
        for i, a in enumerate(moves):
            if cost + a["cost"] > case["limit"]:
                continue
            if any(n < t for s in possibilities for n, t in zip(s, a["take"], strict=True)):
                continue
            after = {tuple(n + g - t for n, g, t in zip(s, give, a["take"], strict=True))
                     for s in possibilities for give in a["give"]}
            if all(n <= c for s in after for n, c in zip(s, cap, strict=True)):
                todo.append((cost + a["cost"], word + (i,), after))


def settings(cap, case):
    """Construct the frozen probes and twelve disjoint selection cases."""
    seen = set()
    probes, pool = [], []

    def offer(dest, limit, axis=0, field="start", change=0):
        point = {"limit": limit, "start": case["start"][:], "min": case["min"][:]}
        point[field][axis] += change
        key = (limit, *point["start"], *point["min"])
        if 0 <= point[field][axis] <= cap[axis] and key not in seen:
            dest.append(point)
            seen.add(key)

    budget = case["limit"]
    for drop in (0, 1, 2, 4):
        offer(probes, max(0, budget - drop))
    for j in range(len(cap)):
        for k, shift in [("start", -1), ("start", 1), ("min", 1)]:
            offer(probes, budget, j, k, shift)
    for radius in range(3, 61):
        for limit in range(max(0, budget - radius), min(60, budget + radius) + 1):
            for j, field, change in product(range(len(cap)), ("min", "start"), (0, 1, -1, 2, -2)):
                offer(pool, limit, j, field, change)
        if len(pool) >= 12:
            break
    return probes, [pool[len(pool) * i // 24] for i in range(1, 24, 2)]


def enumerate_methods(raw, case):
    moves, cap = enabled(raw)
    counts, witnesses = Counter(), {}
    for cost, word in winners(moves, cap, case):
        signature = tuple(directions(moves, word))
        counts[signature] += 1
        support = frozenset(word)
        if support not in witnesses or (cost, word) < witnesses[support]:
            witnesses[support] = cost, word
    if not counts:
        return [], {}
    cheapest = {}
    for cost, word in witnesses.values():
        signature = tuple(directions(moves, word))
        choice = (cost, len(word), word)
        if signature not in cheapest or choice < cheapest[signature]:
            cheapest[signature] = choice
    ordered = sorted(cheapest, key=cheapest.get)
    probes, validation = settings(cap, case)
    rows = []
    for number, sig in enumerate(ordered, 1):
        word = list(cheapest[sig][2])
        rows.append({"id": f"M{number:03d}", "word": word, "signature": list(sig),
                     "count": counts[sig], "pass": passes(moves, word, cap, case),
                     "vector": [int(passes(moves, word, cap, s)) for s in probes],
                     "validation": [int(passes(moves, word, cap, s)) for s in validation]})
    anchor = rows[0]
    eligible = [r for r in rows[1:]
                if len(set(r["vector"])) == 2 and len(set(anchor["vector"])) == 2
                and not any(set(x) < set(r["signature"]) for x in ordered)]
    _, ranks, _ = reselect(eligible, [anchor], .20)
    return rows, ranks


class LimitsStudy(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        study = load("limits-study.json")
        prior = load("backup-study.json")["experiments"]
        cls.old = list(zip(load("tests/backup_problems.json"), prior, study["prior"], strict=True))
        cls.new = list(zip(load("tests/long_problems.json"), study["next"], strict=True))

    def scenarios(self):
        for i, (raw, experiment, records) in enumerate(self.old):
            for j, (case, record) in enumerate(zip(experiment["cases"], records, strict=True)):
                yield ("prior", i, j), raw, case, record
        for i, (raw, record) in enumerate(self.new):
            yield ("new", i), raw, base(raw), record

    def test_both_cohorts_and_budget_boundaries(self):
        self.assertEqual((len(self.old), len(self.new)), (8, 8))
        for _, experiment, records in self.old:
            self.assertEqual(len(records), 48)
            self.assertEqual([r["pooled"] for r in records],
                             [x["all"] is not None for x in experiment["outcomes"]])
        for index, raw, case, record in self.scenarios():
            with self.subTest(case=index):
                actual = solve(raw, case)
                for key in ("fixed", "adaptive"):
                    self.assertEqual(record[key], actual[key])
                for key in ("wins", "dead"):
                    self.assertEqual(record[key], str(actual[key]))
                if index[0] == "prior":
                    self.assertEqual(record["pooled"], actual["fixed"] is not None)
                at = actual["adaptive"]
                if at is None:
                    # The solver's state cache takes the minimum across all
                    # affordable paths, including paths shorter than 60.
                    at = solve(raw, dict(case, limit=60))["adaptive"]
                    if at is not None:
                        self.assertGreater(at, case["limit"])
                if at is None:
                    self.assertEqual(record["threshold"], "no-through-60")
                    continue
                self.assertEqual(record["threshold"], at)
                self.assertEqual(solve(raw, dict(case, limit=at))["adaptive"], at)
                if at > 0:
                    self.assertIsNone(solve(raw, dict(case, limit=at - 1))["adaptive"])

    def test_new_pool_gates_and_all_outcomes(self):
        for index, (raw, record) in enumerate(self.new):
            with self.subTest(contract=index):
                moves, cap = enabled(raw)
                case = base(raw)
                words = set()
                feasible = []
                trials = record["trials"]
                self.assertEqual(record["proposed"], len(trials))
                self.assertEqual(record["eligible"], sum(not r["cheap"] for r in trials))
                self.assertEqual(len({r["id"] for r in trials}), len(trials))
                for trial in trials:
                    word = trial["word"]
                    self.assertTrue(all(0 <= i < len(moves) for i in word))
                    words.add(tuple(word))
                    self.assertEqual(trial["cheap"], necessary(moves, word, case))
                    success = passes(moves, word, cap, case)
                    self.assertEqual(trial["pass"], None if trial["cheap"] else success)
                    if success:
                        self.assertFalse(trial["cheap"])
                        feasible.append(sum(moves[i]["cost"] for i in word))
                self.assertEqual(record["pool"], min(feasible, default=None))
                # Include all words through depth three, and all feasible
                # four-action extensions, even when the pool contains decoys.
                for length in range(5):
                    for word in product(range(len(moves)), repeat=length):
                        if length < 4 or passes(moves, word, cap, case):
                            self.assertIn(word, words)

    def test_all_representatives_and_admissions(self):
        for index, raw, case, record in self.scenarios():
            with self.subTest(case=index):
                rows, ranks = enumerate_methods(raw, case)
                wins = sum(r["count"] for r in rows)
                self.assertEqual(str(wins), record["wins"])
                self.assertEqual(len(rows), record["methods"])
                admitted = {x["id"]: x for x in record["admissions"]}
                self.assertEqual(len(admitted), len(record["admissions"]))
                self.assertEqual(set(admitted), set(ranks))
                for r in rows:
                    if r["id"] not in ranks:
                        continue
                    entry = admitted[r["id"]]
                    _, novelty, score = ranks[r["id"]]
                    self.assertEqual(entry["signature"], r["signature"])
                    self.assertEqual(entry["word"], r["word"])
                    self.assertEqual(entry["count"], str(r["count"]))
                    self.assertEqual(entry["belowTenth"], 10 * r["count"] < wins)
                    self.assertAlmostEqual(entry["validity"], sum(r["validation"]) / 12)
                    self.assertAlmostEqual(entry["novelty"], novelty)
                    self.assertAlmostEqual(entry["score"], score)


if __name__ == "__main__":
    unittest.main()
