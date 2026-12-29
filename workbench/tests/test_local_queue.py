"""Independent two-counter scheduling oracle and information checks."""
import json
import sys
import unittest
from collections import Counter
from fractions import Fraction
from functools import lru_cache
from itertools import product
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from node_runner import run_node

ROOT = Path(__file__).resolve().parents[1]
SIZES = (4, 6, 8, 10)
BANDS = {"12a": (2, 3), "12b": (4, 7), "12c": (1, 2),
         "12d": (4, 9), "12e": (2, 5)}


def twelve_band(ratio):
    if ratio <= Fraction(3, 2):
        return "12a"
    if ratio < 2:
        return "12b"
    if ratio == 2:
        return "12c"
    if ratio < Fraction(5, 2):
        return "12d"
    return "12e"


def assignments(n):
    for parts in product("SL", repeat=n):
        yield "".join(parts)


def representatives(n):
    # Every next-free time and every split load is i*s + j*l, i+j <= n.
    # Two loads can exchange order only when l/s = a/b, 1 <= b < a <= n.
    # Ties and every open interval (including the unbounded one) are tested.
    cuts = sorted({Fraction(a, b) for a in range(2, n + 1) for b in range(1, a)})
    lo = Fraction(1)
    for hi in cuts:
        yield (lo + hi) / 2
        yield hi
        lo = hi
    yield lo + 1


@lru_cache(None)
def optimum(n, longs, s, l):
    # Full-information lower bound. For each split of both classes between
    # counters, put the longest job on each occupied counter last. Removing it
    # leaves the smallest possible final start on that counter. An observed
    # order attaining the bound proves feasibility under first-free dispatch.
    def load(short_count, long_count):
        if long_count:
            return short_count * s + (long_count - 1) * l
        return max(short_count - 1, 0) * s

    shorts = n - longs
    return min(max(load(a, b), load(shorts - a, longs - b))
               for a in range(shorts + 1) for b in range(longs + 1))


def last_start(sequence, s, l):
    free = [0, 0]
    for job in sequence:
        counter = int(free[0] > free[1])
        start = free[counter]
        free[counter] += s if job == "S" else l
    return start


