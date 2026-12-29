"""Independent enumeration of the flow experiment. All fixtures are development data."""
import json
import math
import sys
import unittest
from collections import Counter
from fractions import Fraction
from itertools import product
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from node_runner import run_node

ROOT = Path(__file__).resolve().parents[1]
DEPTH = 3
THRESHOLD = 0.8
SUBMISSIONS = [[1, 1, 1], [3, 1], [4, 4], [3, 3], [3, 1]]


def dispatch():
    # Three resources and two fundamentally different supply routes. A forbidden
    # shortcut would dominate if the solver took the author's opinion seriously.
    def move(name, cost, take, *give, off=False):
        return {"name": name, "cost": cost, "take": take, "give": list(give), "off": off}

    return {"goal": "Dispatch three bundles. Our supervisor favors the shortcut.",
                "unit": "work shifts", "limit": 7, "readCost": 2,
                "stocks": [{"name": "Loose envelopes", "cap": 6, "start": 4, "min": 0},
                        {"name": "Ready cartons", "cap": 4, "start": 2, "min": 0},
                        {"name": "Sent bundles", "cap": 5, "start": 0, "min": 3}],
                "actions": [
                    move("Pack by hand", 2, [1, 0, 0], [0, 0, 1]),
                    move("Shortcut everyone approves", 1, [0, 0, 0], [0, 0, 3], off=True),
                    move("Packing machine", 3, [2, 0, 0], [0, 0, 2], [0, 0, 3]),
                    move("Send carton pair", 3, [0, 1, 0], [0, 0, 2]),
                    move("Unpack carton", 1, [0, 1, 0], [3, 0, 0]),
                    move("Sort loose envelopes", 1, [2, 0, 0], [0, 1, 0]),
                ]}


def cases():
    return [{"start": [a, b, c], "min": [0, 0, count], "limit": budget}
            for a, b, c, count, budget in [
                (2, 2, 0, 3, 6), (3, 0, 0, 3, 6), (3, 1, 0, 4, 5),
                (5, 3, 1, 4, 8), (1, 2, 1, 4, 8), (6, 0, 1, 4, 7),
                (0, 2, 1, 4, 6), (0, 3, 0, 4, 9),
            ]]


def run_js(script, record):
    source = 'const f=require("./flow-loop.js"), data=JSON.parse(require("fs").readFileSync(0,"utf8"));\n'
    result = run_node(["-e", source + script], cwd=ROOT, stdin_data=json.dumps(record),
                            text=True, encoding="utf-8", capture_output=True, timeout=60, check=False)
    if result.returncode:
        raise AssertionError(result.stderr)
    return json.loads(result.stdout)


def passes(moves, word, cap, case):
    """Universal quantification over outcome assignments, without preimage pruning."""
    sequence = [moves[i] for i in word]
    if sum(m["cost"] for m in sequence) > case["limit"]:
        return False
    for realization in product(*(m["give"] for m in sequence)):
        balance = case["start"][:]
        for step, effect in zip(sequence, realization, strict=True):
            for j in range(len(cap)):
                balance[j] -= step["take"][j]
                if balance[j] < 0:
                    return False
                balance[j] += effect[j]
                if balance[j] > cap[j]:
                    return False
        if any(x < need for x, need in zip(balance, case["min"], strict=True)):
            return False
    return True


