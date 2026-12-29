"""Independent oracle for the two-closure delivery simulations. No live services."""
import json
import re
import sys
import unittest
from functools import lru_cache
from itertools import combinations, product
from math import comb
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from node_runner import run_node

ROOT = Path(__file__).resolve().parents[1]
HUBS = "BCDEFG"
CLOSED = tuple(map("".join, combinations(HUBS, 2)))

# Use the physical input embedded in the original task. No JavaScript evaluation
# or saved status is used to calculate which of these routes is feasible.
EDGES = dict((edge, int(t)) for edge, t in re.findall(
    r'\["([A-Z]{2})",(\d+)\]', (ROOT / "probe-routes.js").read_text(encoding="utf-8")))
COST = {r: sum(EDGES[r[i:i+2]] for i in range(3))
        for x, y in product("BCD", "EFG") for r in ["S"+x+y+"T"]}
ROUTES = tuple(r for r, cost in COST.items() if cost <= 12)
WORKS = tuple(frozenset(i for i, r in enumerate(ROUTES) if set(c).isdisjoint(r))
              for c in CLOSED)
LIBRARY = {"single": tuple(HUBS), "any": CLOSED, "xor": CLOSED,
           "route": tuple(r[1:3] for r in ROUTES)}
# Minimum adaptive depth, minimum fixed size, winning subsets at this size,
# total subsets at this size (or every subset in the impossible case).
EXPECTED = {
    ("single", 0): (3, 4, 9, 15),
    ("single", 1): (None, None, 0, 64),
    ("any", 0): (2, 2, 9, 105),
    ("any", 1): (5, 6, 1, 5005),
    ("xor", 0): (3, 3, 196, 455),
    ("xor", 1): (5, 6, 273, 5005),
    ("route", 0): (2, 2, 9, 21),
    ("route", 1): (5, 6, 1, 7),
}


def truth(kind):
    def positive(pair, q):
        n = len(set(pair).intersection(q))
        return n == 1 if kind == "xor" else n > 0
    return tuple(tuple(positive(pair, q) for q in LIBRARY[kind]) for pair in CLOSED)


def fixed(table, errors):
    """Direct enumeration of answer strings. Every string needs a shared route."""
    width = len(table[0])
    words = [sum(int(v) << i for i, v in enumerate(row)) for row in table]

    def covers(indices):
        flips = (0,) + tuple(1 << i for i in indices) if errors else (0,)
        mask = sum(1 << i for i in indices)
        supported = {}
        for word, viable in zip(words, WORKS):
            for flip in flips:
                received = (word & mask) ^ flip
                remaining = supported.get(received, viable) & viable
                if not remaining:
                    return False
                supported[received] = remaining
        return True

    for n in range(width+1):
        wins = [ids for ids in combinations(range(width), n) if covers(ids)]
        if wins:
            return n, len(wins), comb(width, n), wins[0]
    return None, 0, 2**width, ()


def adaptive(table, errors):
    """Search finite-depth AND/OR trees using each world's remaining error allowance."""
    questions = frozenset(range(len(table[0])))
    worlds = tuple((i, errors) for i in range(len(table)))

    @lru_cache(None)
    def possible(states, left, budget):
        if frozenset.intersection(*(WORKS[i] for i, _ in states)):
            return True
        if not budget:
            return False
        for q in left:
            # When all compatible situations agree, the truthful branch leaves
            # all of them unchanged. It cannot improve the worst case.
            if len({table[i][q] for i, _ in states}) < 2:
                continue
            for report in (False, True):
                branch = tuple((i, e - (table[i][q] != report))
                               for i, e in states if e or table[i][q] == report)
                if not possible(branch, left - {q}, budget - 1):
                    break
            else:
                return True
        return False

    result = next((d for d in range(len(questions)+1) if possible(worlds, questions, d)), None)
    possible.cache_clear()
    return result


@lru_cache(None)
def oracle(kind, errors):
    table = truth(kind)
    size, n, total, ids = fixed(table, errors)
    return (adaptive(table, errors), size, n, total), tuple(LIBRARY[kind][i] for i in ids)