class TestLocalQueue(unittest.TestCase):
    def test_ten_jobs_need_timing_information(self):
        # Every labeled order induces one of these 252 binary strings.
        pairs = Counter((last_start(w, 3, 5), last_start(w, 3, 7))
                        for w in assignments(10) if w.count("L") == 5)
        self.assertEqual(sum(pairs.values()), 252)
        self.assertEqual((optimum(10, 5, 3, 5), optimum(10, 5, 3, 7)), (15, 19))
        self.assertEqual(sum(v for (a, _), v in pairs.items() if a == 15), 2)
        self.assertEqual(sum(v for (_, b), v in pairs.items() if b == 19), 30)
        self.assertNotIn((15, 19), pairs)

    def test_twelve_jobs_break_the_single_timing_cut(self):
        # Both long durations exceed twice the short duration. Even a dispatcher
        # knowing all labels needs another distinction before choosing the order.
        pairs = Counter((last_start(w, 3, 7), last_start(w, 3, 15))
                        for w in assignments(12) if w.count("L") == 5)
        self.assertEqual(sum(pairs.values()), 792)
        self.assertEqual((optimum(12, 5, 3, 7), optimum(12, 5, 3, 15)), (21, 33))
        self.assertEqual(sum(v for (a, _), v in pairs.items() if a == 21), 2)
        self.assertEqual(sum(v for (_, b), v in pairs.items() if b == 33), 42)
        self.assertNotIn((21, 33), pairs)

    def test_all_orders_and_local_information(self):
        cases = [(world, wide) for n in SIZES for world in assignments(n)
                 for wide in (False, True)]
        script = """
          const {order} = require('./local-queue.js');
          const cases = JSON.parse(require('node:fs').readFileSync(0,'utf8'));
          process.stdout.write(JSON.stringify(cases.map(([world,wide])=>{
            const {code,left,right}=order(world,wide);
            return {code,left,right};
          })));
        """
        result = run_node(["-e", script], cwd=ROOT, stdin_data=json.dumps(cases),
                                text=True, capture_output=True, check=True, timeout=30)
        rows = json.loads(result.stdout)
        self.assertEqual(len(rows), len(cases))
        fractions = {n: tuple(representatives(n)) for n in SIZES}
        self.assertEqual([len(fractions[n]) for n in SIZES], [11, 23, 43, 63])
        weaves, helpers, classes = {}, {}, {}
        checked = 0
        for (world, wide), row in zip(cases, rows):
            n, half = len(world), len(world) // 2
            halves = (world[:half], world[half:])
            reports = tuple(int(h.count("L") >= 2) for h in halves)
            self.assertEqual((row["left"], row["right"]), reports, world)
            order = [ord(c) - ord("A") for c in row["code"]]
            self.assertEqual(sorted(order), list(range(n)), (world, row))
            # At sizes below 10 the timing bit must not even affect tie breaking.
            public = (n, reports, wide if n == 10 else None)
            weave = tuple(i // half for i in order)
            self.assertEqual(weaves.setdefault(public, weave), weave, (world, row))
            for side, local in enumerate(halves):
                indices = tuple(i % half for i in order if i // half == side)
                key = (public, side, local)
                self.assertEqual(helpers.setdefault(key, indices), indices, (world, row))
                chosen = "".join(local[i] for i in indices)
                by_count = (public, side, local.count("L"))
                self.assertEqual(classes.setdefault(by_count, chosen), chosen, (world, row))

            sequence = "".join(world[i] for i in order)
            for r in fractions[n]:
                if wide != (r > 2):
                    continue
                s, l = r.denominator, r.numerator
                actual = last_start(sequence, s, l)
                self.assertEqual(actual, optimum(n, world.count("L"), s, l), (world, row, s, l))
                checked += 1
        self.assertEqual(checked, 16 * 11 + 64 * 23 + 256 * 43 + 1024 * 63)

    def test_twelve_local_reports_and_all_durations(self):
        worlds = list(assignments(12))
        ratios = list(representatives(12))
        self.assertEqual(len(ratios), 91)
        # Ask the production path for a single order per world and public band.
        # Use its class and identity choices, never its timing or optimality score.
        script = """
          const L = require('./local-queue.js');
          const [times,worlds,cuts] = JSON.parse(require('node:fs').readFileSync(0,'utf8'));
          const rows = times.map(([short,long])=>worlds.map(world=>
            L.analyze({world,short,long}).plan));
          process.stdout.write(JSON.stringify([rows,cuts.map(([s,l])=>L.band(12,s,l))]));
        """
        data = [list(BANDS.values()), worlds, [(r.denominator, r.numerator) for r in ratios]]
        result = run_node(["-e", script], cwd=ROOT, stdin_data=json.dumps(data),
                                text=True, capture_output=True, check=True, timeout=60)
        rows, actual_bands = json.loads(result.stdout)
        self.assertEqual(actual_bands, [twelve_band(r) for r in ratios])
        self.assertEqual(len(rows), len(BANDS))
        queries = {}
        checked = 0
        for band, plans in zip(BANDS, rows):
            self.assertEqual(len(plans), 4096)
            times = [(r.denominator, r.numerator) for r in ratios if twelve_band(r) == band]
            weaves, helpers, classes, answers, asks = {}, {}, {}, {}, {}
            queries[band] = 0
            for world, plan in zip(worlds, plans):
                self.assertEqual(plan["band"], band)
                left, right = world[:6].count("L"), world[6:].count("L")
                report_a = int(left >= 2)
                report_b = int(right >= 3 if band == "12b" else
                               2 <= right < 6 if band == "12d" else right >= 2)
                pair = (report_a, report_b)
                self.assertEqual((plan["left"], plan["right"]), pair, (world, band))
                self.assertEqual(asks.setdefault(pair, plan["ask"]), plan["ask"])
                query = band in ("12b", "12d") and pair == (0, 0)
                self.assertEqual(plan["ask"], "A" if query else None)
                self.assertEqual(plan["extra"], int(left == 1) if query else None)
                if query:
                    queries[band] += 1
                    key = (pair, left)
                    self.assertEqual(answers.setdefault(key, plan["extra"]), plan["extra"])
                public = (pair, plan["ask"], plan["extra"])
                code = plan["code"]
                self.assertEqual(sorted(code), list("ABCDEFGHIJKL"))
                weave = "".join("A" if c <= "F" else "B" for c in code)
                self.assertEqual(weaves.setdefault(public, weave), weave, (world, band))
                self.assertEqual(weave, plan["path"])
                for side, local, ids in (("a", world[:6], "ABCDEF"), ("b", world[6:], "GHIJKL")):
                    local_code = "".join(c for c in code if c in ids)
                    key = (public, side, local)
                    self.assertEqual(helpers.setdefault(key, local_code), local_code)
                    chosen = "".join(local[ids.index(c)] for c in local_code)
                    by_count = (public, side, local.count("L"))
                    self.assertEqual(classes.setdefault(by_count, chosen), chosen)
                    self.assertEqual(plan[side], {"classes": chosen, "code": local_code})
                    for kind in "SL":
                        expected = "".join(c for c, v in zip(ids, local) if v == kind)
                        seen = "".join(c for c, v in zip(local_code, chosen) if v == kind)
                        self.assertEqual(seen, expected)
                sequence = "".join(world[ord(c) - ord("A")] for c in code)
                for s, l in times:
                    self.assertEqual(last_start(sequence, s, l), optimum(12, left + right, s, l),
                                     (world, code, s, l))
                    checked += 1
        self.assertEqual(queries, {"12a": 0, "12b": 154, "12c": 0, "12d": 56, "12e": 0})
        self.assertEqual(checked, 4096 * 91)


if __name__ == "__main__":
    unittest.main()
