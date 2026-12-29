"""Independently replay the four-list search using the local Parquet cache.

Run python -B tests/verify_pool.py with PyArrow already available. This reads
only pinned local inputs and the published count file. No network or writes.
"""
from collections import Counter
from hashlib import sha256
from itertools import combinations, combinations_with_replacement, product
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import public_qa as qa


SCALE = 2304
SCHEDULES = tuple(combinations_with_replacement(range(16), 4))
PANELS = ("rows", "vsRows", "bothRows")
# Freeze the previously used allocation_replay subject partition independently.
FOLDS = {
    "places": (0, 1, 2, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 28, 32),
    "science": (3, 4, 19, 20, 21, 33, 36, 37),
    "sports": (22, 25, 26, 27, 30, 31),
    "civics": (23, 34, 35),
    "culture": (24, 29, 38, 39),
}


def check(ok, reason):
    if not ok:
        raise ValueError(reason)


def read_checked(path, expected):
    data = path.read_bytes()
    check(sha256(data).hexdigest() == expected, "Archive checksum mismatch.")
    return data


def reference(question):
    # The same alias set appears twice in one published reference.
    groups = {frozenset(s.strip().casefold() for s in aliases)
              for aliases in question["answers"]}
    mapping = {}
    for bit, group in enumerate(groups):
        check(group and "" not in group, "Empty reference entry.")
        for term in group:
            check(term not in mapping, "Ambiguous reference entry.")
            mapping[term] = 1 << bit
    return len(groups), mapping


def archive():
    import pyarrow as pa
    import pyarrow.parquet as pq

    source = json.loads(read_checked(qa.CACHE / "manifest.json", qa.MANIFEST_HASH))
    key = json.loads(read_checked(qa.CACHE / qa.KEY_HASH, qa.KEY_HASH))
    ids = {prompt: i for i, prompt in enumerate(key)}
    references = [reference(entry) for entry in key.values()]
    check(len(ids) == 40 and sum(n for n, _ in references) == 1642, "Key size changed.")
    topics = [[[] for _ in range(16)] for _ in ids]
    complete = [True] * len(ids)
    for m, model in enumerate(qa.MODELS):
        for mode, method in enumerate(("Sequence", "VS-Standard")):
            meta = source[method + "_" + model]
            raw = read_checked(qa.CACHE / meta["sha256"], meta["sha256"])
            check(len(raw) == meta["bytes"], "Size mismatch.")
            table = pq.ParquetFile(pa.BufferReader(raw)).read(use_threads=False)
            check(table.num_rows == 200, "Wrong number of model lists.")
            for row in table.to_pylist():
                check(row["model"] == model and row["prompt"] in ids, "Unknown source.")
                i = ids[row["prompt"]]
                choices = json.loads(row["responses"])
                check(isinstance(choices, list), "Invalid list.")
                complete[i] &= len(choices) == 20 and all(c["text"].strip() for c in choices)
                aliases = references[i][1]
                bits = hits = 0
                for answer in choices[:20]:
                    bit = aliases.get(answer["text"].strip().casefold(), 0)
                    bits |= bit
                    hits += int(bit != 0)
                topics[i][2 * m + mode].append((bits, hits))
    for i, topic in enumerate(topics):
        check(all(len(rows) == 5 for rows in topic), "Incomplete topic.")
        panels = [0, 0]
        reachable = 0
        for arm, lists in enumerate(topic):
            panels[arm % 2] |= lists[0][0]
            for bits, _ in lists[1:]:
                reachable |= bits
        panels.append(panels[0] | panels[1])
        yield references[i][0], panels, reachable, [lists[1:] for lists in topic], complete[i]


def draws(lists, n):
    # Draw indices, retaining the multiplicity of coincidentally identical lists.
    result = []
    for batch in combinations(lists, n):
        bits = slots = 0
        for valid, count in batch:
            bits |= valid
            slots += count
        result.append((bits, slots))
    return result


