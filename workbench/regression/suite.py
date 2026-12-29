"""Run the full suite against a specified unpacked skill with no third-party dependencies."""
import json
import os
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SKILL = (Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "no-bullish-fluff").resolve(strict=True)
os.environ["NBF_TEST_ROOT"] = str(SKILL)
sys.dont_write_bytecode = True
sys.path.insert(0, str(SKILL / "scripts"))
suite = unittest.defaultTestLoader.discover(str(ROOT / "tests"))
result = unittest.TextTestRunner(verbosity=2).run(suite)
if not result.wasSuccessful() or result.skipped or result.testsRun < 87:
    sys.exit(1)
print(json.dumps({"tests":result.testsRun,"failures":0,"errors":0,"skipped":0}))

