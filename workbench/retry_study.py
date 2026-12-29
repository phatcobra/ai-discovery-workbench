"""Replay ordered WONI labels. Never download or execute submitted programs."""
import argparse
import json
import re
from collections import Counter
from fractions import Fraction
from hashlib import sha256
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parent
CACHE = ROOT.parent / "work" / "woni"
SOURCE = "https://huggingface.co/datasets/euisuh/WONI-correctness"
REV = "f0c49d2d0e148c4207b8a77054cf427c1b0993a3"
MANIFEST = "5bf4c142d732309b87b2afbf8f8877e9daba761733fd508298100fa95c4cd112"
MODELS = ("ChatGPT", "StarCoder")
FILES = [f"heldout-{m.lower()}-temp08.eval_results.json" for m in MODELS]
IDS = [f"HumanEval/{i}" for i in range(32, 164)]


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def read(name, digest, fetch):
    require(name in ["MANIFEST.json", "LICENSE", "NOTICE.md", *FILES], "Unlisted file")
    local = CACHE / name
    if fetch and not local.exists():
        with urlopen(f"{SOURCE}/resolve/{REV}/{name}", timeout=30) as response:
            data = response.read(500000)
        require(sha256(data).hexdigest() == digest, "Unexpected download for " + name)
        CACHE.mkdir(parents=True, exist_ok=True)
        with local.open("xb") as f:
            f.write(data)
    data = local.read_bytes()
    require(sha256(data).hexdigest() == digest, "Cache mismatch for " + name)
    return data


def load(fetch):
    manifest = json.loads(read("MANIFEST.json", MANIFEST, fetch))
    hashes = manifest["sha256"]
    license_text = read("LICENSE", hashes["LICENSE"], fetch)
    read("NOTICE.md", hashes["NOTICE.md"], fetch)
    return [json.loads(read(n, hashes[n], fetch)) for n in FILES], license_text


def extract(docs):
    require(len(docs) == 2, "Need two archives")
    for doc in docs:
        require(set(doc["eval"]) == set(IDS), "Wrong tasks")
        require(doc["hash"] == "84f4b93a1270b492e4c54d5212da7a5b" and
                doc["provenance"]["evalplus"] == "0.2.1", "Wrong evaluation")
    rows = []
    for task in IDS:
        ids, labels = {}, {}
        samples = [[], []]
        for m, doc in enumerate(docs):
            entries = doc["eval"][task]
            require(len(entries) == 8, "Wrong sample count")
            for i, entry in enumerate(entries):
                require(entry["task_id"] == task and type(entry["sample_index"]) is int
                        and entry["sample_index"] == i, "Unmatched sample")
                h = entry["solution_sha256"]
                require(re.fullmatch("[0-9a-f]{64}", h), "Bad solution digest")
                pair = [entry["base_status"], entry["plus_status"]]
                require(set(pair) <= {"pass", "fail"}, "Unrecognized status")
                require(labels.setdefault(h, pair) == pair, "Conflicting duplicate")
                samples[m].append([ids.setdefault(h, len(ids)+1), *pair])
        rows.append({"id": task, "samples": samples})
    return rows


