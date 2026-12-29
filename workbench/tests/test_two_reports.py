"""Two erroneous reports in the entire courier run, with no cost-free repeats.

The domain and independent travel time calculation are shared with
test_safe_route.py. Nothing is read from the planner or its saved results.
"""
from functools import lru_cache
from itertools import combinations, combinations_with_replacement
import unittest

if __package__:
    from .test_safe_route import ALL, CLOSED, HUBS, PATHS, WORLDS, settled
else:
    from test_safe_route import ALL, CLOSED, HUBS, PATHS, WORLDS, settled


def advance(state, consistent):
    """Move each surviving world to its new count of observed mistakes."""
    clean, once, twice = state
    return (clean & consistent, (once & consistent) | (clean & ~consistent),
            (twice & consistent) | (once & ~consistent))


@lru_cache(None)
def can_finish(state, remaining):
    if settled(state[0] | state[1] | state[2]):
        return True
    if not remaining:
        return False
    return any(
        can_finish(advance(state, closed), remaining - 1)
        and can_finish(advance(state, ALL ^ closed), remaining - 1)
        for closed in CLOSED
    )


def fixed_works(sequence):
    # Group worlds by every binary report string they could actually produce.
    # Check that some permitted route serves the ENTIRE group.
    flips = [sum(1 << i for i in pattern) for n in range(3)
             for pattern in combinations(range(len(sequence)), n)]
    groups = {}
    for i, closures in enumerate(WORLDS):
        honest = sum(1 << j for j, hub in enumerate(sequence) if hub in closures)
        for flip in flips:
            report = honest ^ flip
            groups[report] = groups.get(report, 0) | (1 << i)
    return all(settled(group) for group in groups.values())


class TwoReports(unittest.TestCase):
    @classmethod
    def tearDownClass(cls):
        can_finish.cache_clear()

    def test_adaptive_bound(self):
        # Lower bound independent of the recursion. Report the first hub open.
        # On the opposite stage retain three worlds with one different open
        # hub each. All agree with the first report and need different routes.
        # For seven more queries answer by majority of those worlds. Each step
        # adds at most one mismatch in total. If a world reaches three errors
        # at step t, the other two have used <= t-3 errors between them. Their
        # combined remaining allowance >= 4-(t-3) = 7-t is enough to preserve
        # both through every remaining question, assigning each disagreement
        # to a world with an error to spare. Thus eight queries cannot suffice.
        for hub in HUBS:
            opposite = HUBS[3:] if hub in HUBS[:3] else HUBS[:3]
            worlds = [set(opposite) - {h} for h in opposite]
            for a, b in combinations(worlds, 2):
                self.assertIn(a, WORLDS)
                self.assertNotIn(hub, a | b)
                self.assertTrue(all((a | b).intersection(route) for route in PATHS))
        self.assertFalse(can_finish((ALL, 0, 0), 8))
        self.assertTrue(can_finish((ALL, 0, 0), 9))

    def test_second_measurement_after_an_open_report(self):
        # The optimal policy cannot begin by confirming a positive result.
        for first, closed in zip(HUBS, CLOSED):
            state = advance((ALL, 0, 0), ALL ^ closed)
            viable = {h for h, mask in zip(HUBS, CLOSED)
                      if all(can_finish(advance(state, m), 7)
                             for m in (mask, ALL ^ mask))}
            self.assertEqual(viable, {h for path in PATHS if first in path
                                     for h in path if h != first})

    def test_fixed_bound_and_witnesses(self):
        # Worlds with different sole open hubs in one stage have no common
        # route. Their true fixed transcripts must differ in >=5 places,
        # otherwise splitting the differences gives a report within two of
        # both. Sorted multiplicities x<=y<=z thus satisfy x+y>=5 and z>=3.
        # Each stage needs eight measurements with equality only at (2,3,3).
        counts = [v for v in combinations_with_replacement(range(9), 3)
                  if sum(v) <= 8 and v[0] + v[1] >= 5]
        self.assertEqual(counts, [(2, 3, 3)])
        for left in HUBS[:3]:
            for right in HUBS[3:]:
                schedule = "".join(h * (2 if h in (left, right) else 3)
                                   for h in HUBS)
                self.assertEqual(len(schedule), 16)
                self.assertTrue(fixed_works(schedule), schedule)


if __name__ == "__main__":
    unittest.main()
