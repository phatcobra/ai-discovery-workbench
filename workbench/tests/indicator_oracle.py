"""Independent cost oracle for small, valid inventory problems.

At a *given* budget each bit answers the yes/no question for a different fixed
instrument. A plan may choose any common legal action. A read requires a plan
on both sides with the same instrument. Search all integer thresholds in the
capacity box, including those that never separate reachable states.
"""
from functools import lru_cache
from itertools import combinations


def thresholds(caps, allowed, pairs):
    """An axis uses (i, None, 0, t), a pair uses (i, j, +1 or -1, t)."""
    for i in allowed:
        for t in range(1, caps[i] + 1):
            yield (i, None, 0, t)
    if pairs:
        for i, j in combinations(allowed, 2):
            # i - j >= t covers the opposite ordering by exchanging yes and no.
            for t in range(1 - caps[j], caps[i] + 1):
                yield (i, j, -1, t)
            for t in range(1, caps[i] + caps[j] + 1):
                yield (i, j, 1, t)


def _scan(raw, kind, allowed, max_reads, first):
    if kind not in ("none", "axis", "pair", "full", "adaptive", "any_one"):
        raise ValueError("unknown observation type")
    if max_reads is not None and (type(max_reads) is not int or max_reads < 0):
        raise ValueError("max_reads must be a nonnegative integer or None")
    stocks = raw["stocks"]
    allowed = tuple(range(len(stocks)) if allowed is None else sorted(allowed))
    if any(type(i) is not int or i < 0 or i >= len(stocks) for i in allowed):
        raise ValueError("unknown stock")
    if len(allowed) != len(set(allowed)):
        raise ValueError("duplicate stock")
    caps = tuple(x["cap"] for x in stocks)
    targets = tuple(x["min"] for x in stocks)
    start = frozenset([tuple(x["start"] for x in stocks)])
    price = raw.get("readCost", 0)
    actions = [(x["cost"], x["take"], x["give"]) for x in raw["actions"]
               if not x.get("off", False)]
    if price < 0 or any(cost <= 0 for cost, _, _ in actions):
        raise ValueError("actions must cost at least one and reads cannot refund time")

    instruments = []
    if kind in ("axis", "pair"):
        instruments = list(thresholds(caps, allowed, kind == "pair"))
    if kind == "any_one":
        if max(caps) > 8:
            raise ValueError("a stock capacity exceeds 8 for any_one")
        # Represent a binary function by the amounts for which it returns yes.
        # Omit zero from every set to canonicalize complements. Empty is useless.
        instruments = [(i, None, None, mask) for i in allowed
                       for mask in range(2, 1 << (caps[i]+1), 2)]
    # A singleton bit stands for no instruments or unrestricted inspection.
    all_bits = (1 << max(1, len(instruments))) - 1

    @lru_cache(None)
    def yes_bits(q):
        if kind == "any_one":
            return sum(1 << n for n, (i, _, _, mask) in enumerate(instruments)
                       if mask & (1 << q[i]))
        return sum(1 << n for n, (i, j, sign, t) in enumerate(instruments)
                   if q[i] + (sign * q[j] if sign else 0) >= t)

    @lru_cache(None)
    def partitions(possible):
        if kind == "full":
            return [(all_bits, tuple(frozenset([q]) for q in possible))]
        if kind == "adaptive":
            # The question can be picked afresh after every observation. Test
            # each cut between consecutive observed levels on the permitted axes.
            splits = set()
            for i in allowed:
                for t in sorted({q[i] for q in possible})[1:]:
                    side = frozenset(q for q in possible if q[i] >= t)
                    if possible - side not in splits:
                        splits.add(side)
            return [(all_bits, (side, possible - side)) for side in splits]
        # Refine bundles of instruments with matching answers. A read which
        # cannot split the current states can always be omitted.
        bundles = {frozenset(): all_bits}
        for q in possible:
            yes = yes_bits(q)
            refined = {}
            for matching, mask in bundles.items():
                if mask & yes:
                    refined[matching | {q}] = mask & yes
                if mask & ~yes:
                    refined[matching] = mask & ~yes
            bundles = refined
        return [(mask, (left, possible - left)) for left, mask in bundles.items()
                if 0 < len(left) < len(possible)]

    @lru_cache(None)
    def next_actions(possible):
        choices = []
        for cost, take, results in actions:
            after = set()
            for q in possible:
                if any(a < b for a, b in zip(q, take)):
                    break
                for result in results:
                    out = tuple(a - b + c for a, b, c in zip(q, take, result))
                    if any(v > cap for v, cap in zip(out, caps)):
                        break
                    after.add(out)
                else:
                    continue
                break
            else:
                if after != possible:
                    choices.append((cost, frozenset(after)))
        return choices

    @lru_cache(None)
    def feasible(possible, budget, reads):
        if all(all(v >= m for v, m in zip(q, targets)) for q in possible):
            return all_bits
        if budget <= 0:
            return 0
        accepted = 0
        for cost, after in next_actions(possible):
            if cost <= budget:
                accepted |= feasible(after, budget - cost, reads)
                if accepted == all_bits:
                    return accepted
        if (price <= budget and reads != 0 and len(possible) > 1
                and (instruments or kind in ("full", "adaptive"))):
            remaining = None if reads is None else reads - 1
            for mask, branches in partitions(possible):
                viable = mask & ~accepted
                for branch in branches:
                    if not viable:
                        break
                    viable &= feasible(branch, budget - price, remaining)
                accepted |= viable
        return accepted

    try:
        by_instrument = dict.fromkeys(instruments)
        pending = all_bits
        for budget in range(raw["limit"] + 1):
            wins = feasible(start, budget, max_reads) & pending
            if first and wins:
                return budget
            pending ^= wins
            while wins and instruments:
                bit = wins & -wins
                by_instrument[instruments[bit.bit_length() - 1]] = budget
                wins ^= bit
            if not pending:
                break
        return None if first else by_instrument
    finally:
        for cache in (feasible, next_actions, partitions, yes_bits):
            cache.cache_clear()


def solve(raw, kind, allowed=None, max_reads=None):
    """Minimum guaranteed cost or None within limit. Full reveals every stock.

    For axis, pair, adaptive and any_one, allowed lists eligible stock indices.
    Pair includes axes. Adaptive can choose any single-stock threshold per read.
    Any_one installs one binary function of one stock, for capacities up to 8.
    The solver can always skip a read. Reads count per path.
    """
    return _scan(raw, kind, allowed, max_reads, True)


def costs(raw, kind, allowed=None, max_reads=None):
    """Return each fixed instrument and its minimum cost or None.

    For any_one a tuple (i, None, None, mask) says yes at amount v of stock i
    exactly when bit v is set. Zero always answers no, modulo complement.
    """
    if kind not in ("axis", "pair", "any_one"):
        raise ValueError("choose axis, pair or any_one")
    return _scan(raw, kind, allowed, max_reads, False)


if __name__ == "__main__":
    import json
    from pathlib import Path

    problems = json.loads(Path(__file__).with_name("long_problems.json").read_bytes())
    print("fixed / single-stock / pair or single-stock / full")
    for problem in problems:
        print([solve(problem, k) for k in ("none", "axis", "pair", "full")], problem["goal"])
