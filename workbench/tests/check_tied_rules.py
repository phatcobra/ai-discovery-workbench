"""Independently check all optimum scores, predictions and returned witnesses.

From workbench run python -B tests/check_tied_rules.py. Only synthetic development
data is generated. No stored evidence, network, browser, model or holdout access.
"""
from bisect import bisect_left
from collections import Counter
from decimal import Decimal
from itertools import combinations
import json
from pathlib import Path
import subprocess

import tied_rule_oracle as oracle


ROOT = Path(__file__).resolve().parents[1]
MODES = ("single", "rank", "difference")
DRIVER = """
const {fit}=require('./rule-set');
const rows=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
for(const {task, query, budget} of rows) {
  for(const mode of ['single','rank','difference']) {
    const model=fit(task,{mode,budget});
    const predictions=[false,true].map(gaps=>model.predict(query,{gaps,witness:true}));
    console.log(JSON.stringify({summary:model.summary,features:model.features,predictions}));
  }
}
"""


def require(ok, message):
    if not ok:
        raise AssertionError(message)


def check_witnesses(data, mode, gaps, expected, features, result):
    """Replay the actual cut values in each witness, including within-gap cuts."""
    task = data["task"]
    m = len(task["signals"])
    rows = task["cases"]
    columns = [sorted(Decimal(r["values"][i]) for r in rows) for i in range(m)]
    query = list(map(Decimal, data["query"]))
    outside = [i for i, x in enumerate(query) if x < columns[i][0] or x > columns[i][-1]]
    require(result["outside"] == outside, "Incorrect extrapolation flags")
    pairs = list(combinations(range(m), 2)) if mode != "single" else []
    require(features == [[i] for i in range(m)]+list(map(list, pairs)), "Unexpected axes")

    def project(values):
        raw = list(map(Decimal, values))
        ranks = [bisect_left(c, x) for c, x in zip(columns, raw)]
        v = ranks if mode == "rank" else raw
        return raw + [v[i]-v[j] for i, j in pairs]

    xs = [project(r["values"]) for r in rows]
    point = project(query)
    witnesses = result["examples"]
    require(sorted(e["action"] for e in witnesses) == expected["choices"],
            "A supported choice is missing a unique witness")
    for witness in witnesses:
        predictions = {}
        leaves = []
        def visit(tree, ids, trace):
            require(bool(ids), "A split sent all training rows to one child")
            if type(tree) is int:
                require(0 <= tree < len(task["actions"]), "Invalid action")
                predictions.update((i, tree) for i in ids)
                if trace:
                    leaves.append((tree, ids))
                return 0
            axis, cut, left, right = tree
            require(type(axis) is int and 0 <= axis < len(features), "Invalid axis")
            threshold = Decimal(cut)
            if not gaps:
                require(threshold in {xs[i][axis] for i in ids}, "Cut absent from this node")
            low = [i for i in ids if xs[i][axis] <= threshold]
            high = [i for i in ids if xs[i][axis] > threshold]
            return (1 + visit(left, low, trace and point[axis] <= threshold)
                    + visit(right, high, trace and point[axis] > threshold))

        size = visit(witness["tree"], list(range(len(rows))), True)
        require(size == expected["size"], "Wrong witness size")
        require(leaves == [(witness["action"], sorted(witness["indices"]))],
                "Query reached a different leaf or action")
        for ids, target in ((range(len(rows)), expected), (leaves[0][1], witness["local"])):
            tally = Counter(rows[i]["outcomes"][predictions[i]] for i in ids)
            require([tally["yes"], tally["no"], tally["?"]] ==
                    [target["yes"], target["no"], target["unknown"]], "Wrong score")
        require(witness["local"]["size"] == 0, "Expected a leaf score")
    return len(witnesses)


def run(seed=120296, count=240):
    data = list(oracle.tasks(seed, count))
    result = subprocess.run(["node", "-e", DRIVER], input=json.dumps(data), cwd=ROOT,
                            capture_output=True, text=True, check=True, timeout=120)
    lines = result.stdout.splitlines()
    require(len(lines) == len(data)*len(MODES), "Missing fits")
    totals = Counter()
    for i, trial in enumerate(data):
        for j, mode in enumerate(MODES):
            entry = json.loads(lines[i*len(MODES)+j])
            require(len(entry["predictions"]) == 2, "Missing gap setting")
            earlier = None
            for gaps, answer in zip((False, True), entry["predictions"]):
                try:
                    expected = oracle.solve(**trial, mode=mode, gaps=gaps)
                    for field, value in expected.items():
                        actual = answer[field] if field == "choices" else entry["summary"][field]
                        require(value == actual, f"{field} expected {value}, got {actual}")
                    totals["witnesses"] += check_witnesses(
                        trial, mode, gaps, expected, entry["features"], answer)
                    choices = set(answer["choices"])
                    if earlier is not None:
                        require(earlier <= choices, "Allowing gaps lost a possible answer")
                        totals["expanded"] += int(earlier < choices)
                    earlier = choices
                    totals["checks"] += 1
                    totals["ambiguous"] += int(len(choices) > 1)
                except Exception as exc:
                    raise AssertionError(f"Case {i} {mode} gaps={gaps}: {trial!r}") from exc
    return dict(totals)


if __name__ == "__main__":
    print(json.dumps(run(), sort_keys=True))
