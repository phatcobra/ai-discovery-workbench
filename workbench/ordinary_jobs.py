"""Deterministic scheduling comparators for six-jobs.json (standard library only).

Each machine sequence lists job letters in start order. A signature joins the
six sequences in machine-ID order. Jobs are ready at zero unless release
dates are supplied. Each job visits each machine exactly once.
"""

import json
from pathlib import Path


def solve(jobs, deadline, release=None):
    """Return deadline-feasible active signatures and separate greedy runs.

    The active search branches over the Giffler–Thompson conflict set. It
    generates left-shifted schedules and does not aim to list every feasible
    machine order. Greedy runs always finish, even if they miss the deadline.
    """
    if len(jobs) != 6 or any(
        len(row) != 6 or sorted(m for m, _ in row) != list(range(6))
        or any(type(d) is not int or d <= 0 for _, d in row)
        for row in jobs
    ):
        raise ValueError("Expected six jobs visiting machines 0 to 5 once each with positive integral durations")

    if release is None:
        release = [0] * 6
    if len(release)!=6 or any(type(t) is not int or t<0 for t in release):
        raise ValueError("Use six nonnegative integral release times")
    letters = "ABCDEF"
    ids = range(6)
    tail = [[0] * 7 for _ in ids]
    load = [0] * 6
    for j in ids:
        for k in reversed(ids):
            m, duration = jobs[j][k]
            tail[j][k] = tail[j][k + 1] + duration
            load[m] += duration

    # Each recursion level appends one operation, then restores this state.
    index = [0] * 6
    ready = list(release)
    free = [0] * 6
    order = [""] * 6
    active = set()

    def search(left):
        if left == 0:
            active.add("/".join(order))
            return

        # Select the machine of minimum possible completion, breaking ties
        # by machine ID. Only first unscheduled operations are eligible.
        pivot_finish, pivot = deadline + 1, 6
        for j in ids:
            k = index[j]
            if k == 6:
                continue
            m, duration = jobs[j][k]
            start = max(ready[j], free[m])
            # This job must still perform its entire suffix in sequence.
            if start + tail[j][k] > deadline:
                return
            finish = start + duration
            if finish < pivot_finish or (finish == pivot_finish and m < pivot):
                pivot_finish, pivot = finish, m

        old_free = free[pivot]
        old_order = order[pivot]
        for j in ids:
            k = index[j]
            if k == 6:
                continue
            m, duration = jobs[j][k]
            # Every candidate uses the pivot machine. Its free time must
            # already be strictly below pivot_finish, so test job readiness.
            if m != pivot or ready[j] >= pivot_finish:
                continue
            old_ready = ready[j]
            finish = max(old_ready, old_free) + duration
            # The remaining operations on this machine cannot overlap.
            if finish + load[m] - duration > deadline:
                continue
            index[j] += 1
            load[m] -= duration
            free[m] = ready[j] = finish
            order[m] = old_order + letters[j]
            search(left - 1)
            order[m] = old_order
            ready[j] = old_ready
            free[m] = old_free
            load[m] += duration
            index[j] -= 1

    search(36)

    def greedy_run(policy, rule, direction):
        index = [0] * 6
        ready = list(release)
        free = [0] * 6
        order = [""] * 6
        for _ in range(36):
            choices = []
            for j in ids:
                k = index[j]
                if k == 6:
                    continue
                m, duration = jobs[j][k]
                start = max(ready[j], free[m])
                finish = start + duration
                priority = {
                    "earliest finish": finish,
                    "shortest processing time": duration,
                    "longest remaining processing time": -tail[j][k],
                    "FIFO": ready[j],
                }[rule]
                choices.append((priority, direction * j, j, m, start, finish))
            if policy == "GT":
                cutoff, pivot = min((c[5], c[3]) for c in choices)
                candidates = (c for c in choices if c[3] == pivot and c[4] < cutoff)
            else:
                first = min(c[4] for c in choices)
                candidates = (c for c in choices if c[4] == first)
            _, _, j, m, _, finish = min(candidates)
            ready[j] = free[m] = finish
            order[m] += letters[j]
            index[j] += 1
        tie = "A-F" if direction == 1 else "F-A"
        return {"name": f"{policy} / {rule} / {tie}", "signature": "/".join(order), "finish": max(ready)}

    # At equal starts, earliest finish and shortest processing time coincide.
    common = ("shortest processing time", "longest remaining processing time", "FIFO")
    greedy = [
        greedy_run(policy, rule, direction)
        for policy, rules in (("GT", ("earliest finish",) + common), ("non-delay", common))
        for rule in rules
        for direction in (1, -1)
    ]
    return {"active": sorted(active), "greedy": greedy}


if __name__ == "__main__":
    data = json.loads(Path(__file__).with_name("six-jobs.json").read_text(encoding="utf-8"))
    limit = 55
    result = solve(data, limit)
    print(json.dumps({
        "deadline": limit,
        "active_count": len(result["active"]),
        "greedy_successes": sum(run["finish"] <= limit for run in result["greedy"]),
        "greedy": result["greedy"],
    }, indent=2))
