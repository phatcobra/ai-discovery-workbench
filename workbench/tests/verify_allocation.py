"""Recount fixed four-list allocations from the verified local archive.

Run python -B tests/verify_allocation.py with the existing PyArrow environment.
No network access, output files, fitting or generated replies.
"""
from fractions import Fraction
from itertools import combinations, product
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import public_qa as qa


COUNTS = {"ordinary": 4, "vs": 0, "split": 2, "moreOrdinary": 3, "moreVS": 1}
SCALE = 144


def exclude(direct, aliases):
    # A missing answer leaves its position empty. Sorting is stable on ties.
    hits = {}
    for batch in direct[:20]:
        if batch and batch[0] in aliases:
            key = aliases[batch[0]]
            hits[key] = hits.get(key, 0) + 1
    return set(sorted(hits, key=hits.get, reverse=True)[:3])


def remaining(lists, aliases, excluded):
    # The first whole list uses positions 1–20 and is outside the replay.
    qa.require(len(lists) == 5, "Expected five list batches.")
    return [tuple(aliases[x] for x in batch[:20]
                  if x in aliases and aliases[x] not in excluded)
            for batch in lists[1:]]


def recount(left, right, n, budget=4):
    """Average over all equally likely subsets of list *indices*."""
    distinct = slots = draws = 0
    for a, b in product(combinations(left, n), combinations(right, budget - n)):
        chosen = a + b
        draws += 1
        distinct += len(set().union(*chosen))
        slots += sum(map(len, chosen))
    qa.require(draws == (1,4,6,4,1)[n]*(1,4,6,4,1)[budget-n], "Unexpected allocation count.")
    return [Fraction(distinct, draws), Fraction(slots, draws)]


def source_pairs():
    raw = (qa.CACHE / "manifest.json").read_bytes()
    qa.require(qa.digest(raw) == qa.MANIFEST_HASH, "Archive manifest changed.")
    manifest = json.loads(raw)
    questions = json.loads(qa.cached(qa.KEY_HASH))
    aliases = [qa.index_groups(q["answers"])[0] for q in questions.values()]
    qa.require(len(questions) == 40 and len(qa.MODELS) == 8, "Archive shape changed.")
    for model in qa.MODELS:
        tables = {}
        for method in ("Direct", "Sequence", "VS-Standard"):
            meta = manifest[method + "_" + model]
            tables[method] = qa.split_rows(qa.rows(meta), method, model, questions)
        for i, question in enumerate(questions):
            banned = exclude(tables["Direct"][question], aliases[i])
            yield (model, i), remaining(tables["Sequence"][question], aliases[i], banned), \
                remaining(tables["VS-Standard"][question], aliases[i], banned)


def check_decisions(row,fold,left,right):
    """Check decisions and payoffs via every ordered choice of follow-ups."""
    rule=fold["rule"]
    totals=[Fraction(0),Fraction(0)]
    decisions=[0,0,0]
    for i,j in product(range(4),repeat=2):
        a,b=left[i],right[j]
        x,y=len(set(a)),len(set(b))
        all_keys=set(a+b)
        features=[x,y,y-x,x+y-len(all_keys),len(all_keys),len(a),len(b),len(b)-len(a)]
        action=(rule["action"] if "action" in rule else
                rule["high"] if features[rule["feature"]]>rule["cut"] else rule["low"])
        decisions[action]+=1
        used=[(0,i),(1,j)]
        first,second=[(0,1),(1,1),(0,0)][action]
        groups=[left,right]
        choices=[]
        for k,l in product(range(4),repeat=2):
            if (first,k) in used or (second,l) in used or (first,k)==(second,l):continue
            merged=a+b+groups[first][k]+groups[second][l]
            choices.append([len(set(merged)),len(merged)])
        for metric in (0,1):
            totals[metric]+=Fraction(sum(x[metric] for x in choices),16*len(choices))
    qa.require(decisions==row["decisions"],"Adaptive action count mismatch.")
    qa.require(row["adaptive"]==[v*SCALE for v in totals],"Adaptive score mismatch.")


def main():
    path = qa.ROOT / "allocation-results.json"
    smaller = json.loads((qa.ROOT/"budget-counts.json").read_bytes())["rows"]
    budgets = {(row["model"],row["topic"]):row["budgets"] for row in smaller}
    qa.require(len(budgets)==len(smaller)==320,"Incomplete list budgets.")
    reference = None
    if path.exists():
        data = json.loads(path.read_bytes())
        rows = data["rows"]
        reference = {(row["model"], row["topic"]): row for row in rows}
        qa.require(len(reference) == len(rows) == 320, "Expected 320 unique rows.")
    totals = {key: [0, 0] for key in COUNTS}
    pairs = 0
    for pair, left, right in source_pairs():
        pairs += 1
        for n in (1,2,3):
            for count in range(n+1):
                expected=recount(left,right,count,n)
                qa.require(budgets[pair][n-1][count]==[x*SCALE for x in expected],"List budget mismatch.")
        if reference is not None:
            row=reference[pair]
            check_decisions(row,data["folds"][row["model"]+"/"+row["family"]],left,right)
        for key, n in COUNTS.items():
            values = recount(left, right, n)
            if reference is not None:
                actual = reference[pair][key]
                qa.require(all(type(v) is int for v in actual) and
                           actual == [v * SCALE for v in values],
                           f"Discrepancy at pair {pairs} for {key}.")
            for j, value in enumerate(values):
                totals[key][j] += value
    qa.require(pairs == 320, "Incorrect comparison count.")
    print("Pairs", pairs, "verified against output", 0 if reference is None else pairs)
    for key, (distinct, slots) in totals.items():
        print(key, "total expected distinct", distinct, "total expected slots", slots)


if __name__ == "__main__":
    main()
