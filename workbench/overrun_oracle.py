"""Exact single-overrun checks for FT06 at tick 55, using only Python.

Indices are 0..35 in job-major order. The overrun is known at the nominal
finish, before dispatches at that tick. Each component of a tolerance vector
describes a separate incident. Run with --json to print all three profiles.
"""
import argparse
import itertools
import json
from functools import cache
from graphlib import TopologicalSorter
from pathlib import Path

if __package__:
    from .station_check import all_orders
else:
    from station_check import all_orders


DEADLINE = 55
JOBS = json.loads(Path(__file__).with_name("six-jobs.json").read_bytes())
STATION, LENGTH = zip(*(step for row in JOBS for step in row))
OPS = range(36)
MACHINES = [tuple(i for i in OPS if STATION[i] == m) for m in range(6)]


def _check_schedule(starts, op=None, k=0):
    """Check occupied integer ticks directly, without selecting an order."""
    if not isinstance(starts, (list, tuple)) or len(starts) != len(OPS):
        raise ValueError("Expected 36 start times")
    previous_finish = 0
    busy = [0] * 6
    for i, start in enumerate(starts):
        duration = LENGTH[i] + (k if i == op else 0)
        if type(start) is not int or start < 0 or start + duration > DEADLINE:
            raise ValueError(f"Operation {i} outside the integer horizon")
        if i % 6 and start < previous_finish:
            raise ValueError(f"Job precedence violated at operation {i}")
        previous_finish = start + duration
        occupied = ((1 << duration) - 1) << start
        if busy[STATION[i]] & occupied:
            raise ValueError(f"Station conflict at operation {i}")
        busy[STATION[i]] |= occupied


def _incident(op, k):
    if type(op) is not int or op not in OPS or type(k) is not int or k < 0:
        raise ValueError("Expected operation index 0..35 and nonnegative integer delay")


def validate(starts, op, k, repaired):
    """Return True for a valid recovery, raising ValueError for any violation."""
    _incident(op, k)
    _check_schedule(starts)
    _check_schedule(repaired, op, k)
    reveal = starts[op] + LENGTH[op]
    for i in OPS:
        # Also forbid moving a previously unstarted task into the past.
        if min(starts[i], repaired[i]) < reveal and starts[i] != repaired[i]:
            raise ValueError(f"History changed at operation {i} before tick {reveal}")
    return True


def _signature(starts):
    return "/".join("".join(chr(65 + i // 6) for i in sorted(group, key=starts.__getitem__))
                    for group in MACHINES)


@cache
def _catalog():
    # Any feasible repaired order is also feasible after the extension is
    # removed and all starts are retained. This makes the nominal set exhaustive.
    entries = all_orders(JOBS, DEADLINE)
    if len(entries) != 53:
        raise ValueError("Expected 53 feasible station orders at tick 55")
    catalog = {}
    for key, (early, late) in sorted(entries.items()):
        for starts in (early, late):
            _check_schedule(starts)
            if _signature(starts) != key:
                raise ValueError("Mismatched station order")
        parents = {i: [i - 1] if i % 6 else [] for i in OPS}
        for group in MACHINES:
            chain = sorted(group, key=early.__getitem__)
            for a, b in itertools.pairwise(chain):
                parents[b].append(a)
        graph = tuple((i, parents[i]) for i in TopologicalSorter(parents).static_order())
        catalog[key] = (early, late, graph)
    return catalog


def orders():
    """Return fresh earliest/latest start vectors keyed by station signature."""
    return {key: (early.copy(), late.copy()) for key, (early, late, _) in _catalog().items()}


def _candidates(starts, fixed):
    _check_schedule(starts)
    if fixed:
        return [_catalog()[_signature(starts)][2]]
    return [graph for _, _, graph in _catalog().values()]


def _dispatch(graph, starts, op, k):
    # Every flexible start is as early as its predecessors and the reveal
    # allow. By induction, delaying any of them cannot fix a missed bound.
    reveal = starts[op] + LENGTH[op]
    finish = [0] * len(OPS)
    for i, parents in graph:
        start = min(reveal, starts[i])
        for p in parents:
            if finish[p] > start:
                if starts[i] < reveal:
                    return None
                start = finish[p]
        finish[i] = start + LENGTH[i] + (k if i == op else 0)
        if finish[i] > DEADLINE:
            return None
    finish[op] -= k
    return [finish[i] - LENGTH[i] for i in OPS]


def recover(starts, op, k, fixed=False):
    """Find one recovery, or return None. fixed=True preserves station orders."""
    _incident(op, k)
    for graph in _candidates(starts, fixed):
        witness = _dispatch(graph, starts, op, k)
        if witness is not None:
            validate(starts, op, k, witness)
            return witness
    return None


def tolerances(starts, fixed=False):
    """Return maximum recoverable extra ticks for each operation separately."""
    candidates = _candidates(starts, fixed)
    result = []
    for op in OPS:
        best, witness = 0, starts
        for graph in candidates:
            # Feasibility is monotone in k. A graph unable to beat the current
            # record by one tick cannot improve it by any larger amount.
            trial = _dispatch(graph, starts, op, best + 1)
            if trial is None:
                continue
            best, witness = best + 1, trial
            high = DEADLINE - starts[op] - LENGTH[op] + 1
            while high - best > 1:
                mid = (best + high) // 2
                trial = _dispatch(graph, starts, op, mid)
                if trial is None:
                    high = mid
                else:
                    best, witness = mid, trial
        validate(starts, op, best, witness)
        if fixed and _signature(starts) != _signature(witness):
            raise ValueError("Fixed station order changed")
        result.append(best)
    return result


def replay():
    """Check both endpoints and the fixed-order earliest baseline for each order."""
    rows = {}
    for key, (early, late) in orders().items():
        static = tolerances(early, fixed=True)
        if static != [b - a for a, b in zip(early, late)]:
            raise ValueError(f"Fixed-order slack mismatch for {key}")
        rows[key] = {"earliest": tolerances(early), "latest": tolerances(late), "static": static}
    return rows


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()
    rows = replay()
    if args.json:
        print(json.dumps(rows, separators=(",", ":")))
    else:
        print(len(rows), "orders at deadline", DEADLINE)
        for mode in ("static", "earliest", "latest"):
            values = [k for row in rows.values() for k in row[mode]]
            print(mode, sum(k > 0 for k in values), "of", len(values),
                  "positive tolerances, sum", sum(values), "maximum", max(values))
