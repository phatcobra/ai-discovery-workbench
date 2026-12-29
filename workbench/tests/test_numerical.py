"""Offline tests for Promptfoo's deterministic assertion and Python test router."""
from copy import deepcopy
import importlib.util
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch


BASE = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("numerical_rules", BASE / "scorers/numerical_rules.py")
rules = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(rules)


def provider(variant="skill_current"):
    return {"kind": "deterministic", "variant": variant}


def context(check):
    return {"vars": {"check": check}}


def summary(n):
    return {"tests": n, "failures": 0, "errors": 0, "skipped": 0}


def process(value, code=0, stderr=b""):
    output = value if isinstance(value, bytes) else json.dumps(value).encode()
    return subprocess.CompletedProcess(["python"], code, output, stderr)


def controls():
    pairs = {f"change {i}": f"test_group.Case.test_{i}" for i in range(21)}
    rows = [{"change": name, "test": test, "assertion_failed": True}
            for name, test in pairs.items()]
    return dict(summary(21), witnesses=pairs), rows


class NumericalRules(unittest.TestCase):
    def check_result(self, result, metric, passed):
        self.assertIs(result["pass"], passed)
        self.assertEqual(result["score"], int(passed))
        self.assertEqual(result["namedScores"], {"deterministic_" + metric: int(passed)})
        self.assertTrue(result["reason"].strip())

    def test_untrusted_provider_and_check_values_never_launch_a_child(self):
        invalid = [
            None, "", [], "{", "null", '{"kind":"deterministic"}',
            '{"variant":"skill_current","variant":"skill_candidate","kind":"deterministic"}',
            {"kind": "behavioral", "variant": "skill_current"},
            provider("../skill_current"), provider("baseline_disabled"),
            provider("skill_current & echo injected"), provider(["skill_current"]),
        ]
        bad_contexts = [None, {}, {"vars": {}}, context("../mutation.py"),
                        context("suite --help"), context("aliases; echo injected"), context({})]
        with patch.object(rules.subprocess, "run") as run:
            for payload in invalid:
                with self.subTest(payload=payload):
                    self.check_result(rules.get_assert(payload, context("units")), "input", False)
            for ctx in bad_contexts:
                with self.subTest(ctx=ctx):
                    self.check_result(rules.get_assert(provider(), ctx), "input", False)
            run.assert_not_called()

    def test_missing_candidate_never_falls_back_to_current(self):
        with tempfile.TemporaryDirectory() as d, patch.object(rules, "ROOT", Path(d)), \
                patch.object(rules.subprocess, "run") as run:
            result = rules.get_assert(provider("skill_candidate"), context("units"))
            self.check_result(result, "units", False)
            run.assert_not_called()

    def test_routes_to_the_exact_variant_and_group_without_a_shell(self):
        for variant, folder in (("skill_current", "current"), ("skill_candidate", "candidate")):
            skill = BASE / "skills" / folder / "no-bullish-fluff"
            for check, n in (("decimal", 3), ("units", 8), ("aliases", 6), ("suite", 87)):
                with self.subTest(variant=variant, check=check), \
                        patch.object(rules.subprocess, "run", return_value=process(summary(n))) as run:
                    result = rules.get_assert(json.dumps(provider(variant)), context(check))
                    self.check_result(result, check, True)
                    self.assertIn(f"{n}/{n}", result["reason"])
                    run.assert_called_once()
                    command, = run.call_args.args
                    self.assertEqual(command[0], sys.executable)
                    self.assertIn("-I", command)
                    self.assertIn("-B", command)
                    script = "suite.py" if check == "suite" else "groups.py"
                    args = [str(BASE / "regression" / script), str(skill)]
                    if check != "suite":
                        args.append(check)
                    self.assertEqual([str(x) for x in command[-len(args):]], args)
                    self.assertIs(run.call_args.kwargs["shell"], False)
                    self.assertEqual(run.call_args.kwargs["stdin"], subprocess.DEVNULL)
                    self.assertGreater(run.call_args.kwargs["timeout"], 0)

    def test_incomplete_or_invalid_results_cannot_pass(self):
        invalid = [
            b"", b"\xff", None, [], {}, b'{"tests":3}junk',
            b'{"tests":2,"tests":3,"failures":0,"errors":0,"skipped":0}',
            summary(2), summary(4), dict(summary(3), skipped=1),
            dict(summary(3), failures=1), dict(summary(3), errors=1),
            dict(summary(3), errors=False), dict(summary(3), tests=3.0),
        ]
        for value in invalid:
            with self.subTest(value=value), \
                    patch.object(rules.subprocess, "run", return_value=process(value)):
                self.check_result(rules.get_assert(provider(), context("decimal")), "decimal", False)

    def test_nonzero_exit_overrides_valid_stdout(self):
        child = process(summary(8), code=1, stderr=b"FAIL: test_unit_scale\n")
        with patch.object(rules.subprocess, "run", return_value=child):
            result = rules.get_assert(provider(), context("units"))
            self.check_result(result, "units", False)
            self.assertIn("test_unit_scale", result["reason"])

    def test_timeout_or_unavailable_interpreter_fails(self):
        for exc in (subprocess.TimeoutExpired("python", 90), FileNotFoundError("python")):
            with self.subTest(exc=exc), patch.object(rules.subprocess, "run", side_effect=exc):
                self.check_result(rules.get_assert(provider(), context("suite")), "suite", False)

    def test_mutation_requires_a_complete_passing_preflight(self):
        clean, _ = controls()
        for bad in (dict(clean, skipped=1), summary(21), dict(clean, witnesses={}), None):
            with self.subTest(preflight=bad), \
                    patch.object(rules.subprocess, "run", return_value=process(bad)) as run:
                self.check_result(rules.get_assert(provider(), context("mutation")), "mutation", False)
                run.assert_called_once()
                self.assertEqual(run.call_args.args[0][-1], "witnesses")

    def test_mutation_requires_each_planned_test_to_catch_its_own_fault(self):
        clean, rows = controls()
        broken = deepcopy(rows)
        broken[0]["assertion_failed"] = False
        swapped = deepcopy(rows)
        swapped[0]["test"], swapped[1]["test"] = swapped[1]["test"], swapped[0]["test"]
        fabricated = [{"change": i, "test": True, "assertion_failed": True} for i in range(1, 22)]
        for label, output, ok in (("reordered", list(reversed(rows)), True),
                                  ("miss", broken, False), ("wrong test", swapped, False),
                                  ("wrong types", fabricated, False), ("missing", rows[:-1], False),
                                  ("duplicate", [rows[0]] + rows[:-1], False)):
            with self.subTest(case=label), patch.object(rules.subprocess, "run",
                    side_effect=[process(clean), process(output)]) as run:
                self.check_result(rules.get_assert(provider(), context("mutation")), "mutation", ok)
                self.assertEqual(run.call_count, 2)
                self.assertTrue(any(str(s).endswith("mutation.py") for s in run.call_args.args[0]))

    def test_real_current_targeted_groups(self):
        for group in ("decimal", "units", "aliases", "wording", "backtest", "news"):
            with self.subTest(group=group):
                result = rules.get_assert(provider(), context(group))
                self.assertTrue(result["pass"], result["reason"])
                self.check_result(result, group, True)

    def test_real_regression_is_attributed_to_the_faulty_variant(self):
        with tempfile.TemporaryDirectory() as d, patch.object(rules, "ROOT", Path(d)):
            source = BASE / "skills/current/no-bullish-fluff"
            copy = Path(d) / "skills/candidate/no-bullish-fluff"
            shutil.copytree(source, copy)
            script = copy / "scripts/news.py"
            original = script.read_text("utf8")
            guard = "if _CONTINUATION.match(text, end):"
            self.assertEqual(original.count(guard), 1)
            script.write_text(original.replace(guard, "if False:"), "utf8")
            result = rules.get_assert(provider("skill_candidate"), context("units"))
            self.check_result(result, "units", False)
            self.assertIn("FAIL:", result["reason"])


if __name__ == "__main__":
    unittest.main()
