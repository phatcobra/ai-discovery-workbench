"""Independent oracle for withdrawal of observed facts under fixed, one-way rules.

Call solve({"facts": [...], "rules": [[..., head], ...], "q": n}) on small
problems. IDs 1 and 2 are opposite literals, as are 3 and 4, and so on.
'yes' and 'no' are inclusion-minimal sets of signed fact IDs deriving each
side, even if another contradiction suspends the overall verdict. 'cuts'
are inclusion-minimal sets of original observations whose removal opens a
previously decided verdict. Removing a fact does not assert the opposite.

As a script, check the cached training data using verify_rule_data's own
parser and a simultaneous powerset calculation. No network or writes.
"""
import json
from collections import Counter, defaultdict
from itertools import combinations


def opposite(x):
    return x+1 if x % 2 else x-1


def prepare(facts, rules, queries):
    values = [*facts, *queries, *(x for rule in rules for x in rule)]
    if any(type(x) is not int or not 1 <= x <= 512 for x in values):
        raise ValueError("Invalid literal")
    if len(rules) > 256 or any(not 2 <= len(r) <= 9 for r in rules):
        raise ValueError("Invalid rule")
    return sorted(set(facts))


def verdict(q, derived):
    if any(opposite(x) in derived for x in derived):
        return "conflict"
    return "yes" if q in derived else "no" if opposite(q) in derived else "open"


def ordered(sets):
    return sorted((sorted(s) for s in sets), key=lambda x: (len(x), x))


def solve(case):
    """Enumerate and forward-chain every observation subset for small inputs."""
    q, rules = case["q"], case["rules"]
    facts = prepare(case["facts"], rules, [q])
    if len(facts) > 12:
        raise ValueError("Use many() with 13 to 16 facts")
    table = {}
    for size in range(len(facts)+1):
        for subset in combinations(facts, size):
            got = set(subset)
            while True:
                heads = {r[-1] for r in rules if got.issuperset(r[:-1])}
                if heads <= got:
                    break
                got.update(heads)
            table[frozenset(subset)] = got
    all_facts = frozenset(facts)
    base = verdict(q, table[all_facts])

    def minimal(predicate):
        return ordered(s for s in table if predicate(s) and
                       all(not predicate(s-{x}) for x in s))

    yes = minimal(lambda s: q in table[s])
    no = minimal(lambda s: opposite(q) in table[s])
    cuts = []
    if base in {"yes", "no"}:
        cuts = minimal(lambda s: verdict(q, table[all_facts-s]) == "open")
    return {"base": base, "yes": yes, "no": no, "cuts": cuts}


def many(facts, rules, queries):
    """Fan out over observation subsets in parallel. Bit m means subset m."""
    facts = prepare(facts, rules, queries)
    n = len(facts)
    if n > 16:
        raise ValueError("Maximum 16 distinct observed literals")
    full = (1 << n)-1
    universe = (1 << (full+1))-1
    # Column j alternates 2**j zeros and 2**j ones, starting at the low end.
    columns = []
    holds = defaultdict(int)
    for i, f in enumerate(facts):
        stride = 1 << i
        column = universe ^ (universe // ((1 << stride) + 1))
        columns.append((stride, column))
        holds[f] = column
    changed = True
    while changed:
        changed = False
        for r in rules:
            active = holds[r[0]]
            for x in r[1:-1]:
                active &= holds[x]
            if active & ~holds[r[-1]]:
                holds[r[-1]] |= active
                changed = True
    derived = {x for x, bits in holds.items() if bits >> full}

    def boundary(bits, removal):
        # Supports have no smaller successful neighbor. For removals, inspect
        # maximal unsuccessful subsets and then return their complements.
        if removal:
            bits = universe ^ bits
        keep = bits
        for stride, column in columns:
            if not keep:
                break
            if removal:
                keep &= ~((bits >> stride) & (universe ^ column))
            else:
                keep &= ~((bits << stride) & column)
        found = []
        while keep:
            low = keep & -keep
            idx = low.bit_length()-1
            if removal:
                idx ^= full
            found.append([f for i, f in enumerate(facts) if idx & (1 << i)])
            keep -= low
        return ordered(found)

    out = []
    for q in queries:
        base = verdict(q, derived)
        yes = boundary(holds[q], False)
        no = boundary(holds[opposite(q)], False)
        cuts = []
        if base in {"yes", "no"}:
            cuts = boundary(holds[q] | holds[opposite(q)], True)
        out.append({"base": base, "yes": yes, "no": no, "cuts": cuts})
    return out


def training():
    """Use the independently grounded, pinned ProofWriter training corpus."""
    from verify_rule_data import corpus, ground

    def encode(x):
        return 2*abs(x) - (x > 0)

    def stats(rows, facts, q):
        supports = [set(s) for s in rows["yes"] + rows["no"]]
        direct = q in facts or opposite(q) in facts
        cuts = rows["cuts"]
        disjoint = any(a.isdisjoint(b) for a, b in combinations(supports, 2))
        common = len(set.intersection(*supports))
        lengths = [len(s) for s in supports]
        for group in ("decided", "direct" if direct else "derived"):
            r = summary[group]
            r["questions"] += 1
            r["supports"] += len(supports)
            r["cuts"] += len(cuts)
            r["supportCount."+str(len(supports))] += 1
            r["smallestSupport."+str(min(lengths))] += 1
            r["smallestCut."+str(len(cuts[0]))] += 1
            r["differentSupportSizes"] += min(lengths) != max(lengths)
            r["anyDisjointPair"] += disjoint
            r["multipleWithSharedFact"] += len(supports) > 1 and common > 0
            r["multipleNoDisjointPair"] += len(supports) > 1 and not disjoint
            r["allShareNoFactButNoDisjointPair"] += not common and not disjoint
            r["singleFactCuts"] += common
            hist[group]["supportSizes"].update(lengths)
            hist[group]["cutSizes"].update(map(len, cuts))
            if (common > 0) != (len(cuts[0]) == 1):
                raise AssertionError("Single cut must be in every support")

    summary = defaultdict(Counter)
    hist = defaultdict(lambda: defaultdict(Counter))
    seen = set()
    for item in corpus():
        if item["id"] in seen:
            raise ValueError("Duplicate theory")
        seen.add(item["id"])
        observed, clauses, labels = ground(item)
        facts = sorted(encode(x) for x in observed)
        rules = [sorted(encode(x) for x in body)+[encode(y)] for body, y in clauses]
        queries = [encode(q) for q, _, _ in labels]
        results = many(facts, rules, queries)
        for q, (_, key, _), row in zip(queries, labels, results, strict=True):
            base = row["base"]
            if base != {True:"yes", False:"no", "Unknown":"open"}[key]:
                raise AssertionError("Mismatched reference")
            summary["labels"][base] += 1
            if base in {"yes", "no"}:
                stats(row, facts, q)
    if len(seen) != 4816 or sum(summary["labels"].values()) != 69388:
        raise AssertionError("Unexpected training count")
    return {"theories": len(seen), "summary": summary, "hist": hist}


if __name__ == "__main__":
    print(json.dumps(training(), sort_keys=True, indent=2))

