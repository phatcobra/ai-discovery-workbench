"""Cross-check every fixed, conditional and extra control simulation with a second interpreter."""
import json
import sys
from pathlib import Path

import pool_oracle as O

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from node_runner import run_node

ROOT = Path(__file__).resolve().parents[1]


def require(ok):
    if not ok:
        raise AssertionError("Pool comparison changed")


def verify():
    driver = """
const problems = ["backup","long"].flatMap(k=>require("./tests/"+k+"_problems.json"));
require("./pool-check").replay(problems).then(x=>process.stdout.write(JSON.stringify(x)))
"""
    got = json.loads(run_node(["-e",driver],cwd=ROOT,capture_output=True,
                                    check=True,timeout=60).stdout)
    oracle = O.study()
    checked, paths, controls = 0, 0, 0
    for result, expected in zip(got["results"],oracle["problems"],strict=True):
        require(result["map"] == expected["map"])
        require([r["s"] for r in result["cases"]] == expected["probes"])
        require([r["word"] for r in result["entries"]] == expected["words"])
        require([r["matrix"] for r in result["entries"]] == expected["matrix"])
        raw = result["problem"]
        caps = [s["cap"] for s in raw["stocks"]]
        def matrix(word, *, raw=raw, expected=expected, caps=caps):
            steps = [raw["actions"][expected["map"][i]-1] for i in word]
            return [O.passes(steps,s,caps) for s in expected["probes"]]
        checked += sum(map(len,expected["matrix"]))
        control_rows = [[], *([i,i] for i in range(len(expected["map"])))]
        require([c["word"] for c in result["controls"]] == control_rows)
        extra = [matrix(w) for w in control_rows]
        require([c["matrix"] for c in result["controls"]] == extra)
        controls += sum(map(len,extra))
        for row in result["conditional"]:
            a,b = row["paths"]
            require(a["word"] == b["word"][:1] and len(b["word"])==2)
            require(a["matrix"] == matrix(a["word"]) and b["matrix"] == matrix(b["word"]))
            require(row["matrix"] == [p and q for p,q in zip(a["matrix"],b["matrix"],strict=True)])
            paths += 2*len(expected["probes"])
        for j,case in enumerate(result["cases"]):
            wins = [w for w,m in zip(expected["words"],expected["matrix"],strict=True) if m[j]]
            winners = wins + [w for w,m in zip(control_rows,extra,strict=True) if m[j]]
            require(case["all"] == bool(wins))
            require(case["full"] == bool(winners))
            combine = bool(winners) and all(len(set(w))==2 for w in winners)
            require(case["mustCombine"] == combine)
            require(case["uniqueOrder"] == (combine and len(winners)==1))
    expected = {"plans": 282,"listed": 66,"conditional": 216,"unbound": 1032,"tests": 3928,"passed": 122,
                    "cases": 219,"shown": 38,"all": 57,"ordinary": 44,"full": 63,"mustCombine": 19,
                    "uniqueOrder": 6,"shownBase": 4,"allBase": 7,"fullBase": 8}
    require(got["totals"] == expected)
    print("Cross-checked",checked,"fixed-order outcomes,",controls,"controls,",paths,"conditional branch outcomes.")
    print(expected)


if __name__=="__main__":
    verify()
