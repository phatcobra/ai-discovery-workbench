"""Offline studio storage. The server serializes calls. No live providers run here."""
import hashlib
import json
import os
import re
import secrets
import stat
from functools import wraps
from pathlib import Path

import bench
import cases
import dialogue
import lockbox
import matrix
from scorers.behavior import ARMS, LABELS, unique

ROOT = Path(__file__).resolve().parent
LIMIT = 1024 * 1024
RESOURCES = "## Optional local resources"
RESERVED = set(["con", "aux", "prn", "nul", "constructor", "prototype", "__proto__", "hasownproperty", "isprototypeof", "propertyisenumerable", "tostring", "tolocalestring", "valueof", "__definegetter__", "__definesetter__", "__lookupgetter__", "__lookupsetter__", "then"])
CONFLICT = "This file changed or already exists. Reload the editor before saving."


def _public(fn):
    @wraps(fn)
    def wrapped(*args, **kwargs):
        try:
            return fn(*args, **kwargs)
        except (UnicodeError, json.JSONDecodeError, RecursionError):
            raise ValueError("Invalid UTF-8 text or JSON. Check the document.") from None
        except (TypeError, KeyError, AttributeError, OverflowError):
            raise ValueError("Invalid document structure. Check required fields and types.") from None
        except OSError:
            raise ValueError("Could not access local editor files. Check folders and permissions.") from None
    return wrapped


def _require(ok, message):
    if not ok:
        raise ValueError(message)


def _id(key):
    _require(isinstance(key, str) and re.fullmatch(cases.ID, key)
             and key.casefold() not in RESERVED and not re.fullmatch(r"(com|lpt)[0-9]", key, re.IGNORECASE),
             "Use a non-reserved ID of 1–64 letters, digits, underscores or hyphens. Do not start with a hyphen.")
    return key


