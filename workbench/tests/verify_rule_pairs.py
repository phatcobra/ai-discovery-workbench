"""Check the single and paired observation replay against the public training file.

Run with python -B tests/verify_rule_pairs.py in an environment with PyArrow.
Uses the independent parser and classic forward-chaining oracle for starting
theories. Every possible intervention gets its own bit in a parallel replay.
"""
import json
from collections import Counter, defaultdict
from hashlib import sha256
from itertools import combinations
from pathlib import Path

if __package__:
    from . import verify_rule_data as oracle
else:
    import verify_rule_data as oracle


ROOT = Path(__file__).resolve().parents[1]


def evaluate(start, rules, inputs_only=False):
    # One bit per complete, signed observation. For each potential test keep
    # its two or four bits together, including branches that later conflict.
    eligible = sorted({abs(x) for body, _ in rules for x in body} -
                      {abs(x) for x in start})
    if inputs_only:
        heads = {abs(head) for _, head in rules}
        eligible = [atom for atom in eligible if atom not in heads]
    tests = []
    introduced = defaultdict(int)
    position = 0
    for length in (1, 2):
        group = {}
        for atoms in combinations(eligible, length):
            width = 2 ** length
            group[atoms] = ((1 << width) - 1) << position
            for branch in range(width):
                for j, atom in enumerate(atoms):
                    value = atom if branch & (1 << j) else -atom
                    introduced[value] |= 1 << (position + branch)
            position += width
        tests.append(group)
    single, pair = tests
    all_bits = (1 << position) - 1
    one = sum(single.values())
    two = sum(pair.values())
    oracle.require(one | two == all_bits and not (one & two), "Bad bit allocations")
    proof = introduced.copy()
    for x in start:
        proof[x] = all_bits
    changed = True
    while changed:
        changed = False
        for body, head in rules:
            mask = all_bits
            for p in body:
                mask &= proof[p]
            if mask & ~proof[head]:
                changed = True
                proof[head] |= mask
    inconsistent = 0
    for x in list(proof):
        inconsistent |= proof[x] & proof[-x]
    return eligible, introduced, proof, inconsistent, single, pair, one, two


def count_columns(data, claim, rules, counts, diagnostics):
    eligible, introduced, proof, bad, single, pair, one, two = data
    direct = {abs(x) for body, head in rules if abs(head) == abs(claim) for x in body}
    forbidden = introduced[claim] | introduced[-claim]
    direct_mask = one | two
    for atom in eligible:
        if atom not in direct:
            direct_mask &= ~(introduced[atom] | introduced[-atom])
    valid = ~(forbidden | bad)
    yes = proof[claim] & valid
    no = proof[-claim] & valid
    resolved = yes | no
    for prefix, mask in (("one", one), ("two", two)):
        allowed = mask & ~forbidden
        counts[prefix + "_yes"] += (yes & allowed).bit_count()
        counts[prefix + "_no"] += (no & allowed).bit_count()
        counts[prefix + "_conflict"] += (bad & allowed).bit_count()
        counts[prefix + "_open"] += (allowed & ~(resolved | bad)).bit_count()
        diagnostics[prefix + "_branches"] += allowed.bit_count()

    # Remove all two-fact scenarios for which the very same signed fact alone
    # already proves a verdict. In this monotone system an inconsistency cannot
    # be resolved by an additional fact.
    minimal = two & resolved
    for atom in eligible:
        for sign in (atom, -atom):
            if introduced[sign] & one & resolved:
                minimal &= ~introduced[sign]
    diagnostics["minimal_signed_pairs"] += minimal.bit_count()
    diagnostics["minimal_supports"] += (minimal & yes).bit_count()
    diagnostics["minimal_refutations"] += (minimal & no).bit_count()

    for label, bits in (("one", one), ("direct", direct_mask),
                        ("pairMinimal", minimal), ("all", one | two)):
        a, b = bool(bits & yes), bool(bits & no)
        counts[label + "Count"] += a + b
        category = ("neither", "onlyYes", "onlyNo", "both")[a + 2*b]
        counts[label + "_" + category] += 1
    for verdict in (yes, no):
        counts["pairOnlySides"] += bool(verdict) and not (one & verdict)
        counts["beyondDirect"] += bool(verdict) and not (direct_mask & verdict)

    split = {x for (x,), bits in single.items() if bits & yes and bits & no}
    decisive_pairs = 0
    if two & yes and two & no:
        for (x, y), bits in pair.items():
            if x in split or y in split:
                continue
            if bits & yes and bits & no and not (bits & ~resolved):
                decisive_pairs += 1
    decisive = bool(split or decisive_pairs)
    counts["decisiveSingleTests"] += len(split)
    counts["decisiveSingle"] += bool(split)
    counts["decisivePairTests"] += decisive_pairs
    counts["decisive"] += decisive
    counts["bothNoTest"] += bool(yes and no) and not decisive


def verify(inputs_only=False):
    original = json.loads((ROOT / ("fact-inputs.json" if inputs_only else "fact-study.json")).read_bytes())
    oracle.require(original["source"] == oracle.DIGEST, "Source digest changed")
    oracle.require(original["plan"] == sha256((ROOT / "FACTS-PLAN.md").read_bytes()).hexdigest(),
                   "Plan digest changed")
    totals = defaultdict(Counter)
    diagnostics = Counter()
    for row in oracle.corpus():
        table = totals[row["id"].split("-")[0]]
        given, rules, queries = oracle.ground(row)
        start = oracle.closure(given, rules)
        oracle.require(not oracle.conflict(start), "Inconsistent initial theory")
        replay = evaluate(start, rules, inputs_only)
        table["theories"] += 1
        for atom, expected, _ in queries:
            actual = oracle.status(start, atom)
            inverse = oracle.status(start, -atom)
            oracle.require(inverse == ("Unknown" if actual == "Unknown" else not actual),
                           "Inconsistent inversion")
            table["questions"] += 1
            table["errors"] += actual != expected
            table[{True: "yes", False: "no", "Unknown": "open"}[actual]] += 1
            if expected == "Unknown":
                count_columns(replay, atom, rules, table, diagnostics)

    total = Counter()
    for table in totals.values():
        total.update(table)
    totals["total"] = total
    differences = {}
    oracle.require(set(totals) == set(original["counts"]), "Wrong theory families")
    for family, counted in totals.items():
        ref = Counter(original["counts"][family])
        for name in counted.keys() | ref.keys():
            if counted[name] != ref[name]:
                differences[family + "." + name] = (counted[name], ref[name])
    print("Scenario counts", json.dumps(diagnostics, sort_keys=True))
    print("Results", json.dumps(total, sort_keys=True))
    oracle.require(not differences, f"Recomputed vs recorded differences {differences}")
    oracle.require(not total["errors"] and not original["errors"], "Label disagreement")
    print("Matched all four theory families, totals and question keys.")
    return totals, diagnostics


if __name__ == "__main__":
    verify()
    verify(True)
