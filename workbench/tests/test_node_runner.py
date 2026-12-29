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
                ["-e", program, "--literal"], cwd=runner.ROOT, input=payload.encode("utf-8")
            )
        self.assertEqual(json.loads(result), [payload, ["--literal"], False, False, False])

    def test_no_relative_search_or_unknown_scripts(self):
        with patch.dict(os.environ, {"PATH": "."}):
            with self.assertRaises(FileNotFoundError):
                runner.node_executable()
        for args in ([], ["-e"], ["other.cjs"], ["--require", "other.js"]):
            with self.subTest(args=args), self.assertRaises(ValueError):
                runner.run_node(args, cwd=runner.ROOT)

    def test_cannot_run_known_file_from_an_unrelated_folder(self):
        with self.assertRaises(ValueError):
            runner.run_node(["framing_audit.cjs"], cwd=runner.ROOT.parent)


if __name__ == "__main__":
    unittest.main()
