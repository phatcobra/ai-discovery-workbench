"""Check a representative offline subset with Python and Node, without npm."""
from pathlib import Path
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parent
WORKBENCH = ROOT / "workbench"
PYTHON = (
    "test_independent_packets.py", "test_blind_rank.py",
    "check_grid_choice.py", "check_grid_rescue.py",
)
JAVASCRIPT = (
    "search_loop", "branch_evidence", "entered_plans", "personal_search",
    "independent_rounds", "evidence_guard", "growth", "family_engine",
    "revision_pair", "rule_set",
    "forward_discovery", "fast_rule_equivalence", "grid-choice.test", "grid-rescue.test",
)


def main():
    node = shutil.which("node")
    if not node:
        raise SystemExit("This check requires Node.js. For a Python-only demo, run python demo.py.")
    subprocess.run([sys.executable, "-B", "demo.py", "--no-open"], cwd=ROOT, check=True)
    subprocess.run([sys.executable, "-B", "build_search.py", "--check"], cwd=WORKBENCH, check=True)
    example = ROOT / "outputs" / "When-rules-disagree.html"
    if example.read_text(encoding="utf-8") != (ROOT / "demo.html").read_text(encoding="utf-8"):
        raise SystemExit("Preview differs from the build. Run python demo.py --refresh --no-open")
    for test in PYTHON:
        subprocess.run([sys.executable, "-B", f"tests/{test}"], cwd=WORKBENCH, check=True)
    subprocess.run([node, "--test", *(f"tests/{n}.cjs" for n in JAVASCRIPT)], cwd=WORKBENCH, check=True)
    print("Offline verification passed.")


if __name__ == "__main__":
    main()

