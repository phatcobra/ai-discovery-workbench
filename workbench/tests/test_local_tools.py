"""Process isolation and original fixture stream checks without external calls."""
import asyncio
import io
import os
import random
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import fixture_stream as fixtures
import local_tools as tools


class LocalTools(unittest.TestCase):
    def test_no_implicit_input_or_provider_settings(self):
        command = [sys.executable, "-I", "-B", "-c",
                   "import os,sys;print('EXAMPLE_PROVIDER' in os.environ, len(sys.stdin.buffer.read()))"]
        with patch.dict(os.environ, {"EXAMPLE_PROVIDER": "synthetic"}):
            result = tools.run_tool(command, cwd=ROOT, timeout=8)
        self.assertEqual(result.stdout.strip(), b"False 0")
        self.assertEqual(result.stderr, b"")

    def test_no_shell_and_redacted_diagnostics(self):
        sample = "example argument && echo unexpected"
        program = "import sys;print(sys.argv[1]);print(sys.argv[1],file=sys.stderr);sys.exit(5)"
        command = [sys.executable, "-I", "-B", "-c", program, sample]
        result = tools.run_tool(command, cwd=ROOT, timeout=8, check=False)
        self.assertEqual(result.stdout.decode().strip(), sample)
        self.assertEqual(result.stderr.decode().strip(), sample)
        self.assertNotIn(sample, repr(result))
        with self.assertRaisesRegex(OSError, "exit code 5") as error:
            tools.run_tool(command, cwd=ROOT, timeout=8)
        self.assertNotIn(sample, str(error.exception))

    def test_reject_bad_paths_and_unbounded_settings(self):
        with patch.object(asyncio, "create_subprocess_exec") as launch:
            for command in ([], ["python"], [str(Path(__file__).resolve())]):
                with self.subTest(command=command), self.assertRaises((ValueError, FileNotFoundError)):
                    tools.run_tool(command, cwd=ROOT, timeout=10)
            for limit, timeout in ((1, 0), (5, float("inf")), (0, 1), (tools.MAX_OUTPUT+1, 2)):
                with self.subTest(limit=limit, timeout=timeout), self.assertRaises(ValueError):
                    tools.run_tool([sys.executable], cwd=ROOT, timeout=timeout, limit=limit)
            launch.assert_not_called()

    def test_log_preserves_both_streams_but_keeps_no_copy(self):
        code = "import sys;print('first',flush=True);print('second',file=sys.stderr);sys.exit(7)"
        command = [sys.executable, "-I", "-B", "-c", code]
        log = io.BytesIO()
        result = tools.run_tool(command, cwd=ROOT, timeout=8, log=log, check=False)
        self.assertEqual((result.returncode, result.stdout, result.stderr), (7, b"", b""))
        self.assertEqual(log.getvalue().splitlines(), [b"first", b"second"])
        with self.assertRaisesRegex(ValueError, "output limit"):
            tools.run_tool(command, cwd=ROOT, timeout=8, log=io.BytesIO(), limit=8)

    def test_synchronous_adapter_under_an_active_event_loop(self):
        async def host():
            return tools.run_tool([sys.executable, "-I", "-B", "-c",
                                   "import sys;print(len(sys.stdin.buffer.read()))"],
                                  cwd=ROOT, timeout=10, stdin_data=b"test")

        self.assertEqual(asyncio.run(host()).stdout.strip(), b"4")


class FixtureTests(unittest.TestCase):
    def test_preserves_each_first_draw_and_global_state(self):
        before = random.getstate()
        self.assertEqual(len(fixtures.STREAMS), 11)
        for cohort, (_, first) in fixtures.STREAMS.items():
            with self.subTest(cohort=cohort):
                self.assertEqual(fixtures.FixtureStream(cohort).getrandbits(64), first)
        self.assertEqual(before, random.getstate())

    def test_corrupted_seed_fails_before_any_case_is_used(self):
        with patch.dict(fixtures.STREAMS, {"changed": (71, 0)}), self.assertRaises(ValueError):
            fixtures.FixtureStream("changed")
        with self.assertRaises(TypeError):
            fixtures.FixtureStream("policy").seed(None)
        with self.assertRaises(KeyError):
            fixtures.FixtureStream("unknown")