def choices(hashes, basic, model, first=None):
    """Only basic labels and exact identity are visible to the retry ordering."""
    groups = [[i for i, ok in enumerate(basic) if ok and i // 8 == j]
              for j in (model, 1-model)]
    if first is None:
        return groups[0]
    return [[i for i in group if hashes[i] != hashes[first]] for group in groups]


def start(samples, model):
    flat = samples[0] + samples[1]
    hashes = [x[0] for x in flat]
    basic = [x[1] == "pass" for x in flat]
    first = next(iter(choices(hashes, basic, model)), None)
    action = {"first": first, "same": None, "other": None, "hybrid": None}
    if first is not None and flat[first][2] == "fail":
        same, other = choices(hashes, basic, model, first)
        action.update(same=next(iter(same), None), other=next(iter(other), None),
                      hybrid=next(iter(other or same), None))
    return action


def passed(x):
    return x[1] == x[2] == "pass"


def events(row, model, shuffled):
    """Each start yields mass one. Average exactly over order when requested."""
    flat = row["samples"][0] + row["samples"][1]
    if not shuffled:
        yield 1, row["starts"][model]
        return
    hashes = [x[0] for x in flat]
    basic = [x[1] == "pass" for x in flat]
    initial = choices(hashes, basic, model)
    for first in initial or [None]:
        s, o = ([], [])
        if first is not None and not passed(flat[first]):
            s, o = choices(hashes, basic, model, first)
        # Conditional on the first basic pass, the remaining within-source
        # order is uniform, independent of the other generator's order.
        weight = Fraction(1, max(1,len(initial)) * max(1,len(s)) * max(1,len(o)))
        for i in s or [None]:
            for j in o or [None]:
                yield weight, {"first": first, "same": i, "other": j, "hybrid": i if j is None else j}


def summary(rows, models=(0, 1), shuffled=False):
    counts = Counter(dict.fromkeys(("n","noFirst","kept","failed"), 0))
    methods = {k:Counter(attempts=0, missing=0, rescued=0, total=0)
               for k in ("same","other","hybrid")}
    shared = Counter(n=0, onlySame=0, onlyOther=0, both=0, neither=0)
    for row in rows:
        flat = row["samples"][0] + row["samples"][1]
        for m in models:
            for w, a in events(row, m, shuffled):
                counts["n"] += w
                if a["first"] is None:
                    counts["noFirst"] += w
                elif passed(flat[a["first"]]):
                    counts["kept"] += w
                else:
                    counts["failed"] += w
                    for k, c in methods.items():
                        if a[k] is None:
                            c["missing"] += w
                        else:
                            c["attempts"] += w
                            if passed(flat[a[k]]):
                                c["rescued"] += w
                    if a["same"] is not None and a["other"] is not None:
                        shared["n"] += w
                        i = int(passed(flat[a["same"]])) + 2*int(passed(flat[a["other"]]))
                        shared[("neither","onlySame","onlyOther","both")[i]] += w
    for c in methods.values():
        c["total"] = counts["kept"] + c["rescued"]
    return {**counts, **methods, "shared":shared}


def pool(rows, models):
    successes = [len({x[0] for m in models for x in r["samples"][m] if passed(x)})
                 for r in rows]
    return {"tasks": len(rows), "solved": sum(n>0 for n in successes),
                "sole": successes.count(1), "distinct": sum(successes)}


def build(rows):
    for r in rows:
        r["starts"] = [start(r["samples"], m) for m in (0, 1)]
    def report(shuffled):
        return {"all": summary(rows, shuffled=shuffled),
                    "byModel": [summary(rows,(m,),shuffled) for m in (0, 1)]}
    result = report(False)
    result["pools"] = [pool(rows,g) for g in [(0,), (1,), (0,1)]]
    return {"schema": 1, "revision": REV, "source": SOURCE, "models": list(MODELS),
                "rows": rows, "summary": result, "sensitivity": report(True)}


def encode(doc):
    return (json.dumps(doc, separators=(",",":"), default=lambda x:round(float(x),6))+"\n").encode()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fetch", action="store_true", help="Fetch missing pinned labels and notices")
    parser.add_argument("--write", action="store_true", help="Create new release files only")
    args = parser.parse_args()
    docs, license_text = load(args.fetch)
    doc = build(extract(docs))
    for name, body in (("retry-study.json", encode(doc)), ("WONI-LICENSE.txt", license_text)):
        p = ROOT / name
        if args.write and not p.exists():
            with p.open("xb") as target:
                target.write(body)
        require(body == p.read_bytes(), "Reconstruction differs for " + name)
        print(name, sha256(body).hexdigest())
    print(encode({"summary":doc["summary"], "sensitivity":doc["sensitivity"]}).decode())


if __name__ == "__main__":
    main()