def _info(path, directory=False):
    st = path.lstat()
    good = stat.S_ISDIR(st.st_mode) if directory else stat.S_ISREG(st.st_mode) and st.st_nlink == 1
    _require(good and not getattr(st, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT,
             "Linked or special files and folders cannot be used by the editor.")
    return st


def _folder(*parts, create=False, optional=False):
    path = ROOT
    _info(path, True)
    for part in parts:
        path = path / part
        if create:
            path.mkdir(exist_ok=True, mode=0o700)
        try:
            _info(path, True)
        except FileNotFoundError:
            if optional:
                return None
            raise
    return path


def _read(path, limit=LIMIT):
    st = _info(path)
    _require(st.st_size <= limit, "The file exceeds the editor size limit.")
    with path.open("rb") as stream:
        _require(os.path.samestat(st, os.fstat(stream.fileno())), CONFLICT)
        raw = stream.read(limit + 1)
    _require(len(raw) <= limit, "The file exceeds the editor size limit.")
    return raw


def _writable():
    try:
        (ROOT / lockbox.ANCHOR).lstat()
    except FileNotFoundError:
        pass
    else:
        raise ValueError("Editing is disabled while a holdout is provisioned.")
    vault = _folder("vault", optional=True)
    if vault is not None:
        _require(all(p.name in lockbox.EXTRAS for p in vault.iterdir()),
                 "Editing is disabled until the holdout state is verified.")


def _rev(raw):
    return hashlib.sha256(raw).hexdigest()


def _exclusive(path, raw):
    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_BINARY", 0)
    try:
        fd = os.open(path, flags, 0o600)
    except FileExistsError:
        raise ValueError(CONFLICT) from None
    created = None
    try:
        with os.fdopen(fd, "wb") as stream:
            created = os.fstat(fd)
            stream.write(raw)
            stream.flush()
            os.fsync(fd)
    except OSError:
        if created is not None and os.path.samestat(created, path.lstat()):
            path.unlink()
        raise


def _replace(path, raw, rev):
    """Check the version, preserve old bytes and replace within the same directory."""
    old = _read(path)
    _require(_rev(old) == rev, CONFLICT)
    if raw == old:
        return
    backups = _folder(".lab", "studio-backups", create=True)
    name = secrets.token_hex(16)
    _exclusive(backups / (name + ".bak"), old)
    tmp = path.with_name(".studio-" + name + ".tmp")
    _exclusive(tmp, raw)
    try:
        _writable()
        _require(_read(path) == old, CONFLICT)
        os.replace(tmp, path)
    finally:
        tmp.unlink(missing_ok=True)


def _shape(kind, case):
    _require(kind in ("claim", "dialogue") and isinstance(case, dict), "Choose a claim or dialogue.")
    key = _id(case.get("id"))
    if kind == "claim":
        bench.validate([case])
    else:
        dialogue.validate([case])
    return key


def _document(doc):
    _require(isinstance(doc, dict) and set(doc) == {"kind", "case", "replies"},
             "A test needs kind, case and replies.")
    kind, case, replies = doc["kind"], doc["case"], doc["replies"]
    key = _shape(kind, case)
    _require(isinstance(replies, dict) and replies.keys() <= set(ARMS), "Unrecognized reply column.")
    doc = dict(doc, replies={a: replies.get(a, {}) for a in ARMS})
    cases.recordings({key: case}, {key: doc}, kind)
    if kind == "claim":
        for arm in doc["replies"].values():
            for value in arm.values():
                if value is None or isinstance(value, str):
                    continue
                _require(isinstance(value, dict) and set(value) == {"label", "why"}
                         and value["label"] in LABELS and isinstance(value["why"], str)
                         and value["why"].strip(), "Claim replies need a T/F/U label and a reason, or raw text.")
    return doc


def _library():
    folder = _folder("data")
    def rows(name):
        return lockbox._rows(_read(folder/name, 32 * LIMIT))
    claims = bench.validate(rows("dev_claims.jsonl") + rows("intent_dev.jsonl"))
    dialogues = dialogue.validate(rows("dialogues.jsonl"), claims)
    return [{"kind": k, "case": d} for k, source in (("claim", claims), ("dialogue", dialogues))
            for d in source]


def _personal(library):
    folder = _folder("my-tests", optional=True)
    if folder is None:
        return {}
    names = {d["case"]["id"].casefold() for d in library}
    items = {}
    for path in sorted(folder.glob("*.json")):
        _id(path.stem)
        raw = _read(path)
        doc = _document(json.loads(raw.decode("utf-8-sig"), object_pairs_hook=unique))
        key = doc["case"]["id"]
        _require(path.name == key + ".json", "Personal test ID must match its filename.")
        _require(key.casefold() not in names, "Duplicate personal or library ID.")
        names.add(key.casefold())
        items[key] = {"doc": doc, "rev": _rev(raw)}
    return items


def _candidate():
    path = _folder("skills", "candidate", "no-bullish-fluff") / "SKILL.md"
    raw = _read(path)
    text = raw.decode("utf-8")
    header = re.match(r"\A\ufeff?---\r?\n.*?\r?\n---\r?\n", text, re.DOTALL)
    _require(header and text.count(RESOURCES) == 1 and "\n" + RESOURCES in text,
             "Restore the candidate metadata and optional local resources before editing.")
    body = text[header.end():text.index(RESOURCES)]
    _require(body.strip(), "Candidate prompt is empty.")
    start = header.end() + len(body) - len(body.lstrip())
    end = header.end() + len(body.rstrip())
    prompt = body.strip().replace("\r\n", "\n").replace("\r", "\n")
    return path, text[:start], text[end:], {"text": prompt, "rev": _rev(raw)}


@_public
def state():
    examples = _folder("examples")
    templates = {k: _document(json.loads(_read(examples/(k+".json")).decode("utf-8-sig"),
                                         object_pairs_hook=unique)) for k in ("claim", "dialogue")}
    library = _library()
    return {"templates": templates, "personal": list(_personal(library).values()),
                "library": library, "candidate": _candidate()[-1]}


@_public
def save_test(doc, rev=None):
    _writable()
    doc = _document(doc)
    key = doc["case"]["id"]
    raw = (json.dumps(doc, ensure_ascii=False, allow_nan=False, indent=2) + "\n").encode("utf-8")
    _require(len(raw) <= LIMIT, "Keep each test under 1 MiB.")
    library = _library()
    personal = _personal(library)
    _require(all(key.casefold() != x["case"]["id"].casefold() for x in library),
             "This ID belongs to a library case. Save a copy with a new ID.")
    if rev is None:
        _require(all(name.casefold() != key.casefold() for name in personal), CONFLICT)
        path = _folder("my-tests", create=True) / (key + ".json")
        _writable()
        _exclusive(path, raw)
    else:
        _require(key in personal and personal[key]["rev"] == rev, CONFLICT)
        _require(personal[key]["doc"]["kind"] == doc["kind"], "Use a new ID to change the test kind.")
        path = _folder("my-tests") / (key + ".json")
        _replace(path, raw, rev)
    return {"doc": doc, "rev": _rev(raw)}


@_public
def save_candidate(text, rev):
    _writable()
    _require(isinstance(text, str) and text.strip() and "\x00" not in text and RESOURCES not in text,
             "Enter portable prompt text only. Leave the optional resources heading out.")
    path, before, after, current = _candidate()
    _require(current["rev"] == rev, CONFLICT)
    text = text.strip().replace("\r\n", "\n").replace("\r", "\n")
    if text == current["text"]:
        return current
    newline = "\r\n" if "\r\n" in before else "\n"
    raw = (before + text.replace("\n", newline) + after).encode("utf-8")
    _require(len(raw) <= LIMIT, "Keep the candidate skill under 1 MiB.")
    _replace(path, raw, rev)
    return {"text": text, "rev": _rev(raw)}


@_public
def frames(kind, case):
    _shape(kind, case)
    if kind == "dialogue":
        return dialogue.frames(case)
    return matrix.messages(case, matrix.push_for(case))