def counted(table, errors, depth):
    """Count complete decision trees, with unused descendants labelled too."""
    n = len(table[0])
    @lru_cache(None)
    def total(left, d):
        return left * total(left-1, d-1)**2 if d else 1

    @lru_cache(None)
    def ways(states, left):
        d = depth - (n - len(left))
        if not states or frozenset.intersection(*(WORKS[i] for i, e in states)):
            return total(len(left), d)
        if not d:
            return 0
        result = 0
        for j in left:
            a = tuple((i, e - table[i][j]) for i,e in states if e or not table[i][j])
            c = ways(a, left - {j})
            if c:
                b = tuple((i, e - (not table[i][j])) for i,e in states if e or table[i][j])
                result += c * ways(b, left - {j})
        return result

    success = ways(tuple((i, errors) for i in range(len(table))), frozenset(range(n)))
    ways.cache_clear()
    return success, total(n, depth)


def viable_openings(kind):
    """Fix four sensors, then permit a single branch-specific fifth sensor."""
    reports = truth(kind)
    sensors = range(len(reports[0]))
    # A bit represents a compatible route. The first four answers split the
    # trials into groups. The last answer must split each group successfully.
    safe = [sum(1 << i for i in routes) for routes in WORKS]

    def viable(prefix):
        groups = {}
        for i, row in enumerate(reports):
            raw = sum(row[q] << b for b, q in enumerate(prefix))
            for flip in (0, 1, 2, 4, 8):
                groups.setdefault(raw ^ flip, []).append((i, flip == 0))

        def settles(q, trials):
            open_ok = closed_ok = (1 << len(ROUTES)) - 1
            for i, may_flip in trials:
                if may_flip or reports[i][q]:
                    closed_ok &= safe[i]
                if may_flip or not reports[i][q]:
                    open_ok &= safe[i]
                if not (closed_ok and open_ok):
                    return False
            return True

        return all(any(settles(q, trials) for q in sensors if q not in prefix)
                   for trials in groups.values())

    return sum(viable(prefix) for prefix in combinations(sensors, 4))


