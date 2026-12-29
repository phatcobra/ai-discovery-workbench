"""Run explicitly with Python and the local VitaminC dev cache. No downloads.

The English parser supplies changed quantities and unit tags. This audit checks
the arithmetic and assignments conditional on that extraction. It cannot check
whether the two texts refer to the same entity, event or measurement.
"""
import argparse
from collections import Counter, defaultdict
from decimal import Decimal
from fractions import Fraction
import json
import operator
from pathlib import Path
import subprocess
import sys


NODE = """
const {match} = require('./edit-bounds.js');
const inputs = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
const output = inputs.map(([[a,b],[x,y]]) => {
  const base = match(a,b,x,y);
  const orders = [base, match(b,a,x,y), match(a,b,y,x), match(b,a,y,x)];
  for (const [i, answer] of orders.entries()) {
    if (!answer.hard) continue;
    for (const [key, bit] of [['claims', 1], ['notes', 2]]) {
      const expected = base[key].map(([p,q]) => i & bit ? [q,p] : [p,q]);
      if (JSON.stringify(answer[key]) !== JSON.stringify(expected))
        throw Error('Swapped condition mismatch');
    }
  }
  return [base.claims, base.notes, orders.map(t => [t.hard, t.hard ? t.mapping : null])];
});
process.stdout.write(JSON.stringify(output));
"""
OPS = {"=": operator.eq, ">": operator.gt, ">=": operator.ge,
       "<": operator.lt, "<=": operator.le}


def exact_value(condition):
    # Read the decimal digits retained in the condition before JS converted
    # them to a Number. The JS type tag may be omitted from percentage text.
    literal = condition["text"].removeprefix(condition["op"] + " ")
    suffix = "%" if condition["type"].startswith("%") else condition["type"]
    value = Fraction(literal.removesuffix(suffix))
    if value != condition["value"]:
        raise ValueError(f"Number changed during conversion {condition}")
    return value


def compare(claim, note):
    if claim["type"] != note["type"]:
        return 0
    # Both predicates are constant within each open region between cut points.
    # Test each endpoint and one exact representative of every open region.
    c, n = exact_value(claim), exact_value(note)
    probes = {c, n, min(c, n) - 1, (c + n) / 2, max(c, n) + 1}
    truths = {OPS[claim["op"]](x, c) for x in probes if OPS[note["op"]](x, n)}
    if not truths:
        raise ValueError("Unsatisfiable evidence")
    return int(truths == {True}) - int(truths == {False})


def assignment_count(options):
    # Count distinct assignments by the subset of note indices used so far.
    counts = Counter({0: 1})
    for choices in options:
        updated = Counter()
        for mask, count in counts.items():
            for j in choices:
                if not mask & (1 << j):
                    updated[mask | (1 << j)] += count
        counts = updated
    return sum(counts.values())


def audit(case, claims, notes, orders):
    direction = 0
    count = 0
    strict = []
    if (0 < len(claims) <= len(notes) <= 12
            and any(c["op"] != "=" for pair in claims for c in pair)):
        # Each cell lists the two diagonal relations then the two crossed ones.
        grid = [[(compare(a, x), compare(b, y), compare(a, y), compare(b, x))
                 for x, y in notes] for a, b in claims]
        feasible = {}
        for side, offset in [(1, 0), (-1, 2)]:
            choices = [[j for j, cell in enumerate(row) if cell[offset:offset+2] == (1, 1)]
                       for row in grid]
            if assignment_count(choices):
                feasible[side] = choices
        if len(feasible) == 1:
            side, choices = next(iter(feasible.items()))
            strict = [[j for j in indices if row[j].count(-1) == 2]
                      for row, indices in zip(grid, choices, strict=True)]
            count = assignment_count(strict)
            if count:
                direction = side
    for sign, (vote, mapping) in zip((1, -1, -1, 1), orders, strict=True):
        if vote != sign * direction:
            raise ValueError(f"{case} wrong arithmetic or swap result {orders}")
        if vote and (len(set(mapping)) != len(claims) or len(mapping) != len(claims)
                     or any(j not in strict[i] for i, j in enumerate(mapping))):
            raise ValueError(f"{case} invalid assignment {mapping}")
    return direction, count


