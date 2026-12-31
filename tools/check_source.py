"""Validate Python source and check the standalone demo's offline policy."""
import tabnanny
import tokenize
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class OfflineDemo(HTMLParser):
    """Require the actual policy before any active content, even on pull requests."""

    policy_seen = False

    def handle_starttag(self, tag, attrs):
        fields = dict(attrs)
        if tag == "meta" and "http-equiv" in fields:
            expected = (
                "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; "
                "connect-src 'none'; base-uri 'none'; form-action 'none'"
            )
            if (self.policy_seen or fields["http-equiv"] != "Content-Security-Policy"
                    or fields.get("content") != expected or len(fields) != len(attrs)):
                raise SystemExit("Unexpected demo policy or redirect.")
            self.policy_seen = True
        if not self.policy_seen and tag not in {"html", "head", "meta"}:
            raise SystemExit("The demo policy must precede page content.")
        if tag in {"base", "iframe", "form", "object", "embed"} or "src" in fields:
            raise SystemExit(f"Unexpected resource in standalone demo: {tag}")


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
    parser = OfflineDemo()
    parser.feed(demo)
    parser.close()
    if not parser.policy_seen:
        raise SystemExit("Missing offline demo policy.")
    print(f"Checked {len(files)} Python files and the offline demo policy.")


if __name__ == "__main__":
    main()
