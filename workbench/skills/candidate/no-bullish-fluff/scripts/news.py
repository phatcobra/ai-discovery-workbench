"""Validate source-linked annotations without assigning truth or sentiment."""

import re
from datetime import datetime


_ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,63}")
_STAMP = re.compile(
    r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}"
    r"(?:\.[0-9]{1,6})?(?:Z|[+-](?:[01][0-9]|2[0-3]):[0-5][0-9])"
)
_SCALE = r"(?:hundred|thousand|million|billion|trillion)"
_VALUE = re.compile(
    r"[+−-]?(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)(?:\.[0-9]+)?(?: "
    + _SCALE + r")?", re.I
)
_BARE_SCALE = re.compile(r"(?:" + _SCALE + r"s?|k|m|mn|mm|b|bn|tn)", re.I)
_MORE = re.compile(r"(?:[.,'’]\s*\d|\s*(?:\d|[%‰]))")
_CONTINUATION = re.compile(
    r"\s*(?:[/⁄∕／]|(?:[-‐‑‒–—]\s*)?(?:per|each|every|"
    r"an?[\s-]+(?:second|minute|hour|day|week|month|quarter|year)|"
    + _BARE_SCALE.pattern + r")\b)", re.I
)
_PREFIX = re.compile(r"(?:[$€£¥₹]|[A-Z]{3})")
_NUMERAL = re.compile(r"\d+(?:,\d{3})*(?:\.\d+)?")
_CUE = re.compile(
    r"\b(?:no|not|never|without|denies|denied|may|might|could|expects?|plans?|"
    r"up to|if|unless|subject to|pending|conditional|proposed|forecast|about|"
    r"non[-‐‑ ]?binding|approximately|at least|at most)\b|n['’]t\b|[≥≤≈<>]",
    re.I,
)
_FACT = {"entity", "metric", "value", "unit", "attribution", "negation", "modality"}


def _fields(obj, required, path, optional=()):
    if not isinstance(obj, dict) or not required <= obj.keys() or obj.keys() - required - set(optional):
        raise ValueError(f"{path} requires {sorted(required)} with optional {sorted(optional)}")


def _string(value, path, body=False, limit=256):
    if not isinstance(value, str) or len(value) > limit:
        raise ValueError(f"{path} must be a string of at most {limit} characters")
    if not value.strip() or (not body and value != value.strip()):
        raise ValueError(f"{path} must be a nonempty string, trimmed except for source text")
    value.encode("utf-8")  # Reject isolated surrogates before writing a JSON result.
    return value


def _time(value, path):
    if not _STAMP.fullmatch(_string(value, path)) or value.endswith("-00:00"):
        raise ValueError(f"{path} needs seconds and an explicit known UTC offset or Z")
    try:
        # Python 3.10 accepts only three or six fractional digits.
        stamp = re.sub(r"\.(\d{1,6})", lambda m: "." + m[1].ljust(6, "0"), value)
        return datetime.fromisoformat(stamp.replace("Z", "+00:00"))
    except ValueError as exc:
        raise ValueError(f"{path} is not a calendar timestamp") from exc


def _literal(text, token):
    left = r"(?<!\w)" if token[0].isalnum() else ""
    right = r"(?!\w)" if token[-1].isalnum() else ""
    return re.search(left + re.escape(token) + right, text) is not None


def _valid_unit(unit):
    if unit in {"%", "‰", "$", "€", "£", "¥", "₹"}:
        return True
    words = re.split(r"[\s/-]+", unit)
    # Disallow numeric fragments disguised as part of a unit, e.g. 5 + "00 seats".
    return (all(w.isalpha() for w in words) and words[-1].casefold() not in {"per", "each", "every", "a", "an"}
            and any(not _BARE_SCALE.fullmatch(w) for w in words))


def _partial_start(text, start):
    """Reject decimal tails, unsigned fragments and spaced thousands."""
    if start and (text[start - 1].isalnum() or text[start - 1] in "_.,'’"):
        return True
    pos = start
    while pos and text[pos - 1].isspace():
        pos -= 1
    if pos and (text[pos - 1].isdigit() or text[pos - 1] in "+−-/⁄∕／‐‑‒–—"):
        return True
    return pos >= 2 and text[pos - 1] in ".,'’" and text[pos - 2].isdigit()


def _quantity(text, value, unit):
    """Anchor a complete number and adjacent unit, including a written scale."""
    if not _VALUE.fullmatch(value) or not _valid_unit(unit):
        return False
    number, label = re.escape(value), re.escape(unit)
    gap = r"[ \t\u00a0\u202f]*"
    for prefix, expression in ((False, number + gap + label), (True, label + gap + number)):
        if prefix and not _PREFIX.fullmatch(unit):
            continue
        for match in re.finditer(expression, text):
            start, end = match.span()
            if _partial_start(text, start):
                continue
            if end < len(text) and (text[end].isalnum() or text[end] == "_"):
                continue
            if _CONTINUATION.match(text, end):
                continue
            if not prefix or not _MORE.match(text, end):
                return True
    return False


