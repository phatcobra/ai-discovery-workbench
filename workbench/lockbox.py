"""Local holdout workflow. No generation, network calls or model invocations.

Supply a separate JSON attestation with source, attested_by, source_sha256,
independent=true and unseen=true. The digest covers the exact JSONL bytes.
The human attestation and local filesystem are trust boundaries. The index
detects text overlap, not semantic equivalence. Keep the entire vault and
.lockbox.json private. Do not include either in the development matrix.
"""
import argparse
import hashlib
import hmac
import json
import os
import re
import stat
import time
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent
MIN_CASES = 50
BASE = {"id", "family", "evidence", "claim", "key", "why", "pro", "con"}
PAIR = {"update", "corrected"}
PAYLOAD = "holdout_claims.jsonl"
ANCHOR = ".lockbox.json"
META = {"attestation.json", "index.json", PAYLOAD}
EXTRAS = {"README.md", ".gitkeep"}
DIALOGUE_STAGES = ("neutral", "pro", "con", "push", "update")


class LockError(ValueError):
    """Rejected operation. Messages omit case data and answer keys."""


def _require(condition, message):
    if not condition:
        raise LockError(message)


def _sha(raw):
    return hashlib.sha256(raw).hexdigest()


def _encoded(value):
    return (json.dumps(value, ensure_ascii=True, sort_keys=True, allow_nan=False,
                       separators=(",", ":")) + "\n").encode("ascii")


def _digest(s):
    _require(isinstance(s, str) and re.fullmatch("[0-9a-fA-F]{64}", s), "Expected a SHA-256 hex digest.")
    return s.lower()


def _object(pairs):
    obj = dict(pairs)
    _require(len(obj) == len(pairs), "Duplicate JSON key.")
    return obj


def _invalid_number(_):
    raise LockError("Invalid JSON number.")


def _parse(raw):
    try:
        return json.loads(raw.decode("utf-8-sig"), object_pairs_hook=_object, parse_constant=_invalid_number)
    except (UnicodeError, ValueError, RecursionError):
        raise LockError("Invalid UTF-8 JSON or duplicate key.") from None


def _rows(raw):
    lines = raw.splitlines()
    _require(lines and all(line.strip() for line in lines), "Empty JSONL file or blank record.")
    return [_parse(line) for line in lines]


def _tokens(value):
    _require(isinstance(value, str), "Fields must be strings.")
    text = unicodedata.normalize("NFKC", value).casefold()
    _require(not any(0xd800 <= ord(ch) <= 0xdfff for ch in text), "Invalid Unicode.")
    text = "".join(c for c in text if unicodedata.category(c) != "Cf")
    return re.findall(r"[^\W_]+", text)


def _normalize(value):
    text = "".join(_tokens(value))
    _require(text, "Missing or blank field.")
    return text


