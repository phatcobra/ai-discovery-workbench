"""Exhaustive Python check of single actions and ordered unequal pairs.

This reads two fixed development fixtures. The interpreter uses the original
action rows and a Cartesian product of possible outcomes. No browser, saved
answers, ranking code, Node subprocess, network or model is involved.

study() returns the same JSON object as the command line. For each problem,
matrix[w][s] says if words[w] guarantees success on probes[s]. Index zero
is the original situation. Word indices refer to the actions list, starting
at zero. The map field gives original one-based action numbers.
"""

import json
from hashlib import sha256
from itertools import permutations, product
from pathlib import Path

HERE = Path(__file__).resolve().parent
PINS = {
    "backup": "dee06f97da9329c3579862b0102fdda7d21f7f4f286e938adf3e3e7b0175797a",
    "long": "f53a36cf85434eb89dc49d3c5e9ba79200d10cf9bbbcca50d3dfdf23c26d8ca2",
}


def numeric_order(action):
    """Match the public numbering only. The verifier never reads labels."""
    return json.dumps({"cost": action["cost"], "take": action["take"],
                           "give": sorted(action["give"], key=json.dumps)},
                      separators=(",", ":"))


def probes(problem):
    """Original, tighter budgets and a single unit change on one coordinate."""
    stocks = problem["stocks"]
    start = [item["start"] for item in stocks]
    need = [item["min"] for item in stocks]
    limit = problem["limit"]
    budgets = {limit, 0, *(limit-2**i for i in range(6) if limit > 2**i)}
    for budget in sorted(budgets, reverse=True):
        yield {"start": start.copy(), "min": need.copy(), "limit": budget}
    for i, stock in enumerate(stocks):
        for field, delta in (("start", -1), ("start", 1), ("min", 1)):
            state = {"start": start.copy(), "min": need.copy(), "limit": limit}
            state[field][i] += delta
            if 0 <= state[field][i] <= stock["cap"]:
                yield state


def passes(steps, situation, caps):
    """No intermediate shortages or oversupply are recoverable later."""
    if sum(step["cost"] for step in steps) > situation["limit"]:
        return False
    for outcomes in product(*(step["give"] for step in steps)):
        stock = situation["start"].copy()
        for step, output in zip(steps, outcomes, strict=True):
            for j, cap in enumerate(caps):
                stock[j] -= step["take"][j]
                if stock[j] < 0:
                    return False
                stock[j] += output[j]
                if stock[j] > cap:
                    return False
        if any(have < goal for have, goal in zip(stock, situation["min"], strict=True)):
            return False
    return True


def evaluate(identifier, problem):
    active = sorted((i for i, row in enumerate(problem["actions"]) if not row.get("off", False)),
                    key=lambda i: numeric_order(problem["actions"][i]))
    actions = [problem["actions"][i] for i in active]
    situations = list(probes(problem))
    caps = [s["cap"] for s in problem["stocks"]]
    words = [list(w) for size in (1, 2) for w in permutations(range(len(actions)), size)]
    matrix = [[passes([actions[i] for i in w], state, caps)
               for state in situations] for w in words]
    return {"id": identifier, "goal": problem["goal"], "actions": [a["name"] for a in actions],
                "map": [i+1 for i in active], "probes": situations, "words": words, "matrix": matrix}


def study():
    problems = []
    for family, digest in PINS.items():
        raw = (HERE / (family+"_problems.json")).read_bytes()
        if sha256(raw).hexdigest() != digest:
            raise ValueError("Changed development input for "+family)
        tasks = json.loads(raw)
        if len(tasks) != 8:
            raise ValueError("Unexpected problem count")
        for number, task in enumerate(tasks, 1):
            problems.append(evaluate(f"{family}-{number}", task))
    counts = {"problems": len(problems), "probes": 0, "plans": 0, "tests": 0, "passes": 0,
                  "solved": 0, "baseSolved": 0}
    for p in problems:
        solved = [any(column) for column in zip(*p["matrix"], strict=True)]
        counts["probes"] += len(p["probes"])
        counts["plans"] += len(p["words"])
        counts["tests"] += sum(map(len, p["matrix"]))
        counts["passes"] += sum(map(sum, p["matrix"]))
        counts["solved"] += sum(solved)
        counts["baseSolved"] += solved[0]
    return {"problems": problems, "counts": counts}


if __name__ == "__main__":
    print(json.dumps(study(), separators=(",", ":")))
