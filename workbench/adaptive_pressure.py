"""Synthesize bounded adaptive pressure diagnosis schedules without an answer key."""
import argparse
import hashlib
import itertools
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
# These settings fix only the beginning of the all-negative path.
# One hit immediately leaves that prefix.
SEEDS = {
    4: (11, []),
    5: (11, [26, 20, 8, 3, 13, 17]),
    6: (12, [52, 40, 17, 6, 63, 35]),
    7: (12, [117, 107, 62, 7, 0, 25, 76]),
    8: (13, [209, 163, 71, 26, 52, 104, 140]),
}


def settings(k):
    designs = [[], None]  # Always on, never on
    for width in [1, 2]:
        for cues in itertools.combinations(range(k), width):
            for levels in itertools.product(range(2), repeat=width):
                designs.append(list(zip(cues, levels)))
    masks = []
    for row in itertools.product(range(2), repeat=k):
        masks.append(sum(1 << j for j, trigger in enumerate(designs)
                         if trigger is not None and all(row[c] == b for c, b in trigger)))
    return (1 << len(designs)) - 1, masks


def design(k):
    depth, seed = SEEDS[k]
    full, masks = settings(k)
    choices = {}

    def solve(clean, spent, left, used, history):
        # Each clean rule may still tolerate one misgrade. Spent rules need
        # exact agreement from here on. They are disjoint bit sets.
        a, b = clean.bit_count(), spent.bit_count()
        if a + b <= 1:
            return True
        weight = a * (left + 1) + b
        if left <= 0 or weight > 1 << left:
            return False
        options = []
        negative = "1" not in history
        preferred = seed[len(history)] if negative and len(history) < len(seed) else None
        for x, mask in enumerate(masks):
            if x in used or preferred is not None and x != preferred:
                continue
            yes = (clean & mask).bit_count()
            cost = (left - 1) * yes + a + (spent & mask).bit_count()
            imbalance = abs(2 * cost - weight)
            if max(cost, weight - cost) <= 1 << (left - 1):
                options.append((imbalance, abs(2 * yes - a), x, cost))
        # A failed heuristic search would establish no mathematical lower bound.
        breadth = 80 if negative else 6 if left >= 8 else 10
        for _, _, x, cost in sorted(options)[:breadth]:
            mask = masks[x]
            branches = [(clean & ~mask, (spent & ~mask) | (clean & mask), "0"),
                        (clean & mask, (spent & mask) | (clean & ~mask), "1")]
            if 2 * cost > weight:
                branches.reverse()
            if all(solve(c, s, left - 1, used | {x}, history + y) for c, s, y in branches):
                choices[history] = x
                return True
            # Discard solved siblings before changing the question at this node.
            for prefix in [p for p in choices if p.startswith(history)]:
                del choices[prefix]
        return False

    if not solve(full, 0, depth, set(), ""):
        raise RuntimeError(f"No schedule found for {k} in the searched branches")
    return {"depth": depth, "choices": choices}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--record", action="store_true", help="Create once without overwriting")
    args = parser.parse_args()
    result = {str(k): design(k) for k in SEEDS}
    output = ROOT / "pressure-trees.json"
    data = (json.dumps(result, sort_keys=True, separators=(",", ":")) + "\n").encode("ascii")
    if args.record:
        with output.open("xb") as f:
            f.write(data)
    if output.read_bytes() != data:
        raise ValueError("Schedules changed")
    for k, r in result.items():
        print(k, "cues,", r["depth"], "pairs,", len(r["choices"]), "decision nodes")
    print("Matched", hashlib.sha256(data).hexdigest())


if __name__ == "__main__":
    main()
