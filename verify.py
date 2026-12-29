"""Check a representative offline subset with Python and Node, without npm."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
WORKBENCH = ROOT / "workbench"
sys.path.insert(0, str(WORKBENCH))
from local_tools import local_environment, run_tool
from node_runner import node_executable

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


def verify(command, cwd, node):
    # The offline suite needs a Node executable but no provider keys or hooks.
    env = {**local_environment(), "PATH": str(Path(node).parent), "PYTHONUTF8": "1"}
    result = run_tool(command, cwd=cwd, env=env, timeout=240, check=False)
    for stream, output in ((sys.stdout, result.stdout), (sys.stderr, result.stderr)):
        if output:
            stream.buffer.write(output)
            stream.buffer.flush()
    if result.returncode:
        raise SystemExit(result.returncode)


def main():
    node = node_executable()
    verify([sys.executable, "-B", "demo.py", "--no-open"], ROOT, node)
    verify([sys.executable, "-B", "build_search.py", "--check"], WORKBENCH, node)
    example = ROOT / "outputs" / "When-rules-disagree.html"
    if example.read_text(encoding="utf-8") != (ROOT / "demo.html").read_text(encoding="utf-8"):
        raise SystemExit("Preview differs from the build. Run python demo.py --refresh --no-open")
    for test in PYTHON:
        verify([sys.executable, "-B", f"tests/{test}"], WORKBENCH, node)
    verify([node, "--test", *(f"tests/{n}.cjs" for n in JAVASCRIPT)], WORKBENCH, node)
    print("Offline verification passed.")


if __name__ == "__main__":
    main()