def enumerate_scores(panels, arms):
    # Distinct lists in a repeated arm are drawn without replacement. Draws
    # in different arms are independent, even for the same underlying model.
    subsets = {(i, n): draws(lists, n) for i, lists in enumerate(arms)
               for n in range(1, 5)}
    outcomes = {}
    outside, outside_vs, outside_both = (~mask for mask in panels)
    executed = 0
    for schedule in SCHEDULES:
        pools = [subsets[key] for key in Counter(schedule).items()]
        # Pad to four groups to keep the inner loop small.
        pools.extend([[(0, 0)]] * (4 - len(pools)))
        extra = vs = both = distinct = matched = count = 0
        for (a, w), (b, x), (c, y), (d, z) in product(*pools):
            bits = a | b | c | d
            extra += (bits & outside).bit_count()
            vs += (bits & outside_vs).bit_count()
            both += (bits & outside_both).bit_count()
            distinct += bits.bit_count()
            matched += w + x + y + z
            count += 1
        check(SCALE % count == 0, "Non-integral expected count.")
        executed += count
        outcomes[schedule] = tuple(n * (SCALE // count)
                                   for n in (extra, vs, both, distinct, matched))
    check(executed == 635376, "Did not cover all four-list subsets.")
    return outcomes


def eligible():
    single = [s for s in SCHEDULES if s[0] // 2 == s[-1] // 2]
    ordinary = [s for s in SCHEDULES if not any(i % 2 for i in s)]
    vs = [s for s in SCHEDULES if all(i % 2 for i in s)]
    return {
        "ordinary": [s for s in ordinary if s[0] == s[-1]],
        "vs": [s for s in vs if s[0] == s[-1]],
        "single": single,
        "ordinaryPool": ordinary,
        "vsPool": vs,
        "pool": SCHEDULES,
        "breadth": [s for s in SCHEDULES if len({i // 2 for i in s}) == 4],
        "standalone": SCHEDULES,
        "soloTotal": single,
    }


def verify(doc):
    check(doc["denominator"] == SCALE and doc["arms"] == list(qa.MODELS)
          and doc["topics"] == list(qa.TOPICS), "Incorrect scale or source labels.")
    check(len(doc["profiles"]) == 40, "Incomplete frequency profiles.")
    choices = eligible()
    check(sorted(i for fold in FOLDS.values() for i in fold) == list(range(40)),
          "Invalid subject partition.")
    rows = []
    for name in PANELS:
        indexed = {row["topic"]: row for row in doc[name]}
        check(len(doc[name]) == 40 and set(indexed) == set(range(40)),
              f"Incomplete topics in {name}.")
        rows.append(indexed)

    outcomes = []
    for topic, (groups, panels, reachable, arms, complete) in enumerate(archive()):
        marks = Counter()
        for k in range(groups):
            bit = 1 << k
            seen = (1 if panels[0] & bit else 0) + (2 if panels[1] & bit else 0)
            counts = "".join(str(sum(bool(mask & bit) for mask, _ in arm)) for arm in arms)
            marks[seen, counts] += 1
        slots = [sum(count for _, count in arm) for arm in arms]
        profile = {"topic": topic, "complete": complete, "groups": groups, "slots": slots,
                   "counts": [[m, c, v] for (m, c), v in sorted(marks.items())]}
        check(doc["profiles"][topic] == profile, f"Incorrect frequency profile on topic {topic}.")
        for panel, table in zip(panels, rows, strict=True):
            row = table[topic]
            check(row["groups"] == groups and row["panel"] == panel.bit_count()
                  and row["reachable"] == (reachable & ~panel).bit_count(),
                  f"Incorrect key or reference count on topic {topic}.")
            check(set(row["methods"]) == set(choices), f"Missing methods on topic {topic}.")
        outcomes.append(enumerate_scores(panels, arms))

    checked = 0
    for family, omitted in FOLDS.items():
        training = [result for i, result in enumerate(outcomes) if i not in omitted]
        totals = {s: tuple(map(sum, zip(*(values[s] for values in training), strict=True)))
                  for s in SCHEDULES}
        for mode, table in enumerate(rows):
            for name, schedules in choices.items():
                metric = 3 if name in ("standalone", "soloTotal") else mode
                best = min(schedules, key=lambda s: (-totals[s][metric], -totals[s][4], s))
                for topic in omitted:
                    where = f"{PANELS[mode]}, {family}, {name}, topic {topic}"
                    check(table[topic]["family"] == family, f"Unexpected fold in {where}.")
                    entry = table[topic]["methods"][name]
                    check(entry["arms"] == list(best), f"Selection mismatch in {where}.")
                    expected = outcomes[topic][best]
                    check(entry["scores"] == [expected[mode], expected[3], expected[4]],
                          f"Expected score mismatch in {where}.")
                    checked += 1
    print(f"Verified {checked} selections and score triples across 3 references, "
          f"{len(FOLDS)} folds and {len(SCHEDULES):,} schedules. "
          f"Enumerated {len(outcomes) * 635376:,} whole-list subsets.")


if __name__ == "__main__":
    verify(json.loads((qa.ROOT / "pool-study.json").read_bytes()))
