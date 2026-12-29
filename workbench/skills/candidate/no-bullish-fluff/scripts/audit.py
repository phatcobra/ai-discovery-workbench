#!/usr/bin/env python3
"""Evidence review CLI. Only a pinned gate invocation can return MEETS_RULES."""
import argparse
from decimal import Decimal, InvalidOperation
import hashlib
import json
import os
from pathlib import Path
import re
import sys

# Also works with python -I. Resolve siblings from this package, independent of cwd.
if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parent))

from decision import blind, decide, require

MAX_BYTES = 16 * 1024 * 1024


def unique(items):
    out = {}
    for key, val in items:
        require(key not in out, "duplicate JSON key")
        out[key] = val
    return out


def bad_constant(_):
    raise ValueError("non-finite JSON number")


def decode(raw):
    try:
        data = json.loads(raw.decode("utf-8-sig"), object_pairs_hook=unique,
                          parse_float=Decimal, parse_constant=bad_constant)
    except (json.JSONDecodeError, UnicodeError, InvalidOperation, RecursionError):
        raise ValueError("invalid UTF-8 JSON or excessive nesting") from None
    # JSON escape sequences can represent invalid Unicode even in a UTF-8 file.
    def walk(obj, depth):
        require(depth <= 32, "JSON nesting exceeds 32")
        if isinstance(obj, str):
            obj.encode("utf-8")
        elif isinstance(obj, list):
            for item in obj:
                walk(item, depth + 1)
        elif isinstance(obj, dict):
            for key, val in obj.items():
                walk(key, depth + 1)
                walk(val, depth + 1)
    walk(data, 0)
    return data


def read_bytes(path):
    if path == "-":
        data = sys.stdin.buffer.read(MAX_BYTES + 1)
    else:
        target = Path(path)
        require(target.is_file(), "expected an existing regular file")
        with target.open("rb") as f:
            data = f.read(MAX_BYTES + 1)
    require(len(data) <= MAX_BYTES, "input exceeds 16 MiB")
    return data


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def document(obj):
    return (json.dumps(obj, ensure_ascii=False, allow_nan=False, indent=2) + "\n").encode("utf-8")


def save_map(path, obj):
    require(path and path != "-", "provide a new private filename for the local map")
    if os.name == "nt":
        reserved = os.path.isreserved(path) if hasattr(os.path, "isreserved") else Path(path).is_reserved()
        require(":" not in os.path.splitdrive(path)[1] and not reserved,
                "invalid map filename")
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_BINARY", 0), 0o600)
    with os.fdopen(fd, "wb") as stream:
        stream.write(document(obj))


def gate(args, policy, records):
    pins = {"policy": args.policy_sha256, "records": args.records_sha256}
    actual = {"policy": digest(policy), "records": digest(records)}
    for key, pin in pins.items():
        if pin is not None:
            require(re.fullmatch("[0-9a-fA-F]{64}", pin) and pin.lower() == actual[key],
                    key + " digest mismatch or malformed pin")
    checks = decide(decode(policy), decode(records))
    missing = [k for k, v in pins.items() if v is None]
    if missing:
        status, code = "INDETERMINATE", 2
    elif not all(c["met"] for c in checks):
        status, code = "FAIL", 1
    else:
        status, code = "MEETS_RULES", 0
    return {"status": status, "scope": "supplied records and declared arithmetic rules only",
            "sha256": actual, "missing_pins": missing, "checks": checks}, code


class Once(argparse.Action):
    def __call__(self, parser, namespace, values, option_string=None):
        if getattr(namespace, self.dest) is not None:
            parser.error("duplicate option " + option_string)
        setattr(namespace, self.dest, values)


def parser():
    p = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    sub = p.add_subparsers(dest="action", required=True)
    for name, help_text in [
        ("hash", "SHA-256 of exact input bytes"),
        ("news", "review dated source records and literal extracts"),
        ("lint", "advisory wording cues in plain text or Markdown"),
    ]:
        c = sub.add_parser(name, help=help_text, allow_abbrev=False)
        c.add_argument("file", nargs="?", default="-", help="UTF-8 file or - for stdin")
    for name, help_text in [("gate", "compute paired checks"), ("blind", "make an anonymous review copy")]:
        c = sub.add_parser(name, help=help_text, allow_abbrev=False)
        c.add_argument("policy")
        c.add_argument("records")
        if name == "gate":
            c.add_argument("--policy-sha256", action=Once)
            c.add_argument("--records-sha256", action=Once)
        else:
            c.add_argument("--map-out", action=Once, required=True, help="new file for private aliases")
    return p


def execute(args):
    if args.action in {"gate", "blind"}:
        require((args.policy, args.records) != ("-", "-"), "only one input may use stdin")
        p, r = read_bytes(args.policy), read_bytes(args.records)
        if args.action == "gate":
            return gate(args, p, r)
        packet, private = blind(decode(p), decode(r))
        private["packet_sha256"] = digest(document(packet))
        private["policy_sha256"], private["records_sha256"] = digest(p), digest(r)
        save_map(args.map_out, private)
        return packet, 0
    data = read_bytes(args.file)
    if args.action == "hash":
        return {"status": "DIGEST_ONLY", "sha256": digest(data)}, 0
    if args.action == "news":
        from news import audit_news
        return audit_news(decode(data)), 0
    if args.action == "lint":
        from editorial import inspect_text
        require(len(data) <= 1024 * 1024, "wording review exceeds 1 MiB, split at section boundaries")
        text = data.decode("utf-8-sig")
        require(text.strip(), "no text to review")
        findings = inspect_text(text)
        return {"status": "ADVISORY", "fact_check_performed": False, "findings": findings}, 0
    raise ValueError("unknown command")


def main(argv=None):
    args = parser().parse_args(argv)
    try:
        result, code = execute(args)
        raw = document(result)
    except (OSError, UnicodeError):
        result, code = {"status": "NOT_EVALUATED", "reason": "file, encoding or map creation error"}, 3
        raw = document(result)
    except ValueError as e:
        raw, code = document({"status": "NOT_EVALUATED", "reason": str(e)[:240]}), 3
    except Exception as e:
        raw, code = document({"status": "NOT_EVALUATED", "reason": "internal " + type(e).__name__}), 4
    try:
        sys.stdout.buffer.write(raw)
        sys.stdout.buffer.flush()
    except OSError:
        return 4
    return code


if __name__ == "__main__":
    sys.exit(main())

