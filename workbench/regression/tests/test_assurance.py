"""Safety properties at the boundary of a completed local invocation."""
from contextlib import redirect_stdout
from decimal import Decimal
from io import BytesIO
from pathlib import Path
from unittest.mock import patch
import ast
import json
import os
import re
import subprocess
import sys
import tempfile
import unittest

import audit
from decision import decide
from editorial import inspect_text
from test_cli import blocks, CLI, SKILL


class Boundary(unittest.TestCase):
    def test_gate_never_admits_template_or_raw_claim(self):
        p, _ = blocks("cli.md")
        for raw in ("Edge is robust. N=500.", "Kill vector:\nBase rate:\nVerdict: PASS",
                    "Killer: OK\nCostume: yes\nVerdict: PASS", "AUC revision 2026", "EV 4", "Fees 12",
                    "0.3%", "12 bps", "Strategy. No upside. risk risk", "[UNVERIFIED]", "N=0"):
            with self.subTest(text=raw), self.assertRaises(ValueError):
                decide(audit.decode(p), {"rows": [raw], "units":{"return":"bps"}})

    def test_quantified_support_does_not_mandate_rejection(self):
        cues = inspect_text("Good point, AUC 0.71 on holdout.")
        self.assertEqual([x["cue"] for x in cues], ["Good point"])
        self.assertNotIn("verdict", cues[0])

    def test_favorable_alone_and_its_inflection(self):
        for word in ("favorable", "favorably", "favourable", "favourably"):
            self.assertEqual([f["cue"] for f in inspect_text(word)], [word])

    def test_no_double_read_hash_substitution(self):
        p, r = blocks("cli.md")
        args = audit.parser().parse_args(["gate", "a", "b", "--policy-sha256", audit.digest(p),
                                         "--records-sha256", audit.digest(r)])
        with patch.object(audit, "read_bytes", side_effect=[p, r]) as reader:
            doc, code = audit.execute(args)
        self.assertEqual((code, doc["status"], reader.call_count), (0, "MEETS_RULES", 2))

    def test_unchanged_retries_no_skip_for_failing_rules(self):
        p, r = blocks("cli.md")
        p = p.replace(b'"minimum_n": 2', b'"minimum_n": 100')
        args = audit.parser().parse_args(["gate", "p", "r", "--policy-sha256", audit.digest(p),
                                         "--records-sha256", audit.digest(r)])
        for _ in range(2):
            result, code = audit.gate(args, p, r)
            self.assertEqual((result["status"], code), ("FAIL", 1))
            self.assertEqual(result["checks"][0]["actual"], 2)

    def test_fractional_count_and_negative_count_rejected(self):
        p, r = map(audit.decode, blocks("cli.md"))
        p["rules"]["return"]["unit"] = r["units"]["return"] = "count"
        self.assertTrue(all(item["met"] for item in decide(p,r)))
        for value in (Decimal("0.5"), -1):
            r["rows"][0]["results"]["control"]["return"]["value"] = value
            with self.assertRaisesRegex(ValueError, "counts"):
                decide(p, r)

    def test_internal_exception_cannot_produce_a_positive_packet(self):
        class Capture:
            def __init__(self):
                self.buffer = BytesIO()
        for problem, expected in [(RuntimeError("sensitive"),4), (TimeoutError("sensitive"),3)]:
            with patch.object(audit,"execute",side_effect=problem), redirect_stdout(Capture()) as capture:
                code = audit.main(["gate","p","r"])
            raw = capture.buffer.getvalue()
            self.assertEqual((code, json.loads(raw)["status"]), (expected, "NOT_EVALUATED"))
            self.assertNotIn(b"sensitive",raw)

    def test_blocked_input_external_deadline_never_reports_pass(self):
        with tempfile.TemporaryDirectory() as d:
            p = subprocess.Popen([sys.executable, "-I", "-B", str(CLI), "gate", "-", "records.json"],
                                 cwd=d, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
            try:
                with self.assertRaises(subprocess.TimeoutExpired):
                    p.wait(timeout=0.35)
            finally:
                if p.poll() is None:
                    p.kill()
                stdout, _ = p.communicate(timeout=10)
            self.assertNotIn(b"MEETS_RULES", stdout)
            self.assertNotEqual(p.returncode,0)

    def test_limits_and_bad_bytes(self):
        for raw in [b"0"*65+b".1e9999999999999999999999999", b'{"x":"\\udfff"}',
                    b'{"a":1,"\\u0061":2}',b'\xff',b"["*35+b"]"*35]:
            with self.assertRaises(ValueError):
                audit.decode(raw)
        with patch("sys.stdin") as inp:
            inp.buffer = BytesIO(b"d"*(audit.MAX_BYTES+1))
            with self.assertRaisesRegex(ValueError, "exceeds"):
                audit.read_bytes("-")

    def test_packaged_files_and_dependencies(self):
        files = sorted(x.relative_to(SKILL).as_posix() for x in SKILL.rglob("*") if x.is_file())
        self.assertEqual(files,sorted([
            "SKILL.md", "agents/openai.yaml", "references/cli.md", "references/comparisons.md",
            "references/evaluation.md", "references/news.md", "scripts/audit.py", "scripts/decision.py",
            "scripts/editorial.py","scripts/news.py"]))
        for fp in files:
            txt=(SKILL/fp).read_text("utf8")
            self.assertNotIn("[TODO:",txt)
            if fp.endswith(".py"):
                code=ast.parse(txt)
                compile(code,fp,"exec")
                for part in ast.walk(code):
                    if isinstance(part,ast.ImportFrom):
                        self.assertIn(part.module,{"decimal","fractions","datetime","pathlib","random",
                                                   "decision","news","editorial"})
                    if isinstance(part,ast.Import):
                        for name in part.names:
                            self.assertIn(name.name,{"argparse","re","os","sys","hashlib","json"})
                self.assertNotIn("sys.argv[^",txt)
            if fp.endswith(".md"):
                for link in re.findall(r"\]\(([^)]*)\)",txt):
                    self.assertTrue(((SKILL/fp).parent/link).is_file())
        self.assertEqual(SKILL.name,"no-bullish-fluff")

