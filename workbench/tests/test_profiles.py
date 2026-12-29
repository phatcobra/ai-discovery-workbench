"""Verify the pressure plans independently, including the minimum row counts."""
import json
import sys
import unittest
from fractions import Fraction
from itertools import combinations, permutations, product
from math import comb, factorial, perm
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from node_runner import run_node

ROOT = Path(__file__).resolve().parents[1]
WIDTHS = range(4, 9)


def signatures(rows):
    """One ordered outcome list for each allowed hypothesis, no deduplication."""
    yield (0,) * len(rows)
    yield (1,) * len(rows)
    for size in (1, 2):
        for cols in combinations(range(len(rows[0])), size):
            projected = [tuple(r[c] for c in cols) for r in rows]
            for values in product((0, 1), repeat=size):
                yield tuple(int(p == values) for p in projected)


def separation(rows):
    return min(sum(x != y for x, y in zip(a, b))
               for a, b in combinations(signatures(rows), 2))


def seven_row_halves():
    # With 14 rows, conditioning on the first column gives two halves of
    # seven (proof below). Each of the other four columns has seven ones.
    # In either half each level needs >=3 rows to differ from FALSE.
    # Relabel the other columns independently so each has 3 ones in
    # the first half and 3 zeros in the second. In a half the distance
    # between two columns must be 3 or 4. Their equal weights force 4,
    # so their 3-element minority sets intersect in exactly one row.
    triples = [frozenset(c) for c in combinations(range(7), 3)]
    halves = set()
    for family in combinations(triples, 4):
        if all(len(a & b) == 1 for a, b in combinations(family, 2)):
            for cols in permutations(family):
                # Remove only row order. Repeated rows remain admissible.
                halves.add(tuple(sorted(tuple(int(i in col) for col in cols)
                                        for i in range(7))))
    return halves


class MinimumRows(unittest.TestCase):
    def test_uniform_schedule_upper_bound(self):
        # Within the first column's seven-row half, the other seven
        # minority triples intersect pairwise once. Their 21 pairs
        # therefore partition the 21 row pairs. Count exact covers.
        pairs = frozenset(combinations(range(7), 2))
        blocks = [frozenset(combinations(t, 2)) for t in combinations(range(7), 3)]

        def covers(remaining):
            if not remaining:
                return 1
            first = min(remaining)
            return sum(covers(remaining - block) for block in blocks
                       if first in block and block <= remaining)

        systems = covers(pairs)
        self.assertEqual(systems, 30)
        split = Fraction(2 * comb(128, 7) * comb(128, 8), comb(256, 15))
        small = Fraction(systems * factorial(7) * 2**7, perm(128, 7))
        # After orienting the triples to ones, each other column needs
        # four or five more ones. Ignore all remaining restrictions.
        large = Fraction((comb(8, 4) + comb(8, 5))**7, perm(128, 8))
        bound = split * small * large
        self.assertEqual(1 // bound, 6_967_470_995)
        self.assertLess(bound / Fraction(15 * 14, 256 * 255), Fraction(1, 22_000_000))

    def test_each_level_needs_seven_rows(self):
        # Fix any column at either level. In the restricted rows choose
        # three other columns. Any two must agree >=3 times and disagree
        # >=3 times, by testing their pair predicates with the fixed level
        # against one another and against their opposite-level versions.
        # Six rows would force all three distances to be exactly three.
        # But every row contributes an even number to their sum.
        contributions = {sum(a != b for a, b in combinations(row, 2))
                         for row in product((0, 1), repeat=3)}
        self.assertEqual(contributions, {0, 2})
        self.assertNotIn(3 * 3, {sum(x) for x in product(contributions, repeat=6)})
        # Thus both levels need >=7 rows and even four factors require >=14.

    def test_fourteen_rows_impossible_for_five_or_more_columns(self):
        # Any valid larger width restricts to a valid five-column design.
        halves = seven_row_halves()
        self.assertEqual(len(halves), 5)
        best = 0
        for left, right in product(halves, repeat=2):
            rows = [(0, *r) for r in left]
            rows += [(1, *(1 - b for b in r)) for r in right]
            best = max(best, separation(rows))
        self.assertEqual(best, 2)

    def test_pair_coverage_even_with_repeats_is_insufficient(self):
        rows = [list(bits) + [sum(bits) % 2]
                for bits in product((0, 1), repeat=3)] * 2
        # Both designs repeat rows and hit every two-column pattern four
        # times. The first works despite the repeats.
        self.assertTrue(all(sum(s) >= 4 for s in list(signatures(rows))[2:]))
        self.assertEqual(separation(rows), 4)
        # The second fails because (a=0, b=0) and (a=0, a XOR b=0)
        # give identical outcomes.
        rows = [[a, b, a ^ b, c] for a, b, c in product((0, 1), repeat=3)] * 2
        self.assertTrue(all(sum(s) >= 4 for s in list(signatures(rows))[2:]))
        self.assertEqual(separation(rows), 0)


class ProfilePlans(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # The only JavaScript output used here is the actual array of inputs.
        script = """
            const {rows} = require('./profiles.js');
            process.stdout.write(JSON.stringify([4,5,6,7,8].map(k => rows(k))));
        """
        proc = run_node(["-e", script], cwd=ROOT, check=True, timeout=30)
        cls.plans = dict(zip(WIDTHS, json.loads(proc.stdout), strict=True))

    def test_minimal_sizes_and_separation(self):
        for k, rows in self.plans.items():
            with self.subTest(k=k):
                self.assertEqual(len(rows), 14 if k == 4 else 15)
                for row in rows:
                    self.assertEqual(len(row), k)
                    self.assertTrue(all(type(x) is int and x in (0, 1) for x in row))
                self.assertGreaterEqual(separation(rows), 3)
                for i in range(len(rows)):
                    self.assertLess(separation(rows[:i] + rows[i + 1:]), 3)

    def test_one_incorrect_outcome(self):
        for k, rows in self.plans.items():
            with self.subTest(k=k):
                # Check actual outcome lists for collisions, including no error.
                seen = set()
                for s in signatures(rows):
                    variants = [s] + [s[:i] + (1 - b,) + s[i + 1:]
                                      for i, b in enumerate(s)]
                    for v in variants:
                        self.assertNotIn(v, seen)
                        seen.add(v)
                self.assertEqual(len(seen), (2 + 2*k*k) * (len(rows) + 1))

    def test_any_two_missing_outcomes(self):
        for k, rows in self.plans.items():
            with self.subTest(k=k):
                for i, j in combinations(range(len(rows)), 2):
                    remaining = [r for p, r in enumerate(rows) if p not in (i, j)]
                    self.assertEqual(len(set(signatures(remaining))), 2 + 2*k*k)


if __name__ == "__main__":
    unittest.main()
