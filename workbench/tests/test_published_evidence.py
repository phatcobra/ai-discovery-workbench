"""Checks for the publication gate. Run this file with and without python -O."""
import ast
import hashlib
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import build_search


class PublicationChecks(unittest.TestCase):
    def test_changed_report_cannot_pass_with_the_recorded_digest(self):
        original = b'{"score": 2}'
        digest = hashlib.sha256(original).hexdigest()
        build_search.check_digest(original, digest, "example")
        with self.assertRaisesRegex(ValueError, "Changed input example"):
            build_search.check_digest(b'{"score": 3}', digest, "example")

    def test_failing_gate_and_optimized_python(self):
        with self.assertRaisesRegex(ValueError, "Missing cases"):
            build_search.require(False, "Missing cases")
        source = Path(build_search.__file__).read_text(encoding="utf-8")
        optional = [n.lineno for n in ast.walk(ast.parse(source)) if isinstance(n, ast.Assert)]
        self.assertEqual(optional, [], "Build checks must survive python -O")


if __name__ == "__main__":
    unittest.main()