def _fact(fact, text, path):
    _fields(fact, _FACT, path)
    for key, value in fact.items():
        if key in ("negation", "modality") and value is None:
            continue
        _string(value, f"{path}.{key}")
        if key not in ("value", "unit") and not _literal(text, value):
            raise ValueError(f"{path}.{key} needs literal wording from this record")
    if not _quantity(text, fact["value"], fact["unit"]):
        raise ValueError(f"{path} needs a complete literal number with its adjacent unit and scale")
    return dict(fact)


def audit_news(obj):
    """Keep every record. CURRENT only describes the supplied publication timeline."""
    _fields(obj, {"as_of", "records"}, "news")
    cutoff = _time(obj["as_of"], "as_of")
    if not isinstance(obj["records"], list) or not 1 <= len(obj["records"]) <= 256:
        raise ValueError("records must be an array of 1 to 256 records")

    rows, times, revisions = {}, {}, {}
    total_facts = 0
    for index, record in enumerate(obj["records"]):
        path = f"records[{index}]"
        _fields(record, {"id", "source", "published_at", "text"}, path, ("facts", "revises"))
        rid = _string(record["id"], f"{path}.id")
        if not _ID.fullmatch(rid) or rid in rows:
            raise ValueError(f"{path}.id is invalid or duplicated")
        _string(record["source"], f"{path}.source", limit=2048)
        text = _string(record["text"], f"{path}.text", body=True, limit=65536)
        times[rid] = _time(record["published_at"], f"{path}.published_at")
        if "revises" in record:
            prior = _string(record["revises"], f"{path}.revises")
            if prior in revisions:
                raise ValueError(f"{path}.revises branches an existing revision chain")
            revisions[prior] = rid
        facts = record.get("facts", [])
        if not isinstance(facts, list) or len(facts) > 32:
            raise ValueError(f"{path}.facts must be an array of at most 32 annotations")
        total_facts += len(facts)
        if total_facts > 256:
            raise ValueError("use at most 256 annotations across the records")
        checked = [_fact(f, text, f"{path}.facts[{i}]") for i, f in enumerate(facts)]
        rows[rid] = {**record, "facts": checked}

    # Strictly increasing times rule out cycles even for out-of-order input.
    for prior, rid in revisions.items():
        if (prior not in rows or rows[prior]["source"] != rows[rid]["source"]
                or times[prior] >= times[rid]):
            raise ValueError(f"{rid} must revise an earlier record from the same source")

    warnings, current, bodies, claims = [], [], {}, {}

    def warn(code, ids, message):
        warnings.append({"code": code, "ids": list(ids), "message": message})

    for rid, row in rows.items():
        if times[rid] > cutoff:
            row["state"] = "FUTURE"
        elif rid in revisions and times[revisions[rid]] <= cutoff:
            row["state"] = "SUPERSEDED"
        else:
            row["state"] = "CURRENT"
            current.append(rid)
            bodies.setdefault(row["text"], []).append(rid)
            if not row["facts"]:
                warn("NO_FACTS", [rid], "No quantitative annotations supplied. Retain the original text.")
            else:
                numbers = _NUMERAL.finditer(row["text"])
                next(numbers, None)
                if next(numbers, None) is not None:
                    warn("MULTIPLE_QUANTITIES", [rid],
                         "Verify which figure belongs to each entity, metric, period and speaker.")
            if _CUE.search(row["text"]):
                warn("QUALIFIERS", [rid], "Review possible conditions, forecasts or negation in context.")
            for fact in row["facts"]:
                key = (fact["entity"].casefold(), fact["metric"].casefold())
                variants, ids = claims.setdefault(key, (set(), {}))
                variants.add(tuple(fact[k] for k in ("value", "unit", "negation", "modality")))
                ids[rid] = None

    if not current:
        warn("NO_CURRENT", [], "No record was published by the cutoff.")
    for ids in bodies.values():
        if len(ids) > 1:
            warn("DUPLICATE_TEXT", ids, "Identical text. Check for syndication before counting sources.")
    for (entity, metric), (variants, ids) in claims.items():
        if len(variants) > 1:
            warn("POSSIBLE_CONFLICT", ids,
                 f"Compare scope, period, units and qualifiers for {entity} / {metric} before combining.")

    return {"status": "REVIEW", "as_of": obj["as_of"], "current_ids": current,
            "records": list(rows.values()), "warnings": warnings}
