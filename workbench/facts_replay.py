"""Replay signed rules from training data, without exposing answers to solver."""
import hashlib
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

from node_runner import run_node

ROOT=Path(__file__).resolve().parent
SOURCE=ROOT.parent/"work"/"proof-train-d3.parquet"
STUDY=ROOT/"fact-study.json"
if "--inputs" in sys.argv:
    STUDY=ROOT/"fact-inputs.json"
PIN="d0aa84364fb262ac8dad1685cc27f48b45593cda66852cbcbcd706ddb2527c20"
PLANSHA="5c4de9ee22b3dbc911b0e077fc640fff810f0902233276627bc58db688a64711"
def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()
def require(ok,reason):
    if not ok:raise ValueError(reason)
def atoms(s):
    result=[]
    for b in re.findall(r'\(([^()]+)\)',s['representation']):
        a=tuple(re.findall(r'"([^"]+)"',b))
        require(len(a)==4 and a[-1] in {'+','-','~'},'Literal')
        result.append(a)
    return result
def parse(row):
    facts=[atoms(r)[0] for r in json.loads(row['triples']).values()]
    rules=[atoms(r) for r in json.loads(row['rules']).values()]
    questions=list(json.loads(row['questions']).values())
    targets=[atoms(x)[0] for x in questions]
    values={a[0] for a in facts}|{a[2] for a in facts if a[1]!='is'}
    compiled=set()
    for r in rules:
        require(len(r) in {2,3},'Rule size')
        for v in values:
            compiled.add(tuple((v if a[0] in {'someone','something'} else a[0],*a[1:]) for a in r))
    vocab=sorted({a[:3] for r in [facts,targets,*compiled] for a in r})
    index={key:2*i+1 for i,key in enumerate(vocab)}
    encode=lambda a:index[a[:3]]+(a[-1]!='+')
    dto={'facts':sorted(map(encode,facts)),'rules':sorted([encode(a) for a in r] for r in compiled),'queries':list(map(encode,targets))}
    answers=[{True:"yes",False:"no","Unknown":"open"}[r['answer']] for r in questions]
    return dto,answers
def run():
    import pyarrow.parquet as pq
    require(sha(SOURCE)==PIN and sha(ROOT/'FACTS-PLAN.md')==PLANSHA,'Source or plan changed')
    summaries=defaultdict(Counter)
    seen=set()
    errors=[]
    for batch in pq.ParquetFile(SOURCE).iter_batches(batch_size=1024,columns=['id','triples','rules','questions'],use_threads=False):
        records=batch.to_pylist()
        tasks=[parse(row) for row in records]
        data=''.join(json.dumps(ground,separators=(',',':'))+'\n' for ground,refs in tasks)
        proc=run_node(['facts_engine.cjs']+(['--inputs'] if '--inputs' in sys.argv else []),cwd=ROOT,stdin_data=data,text=True,check=True,timeout=180)
        for row,(_,refs),raw in zip(records,tasks,proc.stdout.splitlines(),strict=True):
            name=row['id']
            require(name not in seen,'Duplicate ID')
            seen.add(name)
            replies,counts=json.loads(raw)
            err=sum(a!=b for a,b in zip(refs,replies,strict=True))
            if err:errors.append((name,err))
            for group in ['total',name.split('-')[0]]:
                summaries[group].update(counts)
                summaries[group].update(theories=1,questions=len(refs),errors=err)
    require(len(seen)==4816 and summaries['total']['questions']==69388,'Source size')
    return {"source": PIN,"plan": PLANSHA,"counts": summaries,"errors": errors}
if __name__=="__main__":
    data=run()
    print(data["counts"]["total"])
    if data['errors']:print('Mismatches',data['errors'][:8])
    raw=json.dumps(data,sort_keys=True,separators=(',',':')).encode()+b'\n'
    if '--record' in sys.argv:
        with STUDY.open('xb') as f:f.write(raw)
    if STUDY.exists():
        require(STUDY.read_bytes()==raw,'Replay differs')
        print(sha(STUDY))
