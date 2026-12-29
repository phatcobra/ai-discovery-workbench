"""Exhaustive small-case check for a two-counter queue with paid inspections.

Each world specifies each person's duration by a separate bit. Actions use the
same person across all remaining worlds. Only after committing to an action
can the next choice depend on the observed bit. Dispatch is free and reveals
that bit immediately, even at a simultaneous pair of starts.
"""
from functools import lru_cache
from itertools import product
import json
import sys


def visible_count(n, short, long, deadline):
    """Try all service orders up to relabeling people of equal duration."""
    possible = set()
    for order in product((short, long), repeat=n):
        first = second = 0
        for duration in order:
            if min(first, second) >= deadline:
                break
            if first <= second:
                first += duration
            else:
                second += duration
        else:
            possible.add(tuple(sorted(order)))
    # Count each labeled assignment once, even if many orders would work.
    return sum(tuple(sorted(world)) in possible
               for world in product((short, long), repeat=n))


def oracle(n, short, long, deadline):
    """Return maximum wins with 0 through n peeks and an all-visible check."""
    if not all(type(x) is int for x in (n, short, long, deadline)) or not (
            1 <= n <= 7 and 0 < short < long and deadline > 0):
        raise ValueError("Expected 1–7 people, two increasing positive integer times and a positive integer deadline")

    @lru_cache(maxsize=None)
    def search(remaining, worlds, free):
        if not remaining:
            return (len(worlds),) * (n+1)
        if min(free) >= deadline:
            return (0,) * (n+1)
        best = [0] * (n+1)
        counter = free.index(min(free))
        for person in range(remaining):
            # Enumerate every queued identity, even those already inspected.
            bit = 1 << person
            halves = (tuple(w for w in worlds if not (w & bit)),
                      tuple(w for w in worlds if w & bit))
            if all(halves):
                # Learn a bit without moving either clock. A second inspection
                # of a known bit would only spend budget for no information.
                a, b = (search(remaining, half, free) for half in halves)
                for k in range(1, n+1):
                    best[k] = max(best[k], a[k-1]+b[k-1])

            dispatch = [0] * (n+1)
            for half, duration in zip(halves, (short, long)):
                if not half:
                    continue
                # Delete the chosen person's bit only after observing it.
                # Within a half this is a bijection onto the smaller worlds.
                smaller = tuple((w & (bit-1)) | ((w >> (person+1)) << person) for w in half)
                clocks = list(free)
                clocks[counter] += duration
                wins = search(remaining-1, smaller, tuple(clocks))
                for k in range(n+1):
                    dispatch[k] += wins[k]
            for k in range(n+1):
                best[k] = max(best[k], dispatch[k])
        return tuple(best)

    counts = list(search(n, tuple(range(1 << n)), (0, 0)))
    search.cache_clear()
    visible = visible_count(n, short, long, deadline)
    if counts[-1] != visible or counts != sorted(counts):
        raise AssertionError("Mismatch between exhaustive policy and service-order checks")
    return {"counts": counts, "visible": visible}


if __name__ == "__main__":
    case = tuple(map(int, sys.argv[1:])) or (6, 1, 3, 5)
    print(json.dumps(oracle(*case)))
