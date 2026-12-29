"""Independent forward chaining on the pinned ProofWriter open-world training data.

Run with an existing PyArrow environment from workbench using
python -B tests/verify_rule_data.py. Reads one local training file only.
Prints aggregate comparisons. No model, network, downloads or output files.
"""
from collections import Counter
import hashlib
import json
from pathlib import Path
import re


SOURCE = Path(__file__).resolve().parents[2] / "work" / "proof-train-d3.parquet"
DIGEST = "d0aa84364fb262ac8dad1685cc27f48b45593cda66852cbcbcd706ddb2527c20"
ATOM = re.compile(r'\("([^"]+)" "([^"]+)" "([^"]+)" "([+~-])"\)')
VARIABLES = {"someone", "something"}


def require(value, reason):
    if not value:
        raise ValueError(reason)


def corpus():
    import pyarrow.parquet as pq

    require(hashlib.sha256(SOURCE.read_bytes()).hexdigest() == DIGEST, "Wrong training file")
    cols = ["id", "NFact", "NRule", "maxD", "triples", "rules", "questions"]
    for batch in pq.ParquetFile(SOURCE).iter_batches(
            batch_size=96, columns=cols, use_threads=False):
        for row in batch.to_pylist():
            for field in ("triples", "rules", "questions"):
                row[field] = json.loads(row[field])
            require(len(row["triples"]) == row["NFact"] and
                    len(row["rules"]) == row["NRule"], "Wrong number of inputs")
            yield row


def literal(text):
    match = ATOM.fullmatch(text)
    require(match and match[4] in "+-" and match[1] not in VARIABLES, "Invalid literal")
    return match.groups()


def ground(row):
    # Use names from facts/rules only. The questions never add an entity.
    original = [literal(t["representation"]) for t in row["triples"].values()]
    clauses = []
    symbols = original.copy()
    for rule in row["rules"].values():
        s = rule["representation"]
        require(ATOM.sub("A", s) in ("((A) -> A)", "((A A) -> A)"), "Invalid rule")
        atoms = ATOM.findall(s)
        require(all(t[3] in "+~" for t in atoms[:-1]) and atoms[-1][3] in "+-",
                "Wrong notation for a rule sign")
        clauses.append(atoms)
        symbols.extend(atoms)
    people = {t[0] for t in symbols if t[0] not in VARIABLES}
    people.update(t[2] for t in symbols if t[1] != "is")
    require(people and not (people & VARIABLES), "Missing or unbound entity")
    index = {}

    def encode(term, bind=None):
        who, relationship, target, sign = term
        if who in VARIABLES:
            who = bind
        require(who in people, "Unrecognized subject")
        n = index.setdefault((who, relationship, target), 1 + len(index))
        # An explicit negative premise (~) requires the corresponding negative
        # fact (-). Lack of a positive proof is insufficient.
        return n if sign == "+" else -n

    given = {encode(x) for x in original}
    rules = set()
    for atoms in clauses:
        variables = {x[0] for x in atoms} & VARIABLES
        require(len(variables) <= 1, "Unsupported rule with multiple variables")
        for binding in people if variables else [None]:
            *body, head = (encode(x, binding) for x in atoms)
            rules.add((frozenset(body), head))
    queries = [(encode(literal(x["representation"])), x["answer"], x["QDep"])
               for x in row["questions"].values()]
    return given, rules, queries


def closure(given, rules):
    # Synchronous layers record shortest parallel derivation depth. Cycles
    # only propagate information from an actual starting fact.
    depth = {x: 0 for x in given}
    level = 0
    while True:
        unlocked = {head for body, head in rules if head not in depth and body <= depth.keys()}
        if not unlocked:
            return depth
        level += 1
        depth.update(dict.fromkeys(unlocked, level))


def conflict(proof):
    return any(-x in proof for x in proof)


def status(proof, claim):
    if claim in proof and -claim in proof:
        return "Conflict"
    if claim in proof:
        return True
    return False if -claim in proof else "Unknown"


def trials(start, rules):
    # Simulate both values once per potential observation per theory.
    missing = {abs(p) for body, _ in rules for p in body} - {abs(p) for p in start}
    for atom in sorted(missing):
        branches = []
        for value in (atom, -atom):
            result = closure(set(start) | {value}, rules)
            branches.append(None if conflict(result) else result)
        yield atom, branches


def analyze():
    summary = Counter()
    ids = set()
    key = Counter()
    depth = Counter()
    depths = Counter()
    group = Counter()
    decisive_theories = set()
    for row in corpus():
        require(row["id"] not in ids, "Repeated theory ID")
        ids.add(row["id"])
        given, rules, queries = ground(row)
        start = closure(given, rules)
        summary["conflicted_theories"] += conflict(start)
        depths[row["maxD"], max(start.values())] += 1
        measurements = list(trials(start, rules))
        summary["theory_observations"] += len(measurements)
        summary["theory_conflict_branches"] += sum(s is None for _, pair in measurements for s in pair)
        for target, answer, expected_depth in queries:
            prediction = status(start, target)
            key[answer, prediction] += 1
            if answer != "Unknown":
                depth[expected_depth, start.get(target if answer else -target)] += 1
                continue
            yes = no = separates = False
            eligible = 0
            for atom, (positive, negative) in measurements:
                if abs(target) == atom:
                    continue
                eligible += 1
                pair = tuple("Conflict" if x is None else status(x, target)
                             for x in (positive, negative))
                yes |= True in pair
                no |= False in pair
                if True in pair and False in pair:
                    separates = True
                    decisive_theories.add(row["id"])
                    summary["decisive_measurements"] += 1
                for state in pair:
                    summary["branches_" + str(state)] += 1
            summary["unknown_observations"] += eligible
            summary["unknown_without_test"] += not eligible
            summary["unknown_support"] += yes
            summary["unknown_refute"] += no
            summary["unknown_both"] += yes and no
            summary["unknown_decisive_test"] += separates
            group[yes, no, separates] += 1
    summary["decisive_theories"] = len(decisive_theories)
    require(len(ids) == 4816 and sum(key.values()) == 69388, "Incomplete training data")
    require(sum(group.values()) == 30860, "Wrong number of unknowns")
    print("Theories", len(ids), "questions", sum(key.values()))
    print("Key vs closure", key)
    print("Question depth vs closure", depth)
    print("Metadata maxD vs deepest fact", depths)
    print("Support possible, refutation possible, one decisive measurement", group)
    print(json.dumps(summary, sort_keys=True))
    require(all(a == b for a, b in key), "Question key disagreement")
    require(all(a == b for a, b in depth), "Question depth disagreement")
    require(all(a == b for a, b in depths), "Deepest fact mismatch")
    require(not summary["conflicted_theories"], "Conflicting initial theory")
    require(sum(n for k, n in summary.items() if k.startswith("branches_"))
            == 2 * summary["unknown_observations"], "Missing observation branch")
    return summary


if __name__ == "__main__":
    analyze()
