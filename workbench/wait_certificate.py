"""Independent exhaustive check for the five-job, deadline-37 instance.

Run with Python 3.9+ and no dependencies. Pass --trace for every root bound
and the binary splits needed to certify the result. Operation 4*j+p is step p
of job j. Both indices and machine numbers start at zero.
"""

from itertools import permutations, product
from typing import NamedTuple


JOBS = (
    ((3, 7), (2, 5), (0, 4), (1, 8)),
    ((1, 9), (2, 4), (0, 1), (3, 2)),
    ((0, 2), (2, 7), (3, 1), (1, 8)),
    ((3, 8), (0, 1), (1, 7), (2, 2)),
    ((1, 5), (2, 7), (3, 8), (0, 6)),
)
DEADLINE = 37
MACHINE, D = zip(*(op for job in JOBS for op in job))
OPS = range(len(D))
# Time windows implied by job precedence alone.
HEAD = tuple(sum(D[(i // 4) * 4:i]) for i in OPS)
LAST = tuple(DEADLINE - sum(D[i:(i // 4 + 1) * 4]) for i in OPS)


class Order(NamedTuple):
    chains: tuple
    successors: tuple
    topo: tuple
    early: tuple
    late: tuple


class Witness(NamedTuple):
    starts: tuple
    tolerances: tuple
    orders: tuple

    @property
    def score(self):
        return sum(self.tolerances)


def single_machine(m):
    """Reject a permutation only if even its earliest job windows fail."""
    for chain in permutations(i for i in OPS if MACHINE[i] == m):
        free = 0
        for i in chain:
            start = max(free, HEAD[i])
            if start > LAST[i]:
                break
            free = start + D[i]
        else:
            yield chain


def feasible_orders():
    """Enumerate all feasible machine orders, including every possible repair.

    Any repair with positive extra duration also fits with nominal durations.
    Given four machine chains, positive processing times rule out directed
    cycles. On a DAG, forward and backward passes give achievable componentwise
    earliest and latest starts, respectively.
    """
    for chains in product(*(single_machine(m) for m in range(4))):
        succ = [[i + 1] if i % 4 != 3 else [] for i in OPS]
        indegree = [int(i % 4 != 0) for i in OPS]
        for chain in chains:
            for i, j in zip(chain, chain[1:]):
                succ[i].append(j)
                indegree[j] += 1

        early = [0] * len(D)
        topo = [i for i in OPS if not indegree[i]]
        for i in topo:  # Appending visits each newly ready vertex in turn.
            if early[i] > LAST[i]:
                break
            end = early[i] + D[i]
            for j in succ[i]:
                early[j] = max(early[j], end)
                indegree[j] -= 1
                if not indegree[j]:
                    topo.append(j)
        else:
            if len(topo) != len(D):
                continue
            late = [0] * len(D)
            for i in reversed(topo):
                late[i] = min((late[j] for j in succ[i]), default=DEADLINE) - D[i]
            yield Order(chains, tuple(map(tuple, succ)), tuple(topo), tuple(early), tuple(late))


def evaluate(nominal, alternatives, low, high):
    """Score low exactly and bound every nominal s in [low, high].

    For a repair with latest starts U, the reveal at t is compatible iff
      1. t <= s[i] for the first differing nominal operation on each machine.
         The starts strictly before t must be a prefix of both orders.
      2. min(s[i], t) <= U[i] for all i. Locked starts cannot move, and
         unlocked operations cannot be moved into the past.
    Equivalently, (2) says t <= U[i] whenever s[i] > U[i].

    For overrun r, t = s[r] + D[r]. If compatible, exactly U[r]-s[r]
    extra ticks fit. This is necessary by the longest remaining path and
    sufficient by scheduling every unlocked operation at U. All arcs into
    locked operations are unchanged and r has no locked successor.

    For an upper bound, relax (1) with high, retain only the violations of
    s[i] <= U[i] forced by low in (2), and use low[r] for r's start.
    Maximizing each tolerance independently and summing is an upper bound.
    """
    actual = [0] * len(D)
    upper = [0] * len(D)
    cuts = [None] * len(D)
    for repair in alternatives:
        u = repair.late
        stop = min((u[i] for i in OPS if low[i] > u[i]), default=DEADLINE)
        optimistic = stop
        blocker = None
        for a, b in zip(nominal.chains, repair.chains):
            for i, j in zip(a, b):
                if i != j:
                    if low[i] < stop:
                        stop, blocker = low[i], i
                    optimistic = min(optimistic, high[i])
                    break
        for r in OPS:
            reveal = low[r] + D[r]
            extra = u[r] - low[r]
            if reveal <= stop:
                actual[r] = max(actual[r], extra)
            if reveal <= optimistic and extra > upper[r]:
                upper[r] = extra
                cuts[r] = blocker, reveal

    # A strict gap requires a first differing operation with low[i] < t <=
    # high[i]. Splitting at t partitions all schedules and shrinks both boxes.
    r = max(OPS, key=lambda i: upper[i] - actual[i])
    witness = Witness(low, tuple(actual), nominal.chains)
    return witness, sum(upper), cuts[r] if upper[r] > actual[r] else None


def split(order, low, high, cut):
    """Tighten the new lower bound forward or the new upper bound backward.

    Both extrema are feasible in their respective child. For example, all
    increases in the forward pass are bounded by the old feasible high.
    """
    j, t = cut
    if not (low[j] < t <= high[j]):
        raise ValueError('Certificate threshold is outside its interval')
    later = list(low)
    later[j] = t
    for i in order.topo:
        for k in order.successors[i]:
            later[k] = max(later[k], later[i] + D[i])
    earlier = list(high)
    earlier[j] = t - 1
    for i in reversed(order.topo):
        for k in order.successors[i]:
            earlier[i] = min(earlier[i], earlier[k] - D[i])
    return ((tuple(later), high), (low, tuple(earlier)))


def replay(order, starts, r, extra):
    """Direct earliest dispatch under a repair order, independent of windows."""
    reveal = starts[r] + D[r]
    times = [s if s < reveal else reveal for s in starts]
    for i in order.topo:
        end = times[i] + D[i] + (extra if i == r else 0)
        if end > DEADLINE:
            return False
        for j in order.successors[i]:
            if starts[j] < reveal:
                if end > starts[j]:
                    return False
            else:
                times[j] = max(times[j], end)
    return True


def verify(witness, alternatives):
    """Check nominal feasibility directly and both sides of each threshold."""
    s = witness.starts
    if not all(type(x) is int and 0 <= x <= DEADLINE - D[i] for i, x in enumerate(s)):
        raise AssertionError("Invalid start")
    for i in OPS:
        for j in range(i):
            if i % 4 and j == i - 1 and s[j] + D[j] > s[i]:
                raise AssertionError("Job precedence violated")
            if MACHINE[i] == MACHINE[j] and s[i] < s[j] + D[j] and s[j] < s[i] + D[i]:
                raise AssertionError("Machine overlap")
    for r, k in enumerate(witness.tolerances):
        # Monotonicity holds because extra time changes no reveal or lock.
        for extra in (k, k + 1):
            fits = any(replay(order, s, r, extra) for order in alternatives)
            if fits != (extra == k):
                raise AssertionError((s, r, extra, fits))


def solve(trace=False):
    """Return (best earliest witness, best unrestricted witness)."""
    orders = list(feasible_orders())
    roots = []
    for n, order in enumerate(orders):
        result = evaluate(order, orders, order.early, order.late)
        verify(result[0], orders)
        roots.append(result)
        if trace:
            print(f"Order {n:2d}   earliest {result[0].score:2d}   bound {result[1]:3d}")

    earliest = best = max((root[0] for root in roots), key=lambda x: x.score)
    splits = 0
    for n in sorted(range(len(orders)), key=lambda i: roots[i][1], reverse=True):
        order = orders[n]
        stack = [(order.early, order.late, roots[n], "")]
        while stack:
            low, high, (witness, bound, cut), path = stack.pop()
            if witness.score > best.score:
                best = witness
            if trace and (path or bound > best.score):
                action = "closed" if bound <= best.score else f"split s[{cut[0]}] >= {cut[1]}"
                print(f"Order {n:2d} {path or 'root':6s} score {witness.score:2d}   bound {bound:3d}   {action}")
            if bound <= best.score:
                continue
            splits += 1
            yes, no = split(order, low, high, cut)
            for label, (lo, hi) in (("N", no), ("Y", yes)):
                result = evaluate(order, orders, lo, hi)
                verify(result[0], orders)
                stack.append((lo, hi, result, path + label))
    if trace:
        print(f"{len(orders)} feasible orders, {splits} splits, {len(orders) + splits} terminal boxes")
    return earliest, best


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--trace", action="store_true", help="show bounds and branch decisions")
    for name, w in zip(("Earliest", "Unrestricted"), solve(parser.parse_args().trace)):
        print(f"{name} score {w.score}")
        print("  Starts     ", w.starts)
        print("  Tolerances ", w.tolerances)
        print("  Machines   ", w.orders)