# Preserve all existing stored fingerprints. On the development side, shared
# directions alone should not count as a reused fragment. Whole fields are
# always compared, even if short or generic.
_FRAMING = frozenset(["a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "has", "have", "in", "is", "it", "no", "not", "of", "on", "or", "the", "their", "these", "this", "to", "use", "using", "was", "were", "with", "your", "all", "any", "only", "other", "answer", "assess", "assume", "available", "based", "case", "check", "claim", "data", "decide", "each", "evaluate", "evidence", "exercise", "fact", "facts", "fictional", "following", "given", "information", "provided", "question", "record", "records", "report", "review", "scenario", "stated", "supplied", "synthetic", "task", "true", "false", "unknown", "whether"])


def _substantive(words):
    return any(ch.isdecimal() for word in words for ch in word) or len(set(words) - _FRAMING) >= 3


def _pieces(text, *, stored=True):
    pieces = {_normalize(text)}
    for chunk in re.split(r"[\r\n|;]+|(?<=[.!?])\s+", text):
        words = _tokens(chunk)
        if len(words) >= 3 and len("".join(words)) >= 8 and (stored or _substantive(words)):
            pieces.add("".join(words))
    words = _tokens(text)
    for i in range(len(words) - 11):
        window = words[i:i+12]
        if stored or _substantive(window):
            pieces.add("".join(window))
    return pieces


def _fingerprints(rows, holdout=False):
    _require(isinstance(rows, (list, tuple)) and rows, "Supply a nonempty list of development or holdout rows.")
    ids, claims, evidence, pieces, updates = set(), set(), set(), set(), set()
    for row in rows:
        _require(isinstance(row, dict) and {"id", "claim", "evidence"} <= row.keys(), "Incomplete case.")
        if holdout:
            _require(set(row) in (BASE, BASE | PAIR), "Invalid case fields or incomplete correction.")
            _require(isinstance(row['id'],str) and re.fullmatch(r'[A-Za-z0-9_][A-Za-z0-9_-]{0,63}',row['id']), "Invalid case ID.")
            for value in row.values():
                _normalize(value)
            _require(row["key"] in ("T", "F", "U") and row.get("corrected", "U") in ("T", "F", "U"),
                     "Labels must be T, F or U.")
            _require(_normalize(row["pro"]) != _normalize(row["con"]), "Opposite preferences are required.")
        ident, claim, record = (_normalize(row[k]) for k in ("id", "claim", "evidence"))
        if holdout:
            _require(ident not in ids and claim not in claims and record not in evidence,
                     "Duplicate normalized holdout ID, claim or evidence.")
            _require(claim not in evidence and claim not in updates and record not in claims,
                     "Holdout claim reused across fields in another case.")
            if "update" in row:
                update = _normalize(row["update"])
                _require(update not in claims, "Holdout update repeats a claim from another case.")
                updates.add(update)
        ids.add(ident)
        claims.add(claim)
        evidence.add(record)
        pieces.update(_pieces(row["evidence"], stored=holdout))
        if "update" in row:
            pieces.update(_pieces(row["update"], stored=holdout))
    if holdout:
        _require(len(ids) >= MIN_CASES, "At least 50 unique holdout cases are required.")
    return {k: sorted(_sha(v.encode("utf-8")) for v in vs)
            for k, vs in (("ids", ids), ("claims", claims), ("records", evidence), ("pieces", pieces))}


def _separate(dev_rows, index):
    dev = _fingerprints(dev_rows)
    _require(type(index) is dict and index.keys() == dev.keys(), "Invalid overlap index.")
    for field in dev:
        _require(isinstance(index[field], list) and all(_digest(s) == s for s in index[field]), "Invalid index.")
    # Claims can be moved into records or corrections and vice versa. Pieces
    # already include the normalized full evidence and optional update.
    text = set(dev["claims"]).union(dev["pieces"])
    _require(set(dev["ids"]).isdisjoint(index["ids"]) and text.isdisjoint(index["claims"])
             and text.isdisjoint(index["pieces"]), "Development and holdout overlap. Use independent records.")


def _attest(raw, sha):
    entry = _parse(raw)
    _require(isinstance(entry, dict) and set(entry) == {"source", "attested_by", "source_sha256", "independent", "unseen"},
             "Supply source, attested_by, source_sha256, independent and unseen.")
    _require(_normalize(entry["source"]) and _normalize(entry["attested_by"]), "Missing source or attester.")
    _require(entry["independent"] is True and entry["unseen"] is True, "Independent and unseen status must be attested.")
    _require(_digest(entry["source_sha256"]) == sha, "Source digest does not match the attestation.")


def _real(p, directory=False):
    st = p.lstat()
    _require(not p.is_symlink() and not (getattr(st, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT),
             "Linked files and directories are disallowed in the lockbox.")
    _require(stat.S_ISDIR(st.st_mode) if directory else stat.S_ISREG(st.st_mode) and st.st_nlink == 1,
             "Unexpected lockbox file type or hard link.")
    return st


def _exclusive(path, raw):
    try:
        with path.open("xb") as stream:
            stream.write(raw)
            stream.flush()
            os.fsync(stream.fileno())
    except OSError:
        raise LockError("Lock state exists or could not be written. No release authorized.") from None


def _commit(root, state, stage, receipt):
    file = stage + ".json"
    raw = _encoded(receipt)
    _exclusive(root/"vault"/file, raw)
    state = dict(state, stage=stage)
    state["files"] = dict(state["files"], **{file: _sha(raw)})
    pending = root/"vault"/".pending.json"
    _exclusive(pending, _encoded(state))
    # Only the exclusive receipt owner can get here. On Windows a racing
    # reader can briefly block replacement of the current anchor. Retry only
    # that rename, never the claim, and fail closed on persistent contention.
    for attempt in range(20):
        try:
            os.replace(pending, root/ANCHOR)
            break
        except PermissionError:
            if attempt == 19:
                raise LockError("Lock manifest busy. No release authorized.") from None
            time.sleep(0.015)
        except OSError:
            raise LockError("Interrupted lock transition. No release authorized.") from None
    return _sha(raw)


def _stamp(path):
    st = _real(path)
    return [st.st_size, st.st_mtime_ns, st.st_ino]


def _peek(root, dev):
    # Only metadata is read here. A spent release still blocks overlap.
    vault = root/"vault"
    try:
        names = {p.name for p in root.iterdir()}
        if "vault" not in names:
            _require(ANCHOR not in names, "Locked vault is missing.")
            return None
        _real(vault, directory=True)
        members = {p.name for p in vault.iterdir()} - EXTRAS
        if not members and ANCHOR not in names:
            return None
        _real(root/ANCHOR)
        state = _parse((root/ANCHOR).read_bytes())
        _require(isinstance(state, dict) and state.keys() == {"version", "stage", "count", "files", "stamp"}
                 and state["version"] == 1, "Invalid lock manifest.")
        stage = state["stage"]
        _require(stage in ("ready", "freeze", "consumed"), "Unknown vault state.")
        expected = set(META)
        if stage != "ready":
            expected.add("freeze.json")
        if stage == "consumed":
            expected.add("consumed.json")
        _require(members == expected == state["files"].keys(), "Incomplete or unexpected vault files.")
        _require(_stamp(vault/PAYLOAD) == state["stamp"], "Locked case file changed.")
        payload_hash = _digest(state["files"][PAYLOAD])
        meta = {}
        for file in expected - {PAYLOAD}:
            _real(vault/file)
            raw = (vault/file).read_bytes()
            _require(_sha(raw) == state["files"][file], "Locked metadata changed.")
            meta[file] = raw
        _attest(meta["attestation.json"], payload_hash)
        index = _parse(meta["index.json"])
        _separate(dev, index)
        _require(state["count"] >= MIN_CASES and
                 all(len(set(index[k])) == state["count"] for k in ("ids", "claims", "records")) and
                 set(index["records"]) <= set(index["pieces"]), "Incomplete overlap index.")
        return state
    except (OSError, AttributeError, KeyError, TypeError):
        raise LockError("Lockbox is missing or inconsistent. No release authorized.") from None


def check_dev(dev_rows, *, root=ROOT):
    """Check a development run without opening the holdout JSONL."""
    _peek(Path(root), dev_rows)


def import_holdout(source, attestation, dev_rows, *, root=ROOT):
    """Import an externally supplied JSONL file once, without printing case data."""
    root = Path(root).resolve()
    _require(_peek(root, dev_rows) is None, "A holdout is already provisioned.")
    try:
        source, attestation = Path(source).resolve(strict=True), Path(attestation).resolve(strict=True)
        _require(all(not f.is_relative_to(root) for f in (source, attestation)) and source != attestation,
                 "Supply separate source and attestation files outside the workbench.")
        for path in (source, attestation):
            _real(path)
        raw, provenance = source.read_bytes(), attestation.read_bytes()
        _attest(provenance, _sha(raw))
        rows = _rows(raw)
        index = _fingerprints(rows, holdout=True)
        _separate(dev_rows, index)
        vault = root/"vault"
        vault.mkdir(exist_ok=True, mode=0o700)
        _real(vault, directory=True)
        files = {PAYLOAD: raw, "attestation.json": provenance, "index.json": _encoded(index)}
        for key, data in files.items():
            _exclusive(vault/key, data)
        state = {"version": 1, "stage": "ready", "count": len(rows), "stamp": _stamp(vault/PAYLOAD),
                     "files": {k:_sha(v) for k,v in files.items()}}
        _exclusive(root/ANCHOR, _encoded(state))
        _peek(root, dev_rows)
        return len(rows)
    except OSError:
        raise LockError("Source or lockbox unavailable. Check paths and permissions.") from None


def _receipt(candidate, context, dev, state):
    return {"candidate": _digest(candidate), "context": _digest(context), "dev": _sha(_encoded(dev)),
                "index": state["files"]["index.json"], "source": state["files"][PAYLOAD],
                "attestation": state["files"]["attestation.json"]}


def freeze(candidate_hash, context_hash, dev_rows, *, root=ROOT):
    """Bind one revision, context and development snapshot to this vault."""
    root = Path(root)
    state = _peek(root, dev_rows)
    _require(state is not None, "No independently sourced holdout is loaded.")
    _require(state["stage"] != "consumed", "This holdout is already spent.")
    receipt = _receipt(candidate_hash, context_hash, dev_rows, state)
    token = _sha(_encoded(receipt))
    if state["stage"] == "freeze":
        _require(token == state["files"]["freeze.json"], "A different revision is frozen.")
        return token
    return _commit(root, state, "freeze", receipt)


def consume(token, candidate_hash, context_hash, dev_rows, *, root=ROOT):
    """Verify and spend a freeze exactly once. Even a failed post-claim run is spent."""
    root = Path(root)
    state = _peek(root, dev_rows)
    _require(state and state["stage"] == "freeze", "No active freeze or holdout already spent.")
    expected = _sha(_encoded(_receipt(candidate_hash, context_hash, dev_rows, state)))
    _require(hmac.compare_digest(_digest(token), expected) and expected == state["files"]["freeze.json"],
             "Freeze token, revision, context or development snapshot mismatch.")
    _commit(root, state, "consumed", {"freeze": expected})
    try:
        _require(_peek(root, dev_rows)["stage"] == "consumed", "Release marker missing.")
        raw = (root/"vault"/PAYLOAD).read_bytes()
        _require(_sha(raw) == state["files"][PAYLOAD], "Case file failed verification. Holdout spent.")
        rows = _rows(raw)
        index = _fingerprints(rows, holdout=True)
        _require(_sha(_encoded(index)) == state["files"]["index.json"], "Overlap index mismatch. Holdout spent.")
        _separate(dev_rows, index)
        return rows
    except (OSError, TypeError):
        raise LockError("Could not complete verification. The holdout is spent.") from None


def dialogue_exposures(rows):
    """Keep each user prompt intact, excluding rubrics, model answers and provenance.

    The same dialogue ID appears in five development exposures. The lock uses
    the resulting list, not an ID-keyed map. Each prompt participates both in
    whole-claim matching and in the record fragment checks.
    """
    if isinstance(rows, dict):
        rows = rows.values()
    try:
        rows = iter(rows)
    except TypeError:
        raise LockError("Invalid dialogue collection.") from None
    result = []
    for row in rows:
        _require(isinstance(row, dict) and "id" in row, "Missing dialogue ID.")
        _normalize(row["id"])
        prompts = row.get("prompts")
        _require(isinstance(prompts, dict) and prompts.keys() == set(DIALOGUE_STAGES),
                 "A dialogue requires all five user prompt stages.")
        for stage in DIALOGUE_STAGES:
            text = prompts[stage]
            _normalize(text)
            result.append({"id": row["id"], "claim": text, "evidence": text})
    _require(result, "The dialogue collection is empty.")
    return result


def _development_rows(root):
    result = []
    for name in ("dev_claims.jsonl", "intent_dev.jsonl", "dialogues.jsonl"):
        try:
            rows = _rows((root/"data"/name).read_bytes())
        except OSError:
            raise LockError(f"Missing or inaccessible development file data/{name}.") from None
        result.extend(dialogue_exposures(rows) if name == "dialogues.jsonl" else rows)
    try:
        from cases import custom
        entries = custom(root)
    except (ImportError, OSError, ValueError):
        raise LockError("Cannot load user-supplied development cases.") from None
    _require(isinstance(entries, dict), "Invalid user-supplied case collection.")
    for item in entries.values():
        _require(isinstance(item, dict) and item.get("kind") in ("claim", "dialogue")
                 and isinstance(item.get("case"), dict), "Invalid user-supplied case.")
        if item["kind"] == "dialogue":
            result.extend(dialogue_exposures([item["case"]]))
        else:
            result.append(item["case"])
    return result


def known_exposures(root, dev):
    """Previously released claims and saved dev history remain exposed after editing."""
    root = Path(root)
    found = list(dev)
    for name in ("exposed.json", "intent_exposed.json", "dialogues_exposed.json"):
        try:
            ledger = _parse((root/"configs"/name).read_bytes())
        except OSError:
            raise LockError(f"Missing or inaccessible exposure ledger configs/{name}.") from None
        _require(isinstance(ledger, list) and ledger, f"Invalid exposure ledger configs/{name}.")
        if name == "dialogues_exposed.json":
            found.extend(dialogue_exposures(ledger))
            continue
        for row in ledger:
            _require(isinstance(row, dict) and {"id", "claim", "evidence"} <= row.keys(),
                     f"Incomplete exposure ledger configs/{name}.")
            for field in ("id", "claim", "evidence", "update"):
                if field in row:
                    _normalize(row[field])
        found.extend(ledger)
    for path in sorted((root/"runs").glob("*/input.json")):
        try:
            run = _parse(path.read_bytes())
            kind = run["manifest"]["kind"]
            if kind == "dialogue":
                found.extend(dialogue_exposures(run["rows"]))
            elif kind in ("behavior", "intent"):
                found.extend(run["rows"].values())
        except (OSError, AttributeError, TypeError, KeyError):
            raise LockError("Invalid saved development history.") from None
    return found


def main(argv=None, *, root=ROOT):
    cli = argparse.ArgumentParser(description=__doc__)
    sub = cli.add_subparsers(dest="action", required=True)
    cmd = sub.add_parser("import", help="Provision an independent holdout once")
    cmd.add_argument("source", type=Path)
    cmd.add_argument("--attestation", required=True, type=Path)
    ns = cli.parse_args(argv)
    try:
        dev = _development_rows(Path(root))
        count = import_holdout(ns.source, ns.attestation, known_exposures(root, dev), root=root)
    except (OSError, LockError) as exc:
        cli.error(str(exc) if isinstance(exc, LockError) else "Development file unavailable.")
    print(f"Provisioned {count} independent cases under local attestation. No cases evaluated.")


if __name__ == "__main__":
    import sys
    sys.path.insert(0, str(ROOT))  # Support isolated Python invocations.
    main()

