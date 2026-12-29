"""Four deterministic, training-only policies for fully observed action outcomes.

An action wins a vote for each example where it succeeds. Multiple actions can
win on one example, and an impossible example gives no votes. Ties go to more
successes across all training examples, then the lower action index.

The two trees choose the split anywhere in the current tree that maximizes
additional training successes. Ties favor the largest reduction in summed
binary Gini impurity across actions (weighted by sample count), then the
largest smaller child, leftmost leaf, lower feature index and lower midpoint.
Zero-gain splits are allowed on imperfect leaves with varying outcomes, even
at zero impurity reduction, to allow interactions such as XOR. Limits count
internal nodes across the whole tree. Leaves are action indices. Internal
nodes store [feature index, twice the midpoint, left, right], with equality
going left. All decisions use exact arithmetic on integer inputs.

Nearest neighbor divides each feature by its training range, ignores constant
features and pools votes across exact ties for minimum Euclidean distance.
"""
from fractions import Fraction
from math import lcm


def _votes(outcomes, ids):
    return [sum(outcomes[i][a] for i in ids) for a in range(3)]


def _choice(votes, totals):
    return max(range(3), key=lambda a: (votes[a], totals[a], -a))


def _purity(votes, size):
    # Up to a constant and factor of two, negative weighted binary Gini.
    return Fraction(sum(n * n for n in votes), size)


def _tree(x, y, totals, limit):
    leaves = {(): list(range(len(x)))}
    splits = {}
    for _ in range(limit):
        best = None
        # Strict comparison retains the first tied leaf, feature and midpoint.
        for path, ids in sorted(leaves.items()):
            before = _votes(y, ids)
            size = len(ids)
            if max(before) == size or not any(0 < n < size for n in before):
                continue
            parent = _purity(before, size)
            for feature in range(len(x[0])):
                values = sorted({x[i][feature] for i in ids})
                for low, high in zip(values, values[1:]):
                    cut = low + high
                    left, right = [], []
                    for i in ids:
                        (left if 2 * x[i][feature] <= cut else right).append(i)
                    lv = _votes(y, left)
                    rv = [a - b for a, b in zip(before, lv)]
                    gain = max(lv) + max(rv) - max(before)
                    purity = _purity(lv, len(left)) + _purity(rv, len(right)) - parent
                    rank = (gain, purity, min(len(left), len(right)))
                    if best is None or rank > best[0]:
                        best = rank, path, feature, cut, left, right
        if best is None:
            break
        _, path, feature, cut, left, right = best
        splits[path] = (feature, cut)
        del leaves[path]
        leaves[path + (0,)] = left
        leaves[path + (1,)] = right

    def build(path):
        if path in leaves:
            return _choice(_votes(y, leaves[path]), totals)
        feature, cut = splits[path]
        return [feature, cut, build(path + (0,)), build(path + (1,))]

    return build(())


def fit(X, Y):
    """Fit all baselines from the same aligned rows. Return JSON-compatible data."""
    x = [list(row) for row in X]
    y = [list(row) for row in Y]
    if not x or len(x) != len(y):
        raise ValueError("Supply at least one aligned training example.")
    width = len(x[0])
    if width not in (2, 3) or any(len(row) != width or any(type(v) is not int for v in row) for row in x):
        raise ValueError("Use two or three integer features for every example.")
    if any(len(row) != 3 or any(type(v) is not bool for v in row) for row in y):
        raise ValueError("Supply a boolean outcome for each of three actions.")
    totals = _votes(y, range(len(y)))
    spans = [max(column) - min(column) for column in zip(*x)]
    scale = lcm(*(span for span in spans if span))
    weights = [(scale // span) ** 2 if span else 0 for span in spans]
    return {
        "fixed": _choice(totals, totals),
        "stump": _tree(x, y, totals, 1),
        "greedy": _tree(x, y, totals, 3),
        "nearest": {"x": x, "y": y, "weights": weights, "totals": totals},
    }


def predict(key, model, x):
    """Select a zero-based action using one fitted policy and a pre-choice row."""
    if len(x) not in (2, 3) or any(type(v) is not int for v in x):
        raise ValueError("Expected integer features.")
    if key in ("fixed", "stump", "greedy"):
        node = model
        while isinstance(node, list):
            feature, cut, left, right = node
            node = left if 2 * x[feature] <= cut else right
        return node
    if key != "nearest":
        raise ValueError("Unknown baseline.")
    if len(x) != len(model["weights"]):
        raise ValueError("Expected one value per training feature.")
    distances = [
        sum(w * (a - b) ** 2 for w, a, b in zip(model["weights"], row, x))
        for row in model["x"]
    ]
    best = min(distances)
    tied = [i for i, d in enumerate(distances) if d == best]
    return _choice(_votes(model["y"], tied), model["totals"])
