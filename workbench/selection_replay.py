"""Offline replay of a fixed-size shortlist. Only summary counts leave the cache."""
import argparse
import functools
import json
import operator
from collections import Counter

import public_qa as qa
from node_runner import run_node

OUT = qa.ROOT / "selection-counts.json"
BASE_HASH = "ad4fe3b7bb77dc106cea63407789194a034848e26e0d876670d2b6bd3466585b"
# The original study metrics and its archive are unchanged. The same JS function
# used by the interactive review receives anonymous canonical group numbers.
DRIVER = """
const {selectRounds}=require("./evidence-study.js");
const pairs=JSON.parse(require("node:fs").readFileSync(0,"utf-8"));
process.stdout.write(JSON.stringify(pairs.map(arms=>arms.map(batches=>
  [1,2,3,4,5].map(n=>{
    const {first,memory,slots,pool,uniform}=selectRounds(batches,n);
    return [first,memory,slots,pool,Number(uniform.toFixed(8))]
  })
))));
"""


def candidates(seq, banned):
    qa.require(len(seq)==100,"Invalid slot count.")
    return [[key for key in seq[j:j+20] if key is not None and key not in banned]
            for j in (20,40,60,80)]


def verified_batches():
    """Only anonymous eligible group labels, in original list order."""
    original = qa.OUT.read_bytes()
    qa.require(qa.digest(original)==BASE_HASH,"Original archive summary changed.")
    reference = json.loads(original)["pairs"]
    raw = (qa.CACHE/"manifest.json").read_bytes()
    qa.require(qa.digest(raw)==qa.MANIFEST_HASH,"Unexpected source manifest.")
    manifest = json.loads(raw)
    questions = json.loads(qa.cached(qa.KEY_HASH))
    aliases = {q:qa.index_groups(x["answers"])[0] for q,x in questions.items()}
    masked = []
    for model in qa.MODELS:
        tables = [qa.split_rows(qa.rows(manifest[method+"_"+model]),method,model,questions)
                  for method in qa.METHODS]
        for i,q in enumerate(questions):
            labels = [qa.score(table[q],1 if j==0 else 20,aliases[q])[0] for j,table in enumerate(tables)]
            common = Counter(x for x in labels[0][:20] if x is not None)
            banned = {k for k,_ in common.most_common(3)}
            ref = reference[len(masked)]
            qa.require((model,i,len(banned))==(ref["model"],ref["topic"],ref["excluded"]),"Pair mismatch.")
            inputs = [candidates(seq,banned) for seq in labels[1:]]
            for arm,batches in zip(ref["arms"][1:],inputs,strict=True):
                flat = functools.reduce(operator.iadd, batches, [])
                qa.require((len(flat),len(set(flat)))==(arm["retained"],arm["outside"]),"Verifier mismatch.")
            masked.append(inputs)
    qa.require(len(masked)==len(reference)==320,"Missing comparison.")
    return masked


def calculate():
    masked=verified_batches()
    proc = run_node(["-e",DRIVER],stdin_data=json.dumps(masked).encode(),cwd=qa.ROOT,
                          capture_output=True,check=True,timeout=30)
    return {"schema":1,"base":BASE_HASH,"rows":json.loads(proc.stdout)}


def summary(data):
    for n in (1,2,3,4,5):
        pairs = [[arm[n-1] for arm in row] for row in data["rows"]]
        def wtl(d):
            return (sum(x>0 for x in d),d.count(0),sum(x<0 for x in d))
        for j in (0,1):
            print(n,qa.METHODS[j+1],tuple(map(sum,zip(*(p[j] for p in pairs)))),
                  "memory vs first",wtl([p[j][1]-p[j][0] for p in pairs]))
        print("VS vs list with memory",wtl([b[1]-a[1] for a,b in pairs]))


if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--write",action="store_true",help="Update summary from the verified local cache.")
    args=cli.parse_args()
    data=calculate()
    result=json.dumps(data,sort_keys=True,separators=(",",":")).encode()+b"\n"
    if args.write:
        OUT.write_bytes(result)
    else:
        qa.require(result==OUT.read_bytes(),"Different result from shipped counts.")
    summary(data)
    print("Count file SHA-256",qa.digest(result))