def by_position(claims, notes):
    """Control using the first changed quantity for the first condition, etc."""
    if not (0 < len(claims) <= len(notes) <= 12 and
            any(c["op"] != "=" for pair in claims for c in pair)):
        return 0
    for direction in (1, -1):
        if all((compare(a, x), compare(b, y), compare(a, y), compare(b, x))
               == (direction, direction, -direction, -direction)
               for (a, b), (x, y) in zip(claims, notes)):
            return direction
    return 0


def labels(rows, claims, notes):
    matrix = {(r["claim"], r["evidence"]): r["label"] for r in rows}
    if len(matrix) != 4:
        raise ValueError("Duplicate cell")
    cells = [[matrix[c, e] for e in notes] for c in claims]
    supports = {(i, j) for i, row in enumerate(cells)
                for j, label in enumerate(row) if label == "SUPPORTS"}
    target = {(0, 0), (1, 1)}
    opposite = {(0, 1), (1, 0)}
    return int(supports == target) - int(supports == opposite), cells


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--show-text", action="store_true",
                        help="Include source text for disagreements and forced decisions")
    args = parser.parse_args()
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from edit_replay import ROOT, DATA, EXPECTED, anonymous, sha

    if not DATA.is_file() or sha(DATA) != EXPECTED:
        raise SystemExit(f"Expected cached dev file {DATA} with SHA-256 {EXPECTED}")
    groups = defaultdict(list)
    with DATA.open(encoding="utf8") as stream:
        for line in stream:
            row = json.loads(line)
            groups[row["case_id"]].append(row)
    groups = [g for g in groups.values() if len(g) == 4 and all(len(v) == 2 for v in anonymous(g))]
    stats = defaultdict(lambda: Counter(agree=0, disagree=0, forced=0))
    exceptions = []
    for start in range(0, len(groups), 2000):
        batch = groups[start:start+2000]
        inputs = list(map(anonymous, batch))
        run = subprocess.run(["node", "-e", NODE], cwd=ROOT, input=json.dumps(inputs).encode(),
                             stdout=subprocess.PIPE, check=True, timeout=90)
        outputs = json.loads(run.stdout, parse_float=Decimal)
        for rows, texts, (claims, notes, orders) in zip(batch, inputs, outputs, strict=True):
            case = rows[0]["case_id"]
            vote, count = audit(case, claims, notes, orders)
            goal, cells = labels(rows, *texts)
            totals = stats[rows[0]["revision_type"]]
            totals["eligible"] += 1
            totals["ambiguous"] += not goal
            pos = by_position(claims, notes)
            if goal:
                outcome = {1:"right", -1:"wrong", 0:"open"}
                totals["position_" + outcome[goal*pos] + "_search_" + outcome[goal*vote]] += 1
            else:
                totals["position_forced"] += bool(pos)
            if vote:
                totals["hard"] += 1
                totals["mapped_quantities"] += len(claims)
                totals["multiple_strict_assignments"] += count > 1
                totals[{1: "agree", -1: "disagree", 0: "forced"}[goal * vote]] += 1
                if goal:
                    other = {label for row in cells for label in row} - {"SUPPORTS"}
                    family = next(iter(other)) if len(other) == 1 else "mixed"
                    totals["decided_" + family] += 1
                if goal != vote:
                    detail = dict(case=case, labels=cells, direction=vote, mapping=orders[0][1],
                                  claims=[[v["text"] for v in pair] for pair in claims],
                                  notes=[[v["text"] for v in pair] for pair in notes])
                    if args.show_text:
                        detail["texts"] = texts
                    exceptions.append(detail)
    print(json.dumps(dict(dev=EXPECTED, matcher=sha(ROOT / "edit-bounds.js"),
                          swaps=3 * len(groups), results=stats, exceptions=exceptions), indent=2))


if __name__ == "__main__":
    sys.dont_write_bytecode = True
    main()
