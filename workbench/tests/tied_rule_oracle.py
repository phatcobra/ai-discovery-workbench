"""Exhaustive small-case oracle for tied decisions under a split budget.

Run without arguments for JSON lines of {task, query, mode?, gaps?, budget?}.
Run with --examples 40 for seeded development inputs with expected results.
The oracle reads no external data. Action indices are zero-based.
"""
import argparse
from fractions import Fraction
from itertools import combinations, product
import json
import random
import re
import sys


def _raw(values, width):
    if len(values) != width:
        raise ValueError("Wrong number of signal values")
    if not all(isinstance(v, str) and len(v) <= 24 and
               re.fullmatch(r"[+-]?(?:\d{1,12}(?:\.\d{0,6})?|\.\d{1,6})",
                            v.strip(), re.ASCII) for v in values):
        raise ValueError("Expected decimal signal strings")
    return tuple(Fraction(v.strip()) for v in values)


def solve(task, query, differences=False, budget=3, *, mode=None, gaps=False):
    """Return optimal score, tree count and all possible optimal predictions.

    Every split uses an observed value at its node. A threshold that sends
    every observation to one side is illegal. Different split axes count
    separately even if all observed routing decisions coincide. With gaps,
    include every query routing consistent with those partitions. Varying
    a cut inside such a gap does not multiply the tree count.
    """
    if type(budget) is not int or not 0 <= budget <= 3 or type(differences) is not bool:
        raise ValueError("Check the split budget and differences flag")
    if mode is None:
        mode = "difference" if differences else "single"
    if mode not in ("single", "rank", "difference") or type(gaps) is not bool:
        raise ValueError("Check the feature mode and gaps flag")
    rows = task["cases"]
    width, actions = len(task["signals"]), len(task["actions"])
    if not (2 <= len(rows) <= 6 and 1 <= width <= 3 and 2 <= actions <= 5):
        raise ValueError("Use 2–6 cases, 1–3 signals and 2–5 actions")
    samples = [_raw(row["values"], width) for row in rows]

    def axes(raw):
        if mode == "single":
            return raw
        if mode == "rank":
            # Ranks use the full training population, including repeated
            # observations. A query never contributes itself to the counts.
            v = tuple(sum(x[i] < value for x in samples) for i, value in enumerate(raw))
        else:
            v = raw
        return raw + tuple(a-b for a, b in combinations(v, 2))

    xs = [axes(x) for x in samples]
    new = axes(_raw(query, width))
    marks = [row["outcomes"] for row in rows]
    if any(len(m) != actions or not set(m) <= {"yes", "no", "?"} for m in marks):
        raise ValueError("Check the observation matrix")

    def structures(indices, nodes):
        """Yield leaf memberships and reachable query leaves per tree shape."""
        if nodes == 0:
            yield (indices,), (indices,)
            return
        if nodes >= len(indices):
            return
        for axis, value in enumerate(new):
            observed = sorted({xs[i][axis] for i in indices})
            for cut, upper in zip(observed, observed[1:]):
                low = tuple(i for i in indices if xs[i][axis] <= cut)
                high = tuple(i for i in indices if xs[i][axis] > cut)
                for left in range(nodes):
                    for a, i in structures(low, left):
                        for b, j in structures(high, nodes-1-left):
                            if gaps and cut < value < upper:
                                yield a+b, i+j
                            else:
                                yield a+b, i if value <= cut else j

    # Score every leaf labeling for every distinct partition. Equal partitions
    # need only one scoring pass, but their multiplicities and query destinations
    # must survive. Fitting never uses the new input to choose a split.
    routed = {}
    for size in range(budget+1):
        for leaves, dest in structures(tuple(range(len(xs))), size):
            groups = tuple(sorted(leaves))
            multiplicity, leaves_seen = routed.get(groups, (0, set()))
            leaves_seen.update(dest)
            routed[groups] = multiplicity+1, leaves_seen
    best = None
    count = 0
    choices = set()
    for groups, (multiplicity, dests) in routed.items():
        for assignment in product(range(actions), repeat=len(groups)):
            outcomes = [marks[i][a] for g, a in zip(groups, assignment) for i in g]
            score = (outcomes.count("yes"), -outcomes.count("no"), 1-len(groups))
            if best is None or score > best:
                best, count, choices = score, 0, set()
            if score == best:
                count += multiplicity
                choices.update(a for leaf, a in zip(groups, assignment) if leaf in dests)
    return dict(yes=best[0], no=-best[1], unknown=len(xs)-best[0]+best[1],
                size=-best[2], count=count, choices=sorted(choices))


def tasks(seed=120296, count=240):
    """Create reproducible inputs. Each can be replayed under all six settings."""
    rng = random.Random(seed)
    values = ["-999999999999.999999", "-2", "-.5", "-0", "0.00", ".000001",
              "1", "1.0", "2.", "3", "999999999999.999998", "999999999999.999999"]
    for index in range(count):
        width = 1 + index % 3
        actions = rng.randint(2, 5)
        budget = (index+3) % 4
        def signals():
            return rng.choices(values, k=width)
        cases = [dict(name="Row "+str(i), values=signals(),
                      outcomes=rng.choices(["yes", "no", "?"], k=actions))
                 for i in range(rng.randint(2, 6))]
        task = dict(goal="Choose a working option", signals=list("XYZ"[:width]),
                    actions=list("ABCDE"[:actions]), cases=cases)
        yield dict(task=task, query=signals(), budget=budget)


def examples(seed=120296, count=40):
    """Generate paired raw and difference-axis synthetic checks."""
    for index, data in enumerate(tasks(seed, (count+1)//2)):
        for offset, differences in enumerate((False, True)):
            if 2*index+offset < count:
                yield dict(**data, differences=differences,
                           expected=solve(**data, differences=differences))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed", type=int, default=120296)
    parser.add_argument("--examples", type=int)
    args = parser.parse_args()
    if args.examples is None:
        for line in sys.stdin:
            if line.strip():
                print(json.dumps(solve(**json.loads(line))))
    else:
        for example in examples(args.seed, args.examples):
            print(json.dumps(example, separators=(",", ":")))
