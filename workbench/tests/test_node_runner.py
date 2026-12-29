"""Integration checks for the local Node bridge, without providers or network."""
import json
import os
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import node_runner as runner


class NodeRunnerTests(unittest.TestCase):
    def test_data_is_stdin_and_process_gets_no_hooks_or_provider_settings(self):
        program = """
        const data = require('node:fs').readFileSync(0, 'utf8');
        console.log(JSON.stringify([data, process.argv.slice(1),
          'NODE_OPTIONS' in process.env, 'NODE_PATH' in process.env,
          'DEMO_PROVIDER' in process.env]));
        """
        payload = "quotes ' and newlines\nwith punctuation > &"
        env = {"NODE_OPTIONS": "--not-a-real-option", "NODE_PATH": ".", "DEMO_PROVIDER": "test"}
        with patch.dict(os.environ, env):
            result = runner.node_output(
                ["-e", program, "--literal"], cwd=runner.ROOT, stdin_data=payload.encode("utf-8")
            )
        self.assertEqual(json.loads(result), [payload, ["--literal"], False, False, False])

    def test_no_relative_search_or_unknown_scripts(self):
        with patch.dict(os.environ, {"PATH": "."}), self.assertRaises(FileNotFoundError):
            runner.node_executable()
        for args in ([], ["-e"], ["other.cjs"], ["--require", "other.js"]):
            with self.subTest(args=args), self.assertRaises(ValueError):
                runner.run_node(args, cwd=runner.ROOT)

    def test_bounds_both_streams_and_stops_slow_checkers(self):
        with patch.object(runner, "MAX_OUTPUT", 100):
            for stream in ("stdout", "stderr"):
                program = f"process.{stream}.write('a'.repeat(512000))"
                with self.subTest(stream=stream), self.assertRaisesRegex(ValueError, "output limit"):
                    runner.run_node(["-e", program], cwd=runner.ROOT, timeout=5)
        with self.assertRaises(TimeoutError):
            runner.run_node(["-e", "setInterval(()=>{},5000)"], cwd=runner.ROOT, timeout=0.1)

    def test_concurrent_streams_and_exit_codes(self):
        program = """
        process.stdout.write('a'.repeat(300000));
        process.stderr.write('b'.repeat(300000));
        process.exitCode = 4;
        """
        result = runner.run_node(["-e", program], cwd=runner.ROOT, check=False,
                                 capture_output=True, text=True, timeout=10)
        self.assertEqual((result.returncode, len(result.stdout), len(result.stderr)),
                         (4, 300000, 300000))
        with self.assertRaisesRegex(OSError, "exit code 4"):
            runner.run_node(["-e", program], cwd=runner.ROOT)

    def test_cannot_run_known_file_from_an_unrelated_folder(self):
        with self.assertRaises(ValueError):
            runner.run_node(["framing_audit.cjs"], cwd=runner.ROOT.parent)


if __name__ == "__main__":
    unittest.main()
