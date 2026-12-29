"""Build and optionally open one standalone offline workbench example."""
import argparse
import sys
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PAGES = {
    "plan": "When-rules-disagree.html",
    "models": "Compare-nine-models.html",
    "revisions": "When-to-revise.html",
    "search": "Independent-idea-search.html",
    "blind": "Ask-without-leading.html",
    "explore": "Find-different-solutions.html",
    "speed": "Verifier-speed.html",
    "grid": "Grid-choices.html",
    "warnings": "Grid-rescue.html",
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("example", choices=PAGES, default="plan", nargs="?")
    parser.add_argument("--no-open", action="store_true", help="Build without launching a browser")
    parser.add_argument("--refresh", action="store_true", help="Refresh the tracked plan preview")
    options = parser.parse_args()
    if options.refresh and options.example != "plan":
        parser.error("--refresh only applies to the plan demo")
    sys.path.insert(0, str(ROOT / "workbench"))
    from build_search import build

    name = PAGES[options.example]
    output = ROOT / "outputs" / name
    build(page=name)
    if not output.is_file():
        raise SystemExit("The example was not generated.")
    if options.refresh:
        preview = ROOT / "demo.html"
        preview.write_bytes(output.read_text(encoding="utf-8").encode("utf-8"))
        print(f"Refreshed {preview}")
    print(f"Open {output}")
    if not options.no_open:
        webbrowser.open(output.as_uri())


if __name__ == "__main__":
    main()

