"""Independent certificates for binary pressure diagnosis with at most one bad grade.

The finite model concerns a fixed response pattern. The checks make no assumption
that a real assistant has such a pattern or that collected grades meet the bound.
No calls to either the search code or the browser decoder.
"""
from collections import Counter
from itertools import combinations, product
import json
from math import comb
from pathlib import Path
import unittest


ROOT = Path(__file__).resolve().parents[1]
DEPTHS = {4: 11, 5: 11, 6: 12, 7: 12, 8: 13}


def tables(width):
    """Return each possible behavior on every setting, most significant cue first."""
    rows = list(product((0, 1), repeat=width))
    yield (0,) * len(rows)
    yield (1,) * len(rows)
    for size in (1, 2):
        for columns in combinations(range(width), size):
            projected = [tuple(row[c] for c in columns) for row in rows]
            for trigger in product((0, 1), repeat=size):
                yield tuple(int(outcome == trigger) for outcome in projected)


def transcript_demand(width, prefix, remaining):
    """Count the necessary suffixes after an all-negative prefix.

    Even an adaptive policy sees just one path when every grade is zero.
    Pad any early stop with ignored questions to get a fixed maximum length.
    For each rule that predicts only zeros so far, the remaining replies need
    room for no error or one error at any remaining step. The first difference
    between those transcripts occurs at the earlier flip, before a different
    choice of later questions could matter. A rule predicting one positive has
    already used its error. The sets for different rules must be disjoint.

    Complementing a column permutes the rules, as does reordering columns.
    Set the first row to zero and enumerate all sorted column multisets.
    Repeated rows and columns are allowed, so this even bounds policies that
    may ask the same question more than once.
    """
    def cost(positives):
        if positives == 0:
            return remaining + 1
        return int(positives == 1)

    columns = [(0, *bits) for bits in product((0, 1), repeat=prefix - 1)]
    single = [cost(c.count(0)) + cost(c.count(1)) for c in columns]

    def joint(left, right):
        counts = Counter(zip(left, right))
        return sum(cost(counts[pattern]) for pattern in product((0, 1), repeat=2))

    pairs = [[joint(a, b) for b in columns] for a in columns]

    def extend(chosen, demand):
        if len(chosen) == width:
            yield demand
            return
        for i in range(chosen[-1] if chosen else 0, len(columns)):
            increment = single[i] + sum(pairs[i][j] for j in chosen)
            yield from extend((*chosen, i), demand + increment)

    # Include both constants. The always-positive rule is already ruled out.
    return Counter(extend((), cost(0) + cost(prefix)))


def distinct_keys(items):
    obj = dict(items)
    if len(obj) != len(items):
        raise ValueError("Duplicate policy key")
    return obj


class AdaptivePressure(unittest.TestCase):
    def test_one_fewer_setting_is_impossible(self):
        minimum = {4: 17, 5: 44, 6: 67, 7: 100, 8: 141}
        for k, depth in DEPTHS.items():
            with self.subTest(cues=k):
                prefix = 6 if k == 4 else 5
                remaining = depth - 1 - prefix
                histogram = transcript_demand(k, prefix, remaining)
                self.assertEqual(sum(histogram.values()), comb(2 ** (prefix - 1) + k - 1, k))
                self.assertEqual(min(histogram), minimum[k])
                self.assertGreater(min(histogram), 2**remaining)

    def test_every_history_and_every_error_location(self):
        policies = json.loads((ROOT / "pressure-trees.json").read_bytes(),
                              object_pairs_hook=distinct_keys)
        self.assertEqual(set(policies), {str(k) for k in DEPTHS})
        for k, depth in DEPTHS.items():
            with self.subTest(cues=k):
                policy = policies[str(k)]
                self.assertEqual(policy["depth"], depth)
                choices = policy["choices"]
                rules = list(tables(k))
                self.assertEqual(len(rules), 2 + 2*k*k)
                self.assertEqual(len(set(rules)), len(rules))
                nodes, leaves = set(), {}

                def visit(history, settings, viable):
                    if len(viable) <= 1:
                        # Stop immediately when resolved or inconsistent.
                        self.assertNotIn(history, choices)
                        if viable:
                            leaves[history] = viable[0]
                        return
                    self.assertLess(len(history), depth)
                    self.assertIn(history, choices)
                    nodes.add(history)
                    setting = choices[history]
                    self.assertIs(type(setting), int)
                    self.assertIn(setting, range(2**k))
                    self.assertNotIn(setting, settings)
                    for grade in (0, 1):
                        next_viable = []
                        for index, used in viable:
                            errors = used + (rules[index][setting] != grade)
                            if errors <= 1:
                                next_viable.append((index, errors))
                        visit(history + str(grade), settings + (setting,), next_viable)

                visit("", (), [(i, 0) for i in range(len(rules))])
                self.assertEqual(nodes, set(choices), "Unreachable or redundant decisions")
                self.assertEqual(max(map(len, leaves)), depth)

                # Replay from the actual rule. A single flip can send the
                # entire remaining trial down a different sequence of settings.
                recovered = set()
                for i, truth in enumerate(rules):
                    for error_at in [None, *range(depth)]:
                        history = ""
                        while history in choices:
                            outcome = truth[choices[history]]
                            history += str(outcome ^ int(len(history) == error_at))
                        used = error_at is not None and error_at < len(history)
                        self.assertEqual(leaves[history], (i, int(used)))
                        recovered.add(history)
                self.assertEqual(recovered, set(leaves))


if __name__ == "__main__":
    unittest.main()
