"""Independent small-tree oracle for the fresh timing inputs. No timing rerun."""
from pathlib import Path
import json
import subprocess
from check_tied_rules import DRIVER, check_witnesses, oracle, require

ROOT = Path(__file__).resolve().parents[1]


def verify():
    path = ROOT / "rule-speed-v1/input.json"
    tasks = json.loads(path.read_bytes())["cases"]
    rows = [dict(task=c["task"], query=c["queries"][0], budget=c["budget"])
            for c in tasks if c["group"] == "Small and tied"]
    require(len(rows) == 24, "Expected the complete small workload")
    run = subprocess.run(["node", "-e", DRIVER.replace("'./rule-set'", "'./rule-fast'")],
                         cwd=ROOT, input=json.dumps(rows), text=True, capture_output=True,
                         check=True, timeout=120)
    lines = run.stdout.splitlines()
    require(len(lines) == 3*len(rows), "Incomplete fits")
    checks = witnesses = 0
    for i, row in enumerate(rows):
        for j, mode in enumerate(("single", "rank", "difference")):
            record = json.loads(lines[3*i+j])
            for gaps, result in zip((False, True), record["predictions"], strict=True):
                expected = oracle.solve(**row, mode=mode, gaps=gaps)
                for key, value in expected.items():
                    actual = result["choices"] if key == "choices" else record["summary"][key]
                    require(actual == value, f"case {i}, {mode}, {gaps}, {key} differs")
                witnesses += check_witnesses(row, mode, gaps, expected, record["features"], result)
                checks += 1
    print(f"{checks} exhaustive comparisons and {witnesses} witnesses matched")


if __name__ == "__main__":
    verify()

