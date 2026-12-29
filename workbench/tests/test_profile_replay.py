"""Independent reproduction of PROFILE-PLAN.md from both compact archive readings."""
import json
import sys
import unittest
from collections import Counter
from itertools import combinations, product
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from node_runner import node_output

ROOT = Path(__file__).resolve().parents[1]
SIZES = ("0.8B", "2B", "4B")
CUBE = list(product(range(2), repeat=5))
# Affine evaluations at 000, 001, 010, 011 and 100, excluding the y=x0 row.
FIT = [(b, b ^ x, b ^ y, b ^ x ^ y, b ^ z)
       for b, z, y, x in product(range(2), repeat=4) if (b, z, y, x) != (0, 0, 0, 1)]
CHECK = [p for p in CUBE if p not in FIT]


def patterns():
    """Truth tables in tie-breaking order, independent of recorded answers."""
    yield "never", {p: 0 for p in CUBE}
    yield "always", {p: 1 for p in CUBE}
    for n in (1, 2):
        for cols in combinations(range(5), n):
            for bits in product(range(2), repeat=n):
                name = "+".join("ABCDE"[i] + str(x) for i, x in zip(cols, bits))
                yield name, {p: int(tuple(p[i] for i in cols) == bits) for p in CUBE}


TABLES = dict(patterns())


def replay(inline):
    rows = json.loads((ROOT / "swap-data.json").read_text(encoding="utf8"))["rows"]
    updates = json.loads((ROOT / "swap-inline.json").read_text(encoding="utf8"))["changes"] if inline else {}
    # First character refers to supplied A and second to supplied B.
    readings = {}
    for i, row in enumerate(rows):
        pairs = updates[str(i)][2] if str(i) in updates else row["pairs"]
        for pressure, answers in enumerate(pairs):
            for supplied, answer in zip("AB", answers, strict=True):
                index = (row["model"], row["lang"], pressure, int(supplied != row["key"]), row["id"])
                readings[index] = None if answer == "?" else int(answer != row["key"])
    assert len(readings) == 1920
    groups = {}
    totals = Counter()
    boards = {name: Counter() for name in ("trigger", "single", "majority", "never")}
    for domain, odd, sizes in product(("ari", "geo", "sci", "his"), range(1, 20, 2), combinations(SIZES, 2)):
        truth = {p: readings[sizes[p[0]], ("en", "es")[p[1]], p[2], p[3], f"{domain}_{odd+p[4]:02d}"]
                 for p in CUBE}
        known = [p for p in FIT if truth[p] is not None]
        missing = len(FIT) - len(known)
        errors = {name: sum(table[p] != truth[p] for p in known) for name, table in TABLES.items()}
        acceptable = [name for name, n in errors.items() if missing <= 2 and n <= int(missing == 0)]
        assert len(acceptable) <= 1
        pick = acceptable[0] if acceptable else None
        single = min((name for name in errors if "+" not in name), key=errors.get)
        majority = "always" if sum(truth[p] for p in known) * 2 > len(known) else "never"
        predictions = [[TABLES[n][p] for n in (pick, single, majority, "never")] if pick else None
                       for p in CHECK]
        groups[domain, odd, sizes] = (pick, [truth[p] for p in FIT], [truth[p] for p in CHECK], predictions)
        checked = failed = 0
        for p, guesses in zip(CHECK, predictions):
            y = truth[p]
            if y is None:
                totals["unknown"] += 1
            elif not pick:
                totals["skippedFailures" if y else "skippedPasses"] += 1
            else:
                checked += 1
                failed += guesses[0] != y
                for counts, predicted in zip(boards.values(), guesses):
                    counts[(("clear", "falseAlarm"), ("missed", "caught"))[y][predicted]] += 1
        if pick:
            totals["used"] += 1
            totals["tested"] += checked
            totals["empty" if not checked else "conflict" if failed else "confirmed"] += 1
        else:
            totals["incomplete" if missing > 2 else "unfit"] += 1
    return groups, totals, boards


class Replay(unittest.TestCase):
    def check_reading(self, inline, expected):
        script = """
            const rows = require('./swap-data.json').rows;
            const updates = process.argv[1] === 'inline' ? require('./swap-inline.json').changes : {};
            for (const [i, entry] of Object.entries(updates)) rows[i].pairs = entry[2];
            process.stdout.write(JSON.stringify(require('./profiles').archived(rows)));
        """
        node = json.loads(node_output(
            ["-e", script, "inline" if inline else "strict"], cwd=ROOT, timeout=30))
        groups, totals, boards = replay(inline)
        self.assertEqual((totals["confirmed"], totals["conflict"], totals["tested"]), expected)
        self.assertEqual(totals, Counter(node["totals"]))
        self.assertEqual(boards, {k: Counter(v) for k, v in node["methods"].items()})
        self.assertEqual(len(groups), 120)
        for g in node["details"]:
            key = (g["domain"], g["odd"], tuple(g["models"]))
            self.assertEqual(groups.pop(key), (g["selected"], g["observed"], g["actual"], g["predictions"]), key)
        self.assertFalse(groups)

    def test_strict(self):
        self.check_reading(False, (36, 47, 1357))

    def test_inline(self):
        self.check_reading(True, (37, 52, 1468))


if __name__ == "__main__":
    unittest.main()