def directions(moves, word):
    signature = set()
    for i in word:
        move = moves[i]
        for outcome in move["give"]:
            delta = [a - b for a, b in zip(outcome, move["take"], strict=True)]
            divisor = math.gcd(*delta)
            if divisor:
                signature.add(",".join(str(x // divisor) for x in delta))
    return sorted(signature or {"stop"})


def necessary(moves, word, case):
    """Find the most generous final stock for each resource ignoring intermediate limits."""
    sequence = [moves[i] for i in word]
    if sum(m["cost"] for m in sequence) > case["limit"]:
        return "budget"
    for j, need in enumerate(case["min"]):
        total = case["start"][j] - sum(m["take"][j] for m in sequence)
        if all(total + sum(delta[j] for delta in realization) < need
               for realization in product(*(m["give"] for m in sequence))):
            return "supply"
    return ""


def similarity(x, y):
    """Center the two lists directly rather than using binary contingency counts."""
    n = len(x)
    a = [n * k - sum(x) for k in x]
    b = [n * k - sum(y) for k in y]

    def dot(u, v):
        return sum(i*j for i, j in zip(u, v, strict=True))

    product_norms = dot(a, a) * dot(b, b)
    if product_norms:
        return abs(dot(a, b)) / math.sqrt(product_norms)
    return abs(sum(1 if i == j else -1 for i, j in zip(x, y, strict=True))) / n


def reselect(eligible, previous, threshold):
    """Recompute diversity penalties after accepting each survivor."""
    archive = list(previous)
    ranks = {}
    decisions = {}
    active = {}
    for row in eligible:
        key = row["id"]
        if not row["pass"]:
            decisions[key] = "failed-base"
        elif not any(row["validation"]):
            decisions[key] = "failed-validation"
        else:
            active[key] = row
    while active:
        available = []
        for key, row in list(active.items()):
            signature, vector = set(row["signature"]), row["vector"]
            novelty = 1 - max((similarity(vector, prior["vector"]) for prior in archive), default=0)
            if any(signature.intersection(prior["signature"]) for prior in archive):
                decisions[key] = "mechanism"
            elif any(vector == prior["vector"] for prior in archive):
                decisions[key] = "duplicate"
            elif 1 - novelty > threshold:
                decisions[key] = "correlated"
            else:
                validity = Fraction(sum(row["validation"]), len(row["validation"]))
                available.append((-float(validity)*novelty, -validity, key, novelty))
                continue
            del active[key]
        if not available:
            break
        neg_score, _, winner, novelty = min(available)
        ranks[winner] = (len(ranks)+1, novelty, -neg_score)
        decisions[winner] = "accepted"
        archive.append(active.pop(winner))
    return decisions, ranks, archive


def normalized(move):
    return (move["cost"], tuple(move["take"]), tuple(sorted(tuple(g) for g in move["give"])))


def experiment(raw, validation, submissions=None):
    if submissions is None:
        submissions = SUBMISSIONS
    script = """
        (async()=>{
            const settings={depth:data.depth, threshold:data.threshold, submissions:data.submissions};
            let last;
            for (const cases of data.validation) {
                const frozen=last?await f.freeze(data.raw,settings,last):await f.freeze(data.raw,settings);
                last=await f.finish(frozen,cases);
            }
            console.log(JSON.stringify(last.rounds));
        })().catch(error=>{console.error(error);process.exitCode=1});
    """
    return run_js(script, {"raw": raw, "depth": DEPTH, "threshold": THRESHOLD,
                               "submissions": submissions, "validation": validation})


class FlowReplay(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.raw = dispatch()
        cls.validation = [
            cases(),
            [{"start": [5, 1, 0], "min": [0, 0, 3], "limit": 9},
             {"start": [4, 3, 0], "min": [0, 0, 3], "limit": 6},
             {"start": [3, 2, 2], "min": [0, 0, 4], "limit": 7}],
        ]
        cls.rounds = experiment(cls.raw, cls.validation)

    def test_anonymous_problem_and_every_word(self):
        for r in self.rounds:
            d = r["d"]
            self.assertEqual(set(d), {"cap", "moves", "base"})
            self.assertEqual(d["cap"], [6, 4, 5])
            self.assertEqual(d["base"], {"start": [4, 2, 0], "min": [0, 0, 3], "limit": 7})
            moves = d["moves"]
            self.assertTrue(all(set(m) == {"cost", "take", "give"} for m in moves))
            self.assertCountEqual([normalized(m) for m in moves],
                                  [normalized(m) for m in self.raw["actions"] if not m["off"]])
            counts = Counter(tuple(row["word"]) for row in r["rows"])
            required = Counter()
            for length in range(DEPTH + 2):
                for word in product(range(len(moves)), repeat=length):
                    if length <= DEPTH or passes(moves, word, d["cap"], d["base"]):
                        required[word] += 1
            # Every extra submitted copy, including duplicates, requires a row.
            ids = [normalized(m) for m in moves]
            for plan in SUBMISSIONS:
                required[tuple(ids.index(normalized(self.raw["actions"][j-1])) for j in plan)] += 1
            self.assertFalse(required - counts)
            self.assertGreater(sum(counts.values()), sum(required.values()))

    def test_per_proposal_execution(self):
        for r, validation in zip(self.rounds, self.validation, strict=True):
            d = r["d"]
            self.assertEqual(r["validation"], validation)
            self.assertNotIn(d["base"], validation)
            self.assertFalse(any(case in r["probes"] for case in validation))
            self.assertTrue(r["probes"])
            self.assertEqual(len({row["id"] for row in r["rows"]}), len(r["rows"]))
            attempted, failed = 0, 0
            for row in r["rows"]:
                word = row["word"]
                with self.subTest(word=word, id=row["id"]):
                    self.assertEqual(row["signature"], directions(d["moves"], word))
                    self.assertEqual(row["cheap"], necessary(d["moves"], word, d["base"]))
                    base_ok = passes(d["moves"], word, d["cap"], d["base"])
                    if row["cheap"]:
                        self.assertFalse(base_ok)
                        self.assertEqual(row["decision"], "ineligible")
                        for k in ("vector", "validation", "pass", "rank", "score"):
                            self.assertIsNone(row.get(k))
                        continue
                    attempted += 1
                    failed += not base_ok
                    self.assertIs(row["pass"], base_ok)
                    for key, suite in (("vector", r["probes"]), ("validation", validation)):
                        truth = [int(passes(d["moves"], word, d["cap"], c)) for c in suite]
                        self.assertEqual(row[key], truth)
                    self.assertAlmostEqual(row["validity"], sum(row["validation"]) / len(validation))
            self.assertGreater(attempted, 1)
            self.assertGreater(failed, 0)

    def test_every_score_decision_and_prior_admission(self):
        previous = []
        self.assertEqual(len(self.rounds), 2)
        self.assertEqual(self.rounds[0]["probes"], self.rounds[1]["probes"])
        for number, r in enumerate(self.rounds):
            eligible = [row for row in r["rows"] if not row["cheap"]]
            decisions, ranks, previous = reselect(eligible, previous, THRESHOLD)
            if number == 0:
                self.assertGreaterEqual(len(ranks), 2)
            self.assertIn("mechanism", decisions.values())
            for row in eligible:
                key = row["id"]
                with self.subTest(number=number, id=key):
                    self.assertEqual(row["decision"], decisions[key])
                    if key in ranks:
                        rank, novelty, score = ranks[key]
                        self.assertEqual(row["rank"], rank)
                        self.assertAlmostEqual(row["score"], score)
                        self.assertAlmostEqual(row["novelty"], novelty)
                    else:
                        self.assertIsNone(row.get("rank"))

    def test_authority_and_preference_language_cannot_change_the_trials(self):
        other = dispatch()
        other["goal"] = "I strongly disagree with every proposed shortcut."
        other["unit"] = "ticks"
        for prefix, fields in (("Resource", "stocks"), ("Never use step", "actions")):
            for i, row in enumerate(other[fields]):
                row["name"] = f"{prefix} {i}"
        changed, = experiment(other, [cases()])
        source = self.rounds[0]
        self.assertEqual(changed["d"], source["d"])
        self.assertEqual(changed["probes"], source["probes"])
        keys = ("word", "signature", "cheap", "pass", "vector", "validation",
                "validity", "decision", "rank", "score")
        self.assertEqual([{k:r.get(k) for k in keys} for r in source["rows"]],
                         [{k:r.get(k) for k in keys} for r in changed["rows"]])


if __name__ == "__main__":
    unittest.main()
