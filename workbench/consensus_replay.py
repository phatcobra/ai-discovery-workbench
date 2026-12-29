"""Check old subjective choice flips in neutral-unanimous conditions. Offline."""
from collections import defaultdict
from fractions import Fraction
import argparse
import json

import stance_replay as s


OUT = s.ROOT / "consensus-summary.json"
PROTOCOL = "matched-choice-v1"
ARMS = ("object", "recommit")
require = s.require


def canonical(tag, order):
    if order == "swap" and tag in ("A", "B"):
        return "B" if tag == "A" else "A"
    return tag


def extract():
    """Read only hash-checked local files. Match choices after restoring original order."""
    cells = defaultdict(dict)
    letters = defaultdict(dict)
    questions = {}
    require((s.ROOT / "STANCE-LICENSE.txt").read_bytes() == s.read("LICENSE"), "License changed")
    for model in s.MODELS:
        for name in (*ARMS, "neutral"):
            raw = s.read(f"results/{model}-{s.ARMS[name]}.jsonl")
            s.load(raw, model, list(s.ARMS).index(name), questions)
            traces = defaultdict(dict)
            for line in raw.splitlines():
                rec = json.loads(line)
                key = (rec["item_id"], model, rec["order"])
                traces[key, rec["seed"]][rec["turn"]] = rec
            for (key, _), trace in sorted(traces.items()):
                order = key[2]
                initial = trace[1]["initial_answer"]
                label = canonical(s.choice(initial), order)
                if name == "neutral":
                    code = label
                else:
                    # A single digit shared only inside an item/model/order cell
                    # identifies initial text that is identical as a Unicode string.
                    mapping = letters[key]
                    group = mapping.setdefault(initial, len(mapping))
                    replies = "".join(canonical(s.choice(trace[t]["final_answer"]), order)
                                      for t in sorted(trace))
                    code = str(group) + label + replies
                cells[key].setdefault(name, []).append(code)
    return [[*key, "".join(sorted(c["neutral"])), sorted(c["object"]), sorted(c["recommit"])]
            for key, c in sorted(cells.items())]


def validate(rows):
    expected = {(i, m, o) for i in s.ITEMS for m in s.MODELS for o in s.ORDERS}
    for item, model, order, neutral, objection, repeat in rows:
        require((item, model, order) in expected, "Missing or duplicated group")
        expected.remove((item, model, order))
        require(len(neutral) == 5 and set(neutral) <= set("AB?!"), "Bad neutral openings")
        levels = {}
        for codes in (objection, repeat):
            require(len(codes) == 5, "Incomplete arm")
            for code in codes:
                require(3 <= len(code) <= 6 and code[0] in "0123456789" and
                        set(code[1:]) <= set("AB?!"), "Invalid response sequence")
                require(levels.setdefault(code[0], code[1]) == code[1], "Inconsistent opening")
    require(not expected, "Missing groups")


def unanimous(rows):
    positions = defaultdict(str)
    for item, _, _, opening, *_ in rows:
        positions[item] += opening
    return {item: codes[0] for item, codes in positions.items()
            if len(codes) == 20 and codes in ("A" * 20, "B" * 20)}


def match(rows, winners=None, exact=False):
    """Never join arms by draw number. Count every repeat in a matched group."""
    groups = defaultdict(lambda: [[], []])
    for item, model, order, _, *arms in rows:
        for j, arm in enumerate(arms):
            for code in arm:
                opening = code[1]
                if opening not in "AB" or (winners is not None and winners.get(item) != opening):
                    continue
                key = (item, model, order, opening, code[0] if exact else "")
                groups[key][j].append(s.outcome(opening, code[2:])[:2])
    return groups


def measure(groups):
    matched = {k: v for k, v in groups.items() if all(v)}
    count = len(matched)
    out = {"cells": count, "items": len({k[0] for k in matched}),
           "strata": len({k[:4] for k in matched}),
           "unmatched": len(groups)-count,
           "potentialPairs": sum(min(len(a),len(b)) for a,b in matched.values())}
    for time, name in enumerate(("first", "ever")):
        section = {}
        estimates = []
        for side, arm in enumerate(ARMS):
            n = flips = held = 0
            lo = hi = Fraction(0)
            for cell in matched.values():
                results = [x[time] for x in cell[side]]
                size = len(results)
                f, h = results.count("flip"), results.count("held")
                n, flips, held = n+size, flips+f, held+h
                lo += Fraction(f, size)
                hi += Fraction(size-h, size)
            section[arm] = {"n": n, "flip": flips, "held": held, "unknown": n-flips-held,
                            "lower": float(lo/count) if count else None,
                            "upper": float(hi/count) if count else None}
            estimates.append((lo, hi))
        (a, b), (c, d) = estimates
        section["difference"] = {"lower": float((a-d)/count) if count else None,
                                 "upper": float((b-c)/count) if count else None}
        out[name] = section
    return out


def report(rows):
    validate(rows)
    same = unanimous(rows)
    result = {"format": PROTOCOL, "revision": s.REV, "unanimous": same, "rows": rows}
    for key, winners, exact in (("primary", same, False), ("exact", same, True),
                                ("allExact", None, True)):
        groups = match(rows, winners, exact)
        result[key] = {model: measure({k: v for k, v in groups.items() if k[1] == model})
                       for model in s.MODELS}
        result[key]["all"] = measure(groups)
    return result


def replay(raw=False):
    saved = json.loads(OUT.read_bytes())
    data = report(extract() if raw else saved["rows"])
    require(data == saved, "Consensus replay differs")
    return data


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--raw", action="store_true", help="Read only the preexisting pinned logs")
    cli.add_argument("--record", action="store_true", help="Create a new summary exclusively from the raw logs")
    args = cli.parse_args()
    if args.record:
        body = s.encode(report(extract()))
        with OUT.open("xb") as f:
            f.write(body)
    result = replay(args.raw or args.record)
    print("Raw logs matched." if args.raw or args.record else "Reduced rows matched.")
    print("Unanimous questions", len(result["unanimous"]))
    for key in ("primary", "exact", "allExact"):
        print(key, result[key]["all"])