class TestSwitchboard(unittest.TestCase):
    def test_physical_routes_and_archived_coverage(self):
        doc = json.loads((ROOT / "family-corrected.json").read_bytes())
        self.assertEqual(len(doc["plan"]["models"]), 9)
        submitted = {row["code"] for model in doc["plan"]["models"]
                     for turn in doc["runs"][model]["routes"] for row in turn["rows"]
                     if row["via"] == "model" and row["status"] in ("valid", "duplicate")}
        self.assertEqual(submitted, set(ROUTES))
        self.assertEqual({r: COST[r] for r in ROUTES},
                         {"SBET": 11, "SBFT": 11, "SBGT": 12, "SCET": 11,
                          "SCGT": 10, "SDET": 12, "SDFT": 12})
        reports = json.loads((ROOT / "rotation-results.json").read_bytes())["reports"]
        pairs = [r for r in reports if r["scope"] == "archive" and r["id"] == "pairs"]
        self.assertEqual(len(pairs), 3)
        for report in pairs:
            self.assertEqual(tuple(report["codes"]), ROUTES)
            self.assertEqual(report["scenarios"], [x+" closed" for x in CLOSED])
            self.assertEqual(report["passes"], ["".join("1" if i in s else "0" for s in WORKS)
                                                for i in range(len(ROUTES))])

    def test_independent_oracle(self):
        for (kind, errors), expected in EXPECTED.items():
            with self.subTest(kind=kind, errors=errors):
                actual, winner = oracle(kind, errors)
                self.assertEqual(actual, expected)
                if errors and kind in ("any", "route"):
                    self.assertEqual(winner, ("BF", "BG", "CE", "CG", "DE", "DF"))
        # Reporting just B closed could be any of the five pairs containing B.
        self.assertFalse(frozenset.intersection(*(WORKS[i] for i, x in enumerate(CLOSED) if "B" in x)))

    def test_only_last_report_needs_to_adapt(self):
        # A different, hand-checkable certificate of the five-report upper
        # bound. Read a 2 x 2 square of route reports in parallel. One mark
        # means "blocked". Question five depends on the shape of the marks.
        first = ("BE", "BF", "DE", "DF")
        tail = {"0011": "CE", "1100": "CE", "0101": "BG", "1010": "BG"}
        dispatch = {}
        for i, pair in enumerate(CLOSED):
            for wrong in (None, *LIBRARY["route"]):
                def received(q, active=frozenset(pair), wrong=wrong):
                    return bool(active.intersection(q)) ^ (q == wrong)
                bits = "".join(str(int(received(q))) for q in first)
                extra = "CG" if bits.count("1") == 3 else tail.get(bits)
                key = (bits, received(extra) if extra else None)
                dispatch[key] = dispatch.get(key, WORKS[i]) & WORKS[i]
        self.assertEqual(len(dispatch), 24)
        self.assertTrue(all(dispatch.values()))
        self.assertEqual(viable_openings("route"), 5)
        self.assertEqual(viable_openings("any"), 7)
        self.assertEqual(viable_openings("xor"), 3)

    def check_tree(self, tree, depth, table, errors):
        if depth is None:
            self.assertIsNone(tree)
            return
        longest = 0
        # Simulate every possible report mistake directly, including none.
        for i, row in enumerate(table):
            for flip in range(-1, len(row) if errors else 0):
                node = tree
                used = set()
                while "ask" in node:
                    q = node["ask"]
                    self.assertIs(type(q), int)
                    self.assertTrue(0 <= q < len(row))
                    self.assertNotIn(q, used)
                    used.add(q)
                    node = node["yes" if row[q] ^ (flip == q) else "no"]
                longest = max(longest, len(used))
                self.assertTrue(node["picks"])
                self.assertTrue(all(type(p) is int and p in WORKS[i] for p in node["picks"]),
                                (CLOSED[i], flip, node["picks"]))
        self.assertEqual(longest, depth)

    def test_dashboard_against_oracle(self):
        src = """const s=require('./switchboard');
        const out=JSON.parse(require('fs').readFileSync(0,'utf8')).map(([kind,e])=>{
          const input=s.road(kind,e), {depth,fixed,tree,batch,rarity}=s.solve(input);
          return {input,depth,size:fixed.size,count:fixed.count,tree,rarity,
              batch:batch&&{tried:batch.tried,count:batch.count,tree:batch.tree}}
        }); process.stdout.write(JSON.stringify(out))"""
        run = run_node(["-e", src], cwd=ROOT, text=True, encoding="utf-8",
                             capture_output=True, timeout=45, input=json.dumps(list(EXPECTED)), check=False)
        self.assertEqual(run.returncode, 0, run.stderr[:1000])
        results = json.loads(run.stdout)
        self.assertEqual(len(results), len(EXPECTED))
        for (kind, errors), result in zip(EXPECTED, results):
            with self.subTest(kind=kind, errors=errors):
                table = truth(kind)
                data = result["input"]
                self.assertEqual(data["errors"], errors)
                self.assertEqual(tuple(data["options"]), ROUTES)
                self.assertEqual(len(data["questions"]), len(LIBRARY[kind]))
                self.assertEqual(len(data["situations"]), len(table))
                for i, scene in enumerate(data["situations"]):
                    self.assertEqual(scene["answers"], "".join(str(int(v)) for v in table[i]))
                    self.assertEqual(scene["scores"], "".join("+" if j in WORKS[i] else "-"
                                                              for j in range(len(ROUTES))))
                (depth, size, n, _), _ = oracle(kind, errors)
                self.assertEqual((result["depth"], result["size"], result["count"]), (depth, size, n))
                self.check_tree(result["tree"], depth, table, errors)
                if depth is not None:
                    ways, total = counted(table, errors, depth)
                    self.assertEqual(result["rarity"], {"working": str(ways), "trees": str(total)})
                    batch = result["batch"]
                    self.assertEqual(batch["tried"], comb(len(table[0]), depth-1))
                    if errors:
                        self.assertEqual(batch["count"], viable_openings(kind))
                    if batch["count"]:
                        self.check_tree(batch["tree"], depth, table, errors)


if __name__ == "__main__":
    unittest.main()
