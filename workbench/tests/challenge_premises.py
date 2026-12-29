"""Seeded development checks. No model. Two opinion fields, one untrusted target,
random copied reports, positive and negative facts, and cyclic rules.
"""
import json
import sys
from collections import Counter
from itertools import combinations
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fixture_stream import FixtureStream
from node_runner import run_node

ROOT = Path(__file__).resolve().parents[1]
DRIVER = """
const P=require('./premise.js');
require('node:readline').createInterface({input:process.stdin}).on('line',line=>{
 const doc=JSON.parse(line);
 const a=P.review(doc);
 const target=(doc.query-1)/2;
 doc.observed[target]="no";
 const flip=P.review(doc);
 if(a.session.observed.variants[0]!==flip.session.observed.variants[0])throw Error("Target changed the check");
 doc.observed=doc.observed.map(x=>x==="guessYes"?"guessNo":x==="guessNo"?"guessYes":x);
 doc.claims=doc.claims.map((_,i)=>"Authority insists "+i);
 doc.rules.reverse();
 const b=P.review(doc);
 if(a.session.observed.variants[0]!==b.session.observed.variants[0] ||
   a.session.observed.result!==b.session.observed.result)throw Error("Leaked preference");
 const r=a.report;
 const i=doc.observed.findIndex((x,j)=>j!==target&&["guessYes","guessNo","open"].includes(x)&&
   (!doc.links[j]||doc.links[j]!==doc.links[target]));
 let update=null;
 if(i>=0){doc.observed[i]="yes";update=P.review(doc).report.base}
 console.log(JSON.stringify([r.base,r.witnesses,r.withdrawals,r.recorded,flip.report.recorded,flip.report.base,update]));
});
"""


def sample(rng):
    n = rng.randint(3, 8)
    labels = [f"My pick {i}" for i in range(n)]
    obs = rng.choices(["yes","no","conflict","guessYes","guessNo","open"], [5,5,1,2,2,3], k=n)
    q = rng.randrange(n)
    obs[q] = "yes"
    links = rng.choices([0,1,2], [7,2,1], k=n)
    rules = []
    for _ in range(rng.randint(1, 14)):
        body = [rng.choice([2*x+1,2*x+2]) for x in rng.sample(range(n),rng.randint(1,3))]
        rules.append(body+[rng.randint(1,n*2)])
    return {"claims": labels,"observed": obs,"checkable": [False]*n,"query": 2*q+1,"rules": rules,"links": links}


def exhaustive(d):
    q, links = d["query"], d["links"]
    target = (q-1)//2
    grouped = {}
    for i, val in enumerate(d["observed"]):
        if i == target or (links[target] and links[i] == links[target]):
            continue
        for j, name in enumerate(["yes","no"]):
            if val in [name, "conflict"]:
                x = 2*i+1+j
                grouped.setdefault(512-links[i] if links[i] else x, set()).add(x)

    def infer(ids):
        got = set().union(*(grouped[i] for i in ids))
        while True:
            heads = {r[-1] for r in d["rules"] if got.issuperset(r[:-1])}
            if heads <= got:
                break
            got.update(heads)
        if any(x % 2 and x+1 in got for x in got):
            return "conflict"
        return "yes" if q in got else "no" if q+1 in got else "open"

    full = frozenset(grouped)
    table = {frozenset(s):infer(s) for n in range(len(full)+1) for s in combinations(full,n)}
    base = table[full]
    proofs, cuts = {}, {}
    if base != "open":
        for s, outcome in table.items():
            if outcome == base and all(table[s-{x}] != base for x in s):
                proofs[tuple(sorted(s))] = outcome
            if outcome != base and all(table[s|{x}] == base for x in full-s):
                cuts[tuple(sorted(full-s))] = outcome
    return base, proofs, cuts


def main():
    rng = FixtureStream("premises")
    docs = [sample(rng) for _ in range(1000)]
    proc = run_node(["-e",DRIVER],cwd=ROOT,text=True,check=True,timeout=120,
                          stdin_data="".join(json.dumps(d)+"\n" for d in docs))
    counts = Counter()
    for d,line in zip(docs,proc.stdout.splitlines(),strict=True):
        expected = exhaustive(d)
        base, proofs, cuts, entered_yes, entered_no, flipped, update = json.loads(line)
        def pairs(rows):
            return {tuple(row["ids"]):row["result"] for row in rows}
        if (base,pairs(proofs),pairs(cuts)) != expected:
            raise ValueError("Exhaustive calculation disagreed")
        counts[base] += 1
        counts["blind_changed"] += base != flipped
        counts["including_target_changed"] += entered_yes != entered_no
        counts["including_target_followed_both"] += (entered_yes, entered_no) == ("yes","no")
        target = (d["query"]-1)//2
        for i,x in enumerate(d["observed"]):
            if x not in ["guessYes","guessNo","open"] or (d["links"][i] and d["links"][i]==d["links"][target]):
                continue
            d["observed"][i] = "yes"
            if exhaustive(d)[0] != update:
                raise ValueError("Incorrect response to a new observation")
            counts["updates"] += 1
            counts["updates_changed"] += base != update
            break
        else:
            if update is not None:
                raise ValueError("Unexpected update")
    counts["pairs"] = len(docs)
    raw = json.dumps({"seed": 107307, "counts": counts},sort_keys=True,indent=2)+"\n"
    path = ROOT/"premise-challenge.json"
    if "--record" in sys.argv:
        with path.open("xb") as out:
            out.write(raw.encode())
    if path.read_bytes() != raw.encode():
        raise ValueError("Development counts changed")
    print("Synthetic paired software checks",raw)


if __name__ == "__main__":
    main()
