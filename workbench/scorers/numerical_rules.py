"""Promptfoo Python assertion for the local, deterministic regression matrix.

Example from the workbench root:
    python -I -B scorers/numerical_rules.py skill_candidate units
"""
import argparse
import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from local_tools import run_tool

REGRESSION = ROOT / "regression"
VARIANTS = {"skill_current": "current", "skill_candidate": "candidate"}
COUNTS = {"decimal": 3, "units": 8, "aliases": 6, "wording": 6, "backtest": 6, "news": 6,
          "suite": 87, "mutation": 21}


def _unique(pairs):
    data = dict(pairs)
    if len(data) != len(pairs):
        raise ValueError("Duplicate JSON field")
    return data


def _run(script, *args, timeout=90):
    if script not in {"groups.py", "suite.py", "mutation.py"}:
        raise ValueError("Unsupported regression script")
    proc = run_tool(
        [sys.executable, "-I", "-B", "-X", "utf8", str(REGRESSION / script), *args],
        cwd=REGRESSION, stdin_data=None, timeout=timeout, limit=2 * 1024 * 1024, check=False)
    if proc.returncode:
        lines = proc.stderr.decode("utf8", "replace").splitlines()
        details = [line for line in lines if line.startswith(("FAIL:", "ERROR:", "FAILED (", "AssertionError:"))]
        summary = " | ".join(details[:4] or lines[-3:])[:700]
        raise ValueError(f"{script} exited {proc.returncode}. {summary or 'No diagnostics.'}")
    return json.loads(proc.stdout.decode("utf8"), object_pairs_hook=_unique)


def _passed(summary, expected):
    if (not isinstance(summary, dict) or any(type(n) is not int for n in summary.values())
            or summary != {"tests": expected, "failures": 0, "errors": 0, "skipped": 0}):
        raise ValueError(f"Missing or inconsistent result. Expected {expected} tests and zero skips.")


def evaluate(variant, check):
    if variant not in VARIANTS or check not in COUNTS:
        raise ValueError("Unsupported skill variant or test group")
    base = ROOT / "skills" / VARIANTS[variant] / "no-bullish-fluff"
    if os.environ.get("NBF_JOB"):
        base = Path(os.environ["NBF_JOB"]) / "skills" / variant / "no-bullish-fluff"
    if not (base / "SKILL.md").is_file() or not (base / "scripts" / "audit.py").is_file():
        raise ValueError("Missing skill entry point or checker")
    n = COUNTS[check]
    if check == "mutation":
        controls = _run("groups.py", base, "witnesses")
        witnesses = controls.pop("witnesses", None) if isinstance(controls, dict) else None
        _passed(controls, n)
        if (not isinstance(witnesses, dict) or len(witnesses) != n or
                any(not isinstance(x, str) or not x.strip()
                    for pair in witnesses.items() for x in pair)):
            raise ValueError("Missing or inconsistent clean mutation witnesses")
        rows = _run("mutation.py", base, timeout=120)
        if (not isinstance(rows, list) or len(rows) != n or
                any(not isinstance(r, dict) or r.get("assertion_failed") is not True
                    or not isinstance(r.get("change"), str) or not isinstance(r.get("test"), str)
                    for r in rows)
                or {r["change"]: r["test"] for r in rows} != witnesses):
            raise ValueError("Incomplete mutation run, mismatched witness or missed fault")
        return f"{n}/{n} introduced faults detected after their clean controls passed"
    if check == "suite":
        summary = _run("suite.py", base, timeout=120)
    else:
        summary = _run("groups.py", base, check)
    _passed(summary, n)
    extra = " including 3,000 seeded decimal trials and 240 integer comparisons" if check == "decimal" else ""
    return f"{n}/{n} tests passed{extra}. No skips."


def get_assert(output, context):
    """Only run a known test group against a designated workbench copy of the skill."""
    metric = "deterministic_input"
    try:
        payload = json.loads(output, object_pairs_hook=_unique) if isinstance(output, str) else output
        if not isinstance(payload, dict) or payload.get("kind") != "deterministic":
            raise ValueError("Expected the deterministic provider response")
        variant = payload["variant"]
        check = context["vars"]["check"]
        if check not in COUNTS or variant not in VARIANTS:
            raise ValueError("Unknown deterministic check or skill variant")
        metric = "deterministic_" + check
        reason = f"{variant} / {check} / " + evaluate(variant, check)
        ok = True
    except TimeoutError:
        ok, reason = False, "Test deadline expired. No completed evaluation."
    except (OSError, ValueError, TypeError, KeyError, RecursionError) as error:
        ok, reason = False, "Regression check failed. " + str(error)[:800]
    return {"pass": ok, "score": int(ok), "reason": reason, "namedScores": {metric: int(ok)}}


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("variant", choices=VARIANTS)
    p.add_argument("check", choices=COUNTS)
    args = p.parse_args()
    result = get_assert(json.dumps({"kind": "deterministic", "variant": args.variant}),
                        {"vars": {"check": args.check}})
    print(json.dumps(result))
    sys.exit(int(not result["pass"]))
