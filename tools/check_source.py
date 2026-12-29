"""Validate Python source and check the standalone demo's offline policy."""
import tabnanny
import tokenize
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def main():
    files = sorted(
        path for directory in (ROOT, ROOT / "tools", ROOT / "workbench")
        for path in (directory.glob("*.py") if directory == ROOT else directory.rglob("*.py*"))
        if path.suffix in {".py", ".pyw"}
        and not set(path.parts).intersection({"node_modules", ".venv", ".lab", "runs"})
    )
    for path in files:
        with tokenize.open(path) as source:
            text = source.read()
        compile(text, str(path), "exec")
        tabnanny.process_tokens(tokenize.generate_tokens(iter(text.splitlines(True)).__next__))
    demo = (ROOT / "demo.html").read_text(encoding="utf-8")
    for rule in ("default-src 'none'", "connect-src 'none'", "form-action 'none'"):
        if rule not in demo.split("</head>", 1)[0]:
            raise SystemExit(f"Missing demo policy: {rule}")
    print(f"Checked {len(files)} Python files and the offline demo policy.")


if __name__ == "__main__":
    main()
