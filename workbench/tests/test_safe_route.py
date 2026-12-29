"""Independent finite game for the courier example, without a browser or solver.

The six hubs and travel times come from probe-routes.js. We allow *up to two*
simultaneous closures here. The reports are binary and the error budget is
global, including reports obtained by asking again.
"""
from functools import lru_cache
from fractions import Fraction
from itertools import combinations, combinations_with_replacement
import unittest


HUBS = "BCDEFG"
TO = {"B": 4, "C": 5, "D": 6}
ACROSS = {"B": (3, 2, 4), "C": (2, 5, 1), "D": (2, 1, 3)}
FROM = {"E": 4, "F": 5, "G": 4}
PATHS = tuple(x + y for x in TO for j, y in enumerate(FROM)
              if TO[x] + ACROSS[x][j] + FROM[y] <= 12)
WORLDS = tuple(set(c) for size in range(3) for c in combinations(HUBS, size))
ALL = (1 << len(WORLDS)) - 1


def blocked_by(hubs):
    return sum(1 << i for i, closures in enumerate(WORLDS)
               if closures.intersection(hubs))


BLOCKED = tuple(map(blocked_by, PATHS))
CLOSED = tuple(map(blocked_by, HUBS))


@lru_cache(None)
def settled(possible):
    # One route must work for the entire set, even if several other pairs
    # of worlds have a route in common.
    return any(not (possible & blocked) for blocked in BLOCKED)


@lru_cache(None)
def winnable(spare, spent, remaining):
    """World masks in which one wrong reply or zero wrong replies remain."""
    if settled(spare | spent):
        return True
    if not remaining:
        return False
    for closed in CLOSED:
        for consistent in (closed, ALL ^ closed):
            next_spare = spare & consistent
            next_spent = (spent & consistent) | (spare & ~consistent)
            if not winnable(next_spare, next_spent, remaining - 1):
                break
        else:
            return True
    return False


def fixed_works(sequence, error):
    # Enumerate every allowed transcript directly, including which copy of
    # a repeated question gave an incorrect response. As soon as a group
    # loses its last common route it cannot be rescued by adding worlds.
    transcripts = {}
    flips = [0] + ([1 << i for i in range(len(sequence))] if error else [])
    for i, closures in enumerate(WORLDS):
        honest = sum(1 << j for j, hub in enumerate(sequence) if hub in closures)
        for flip in flips:
            report = honest ^ flip
            group = transcripts.get(report, 0) | (1 << i)
            if not settled(group):
                return False
            transcripts[report] = group
    return True


class CourierGame(unittest.TestCase):
    def test_random_adaptive_question_tree(self):
        # Count over independent choices at each history, without using
        # the minimum-depth solver to prune. Need success on both paths.
        @lru_cache(None)
        def probability(spare, spent, budget):
            possible = spare | spent
            if settled(possible):
                return Fraction(1)
            if budget == 0:
                return Fraction(0)
            weighted = []
            for mask in CLOSED:
                if not (mask & possible and ~mask & possible):
                    continue
                both = Fraction(1)
                for m in (mask, ALL ^ mask):
                    both *= probability(spare & m, (spent & m) | (spare & ~m), budget - 1)
                weighted.append(both)
            return sum(weighted, Fraction(0)) / len(weighted)

        self.assertEqual(probability(0, ALL, 3), Fraction(11, 150))
        self.assertEqual(probability(ALL, 0, 6), Fraction(
            27949862402327865251152643, 173524707213926400000000000000000))

    def test_domain(self):
        self.assertEqual(PATHS, ("BE", "BF", "BG", "CE", "CG", "DE", "DF"))
        self.assertEqual(len(WORLDS), 22)
        self.assertTrue(all(settled(1 << i) for i in range(22)))
        self.assertFalse(settled(ALL))

    def test_minimum_adaptive(self):
        for spare, spent, minimum in [(0, ALL, 3), (ALL, 0, 6)]:
            self.assertFalse(winnable(spare, spent, minimum - 1))
            self.assertTrue(winnable(spare, spent, minimum))

    def test_when_first_report_says_open(self):
        # With six questions, immediately repeating a positive report
        # to build a majority is never viable. The second report must
        # instead check a compatible hub in the other stage.
        for hub, closed in zip(HUBS, CLOSED):
            spare, spent = ALL ^ closed, closed
            viable = set()
            for candidate, mask in zip(HUBS, CLOSED):
                if all(winnable(spare & m, (spent & m) | (spare & ~m), 4)
                       for m in (mask, ALL ^ mask)):
                    viable.add(candidate)
            self.assertEqual(viable, {h for route in PATHS if hub in route
                                      for h in route if h != hub})

    def test_minimum_fixed(self):
        # Permuting a fixed schedule just permutes the response positions.
        for error, minimum, witness in [(0, 4, "BCEF"), (1, 10, "BBCCDEEFFG")]:
            for n in range(minimum + 1):
                winners = ["".join(s) for s in combinations_with_replacement(HUBS, n)
                           if fixed_works(s, error)]
                self.assertEqual(len(winners), 9 if n == minimum else 0)
            self.assertIn(witness, winners)


if __name__ == "__main__":
    unittest.main()
