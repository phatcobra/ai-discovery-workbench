"""Compare all minimal proof and withdrawal sets to a separate exhaustive algorithm.
Existing PyArrow and cached pinned training Parquet required. No network.
"""
from collections import Counter
from pathlib import Path
import json
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from facts_replay import parse
from premise_oracle import many
from verify_rule_data import corpus, DIGEST

DRIVER = """
const P=require('./premise.js');
const readline=require('node:readline').createInterface({input:process.stdin});
readline.on('line',line=>{
  const dto=JSON.parse(line);
  const t=P.prepare(dto);
  console.log(JSON.stringify(dto.queries.map(q=>t.inspect(q))))
});
"""


def check(tasks, stats):
    data = ''.join(json.dumps(dto)+'\n' for dto, _ in tasks)
    proc = subprocess.run(['node', '-e', DRIVER], input=data, text=True, cwd=ROOT,
                          stdout=subprocess.PIPE, check=True, timeout=120)
    for (dto, labels), line in zip(tasks, proc.stdout.splitlines(), strict=True):
        stats["theories"] += 1
        facts, rules, qs = (dto[k] for k in ('facts', 'rules', 'queries'))
        oracle = many(facts, rules, qs)
        for q, key, expected, row in zip(qs, labels, oracle, json.loads(line), strict=True):
            if key != row["base"] or any(row[k] != v for k, v in expected.items()):
                raise ValueError("Question mismatch")
            stats["questions"] += 1
            stats[key] += 1
            if key == "open":
                continue
            paths = row[key]
            cuts = row["cuts"]
            direct = q in facts or (q+1 if q % 2 else q-1) in facts
            stats["decided"] += 1
            stats["direct"] += direct
            stats["directOnly"] += direct and len(paths) == 1
            stats["supports"] += len(paths)
            stats["cuts"] += len(cuts)
            stats["oneRemoval"] += len(cuts[0]) == 1
            stats["several"] += len(paths) > 1
            stats["severalShared"] += len(paths) > 1 and bool(row["shared"])
            stats["pair"] += row["separate"] is not None
            stats["noPairOrCommon"] += row["separate"] is None and not row["shared"]
            stats["missedByFirst"] += (row["separate"] or [0])[0] > 0


def replay():
    seen, stats, tasks = set(), Counter(), []
    for item in corpus():
        if item["id"] in seen:
            raise ValueError("Repeated theory")
        seen.add(item["id"])
        tasks.append(parse({k: json.dumps(item[k]) for k in ('triples','rules','questions')}))
        if len(tasks) >= 512:
            check(tasks, stats)
            tasks.clear()
    if tasks:
        check(tasks, stats)
    if len(seen) != 4816 or stats["questions"] != 69388:
        raise ValueError("Training coverage changed")
    return dict(trainingSha256=DIGEST, counts=stats)


if __name__ == "__main__":
    raw = json.dumps(replay(), sort_keys=True, indent=2) + "\n"
    path = ROOT/"premise-study.json"
    if '--record' in sys.argv:
        with path.open("xb") as out:
            out.write(raw.encode())
    if path.exists() and path.read_bytes() != raw.encode():
        raise ValueError("Aggregate changed")
    print(raw)
