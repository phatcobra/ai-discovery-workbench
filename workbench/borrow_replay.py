"""Cross-question transfer on existing files. Export counts only."""
import json
import sys
from collections import Counter
from fractions import Fraction
from pathlib import Path

import public_qa as q
from pool_replay import LOCK

BASE = Path(__file__).parent
DEST = BASE/'borrow-study.json'
PLAN = 'ce6023d8c5b2907feff0ee92191afa1c12e067880462abb6b45caeccb461b61a'


def rank(pools, i):
    def sim(a,b):
        return Fraction(len(a&b),len(a|b)) if a or b else Fraction(0)
    target = pools[i]
    direct = [sim(target,s) if j!=i else 0 for j,s in enumerate(pools)]
    links = [max([direct[j]]+[w*sim(pools[k],s) for k,w in enumerate(direct) if w and k!=j])
             if j!=i else 0 for j,s in enumerate(pools)]
    pop = Counter()
    near, bridge = {},{}
    for j,pool in enumerate(pools):
        for name in pool-target:
            pop[name] += 1
            if direct[j]:
                near[name] = max(near.get(name,0),direct[j])
            if links[j]:
                bridge[name] = max(bridge.get(name,0),links[j])
    def ordered(count):
        return sorted(count,key=lambda x:(-count[x],x))
    return {'popular': ordered(pop),'direct': ordered(near),'bridge': ordered(bridge)}


def records():
    for f,h in {**LOCK,'BORROW-PLAN.md':PLAN}.items():
        q.require(q.digest((BASE/f).read_bytes())==h, 'Input changed '+f)
    raw=(q.CACHE/'manifest.json').read_bytes()
    q.require(q.digest(raw)==q.MANIFEST_HASH,'Manifest changed')
    manifest=json.loads(raw)
    keys=json.loads(q.cached(q.KEY_HASH))
    tables=[q.split_rows(q.rows(manifest[arm+'_'+model]),arm,model,keys)
            for model in q.MODELS for arm in q.METHODS]
    texts=[]
    for name in keys:
        items=[]
        for j,table in enumerate(tables):
            width=1 if j%3==0 else 20
            for row in table[name]:
                items.extend((row+['']*width)[:width])
        q.require(len(items)==2400,'Budget')
        texts.append(items)
    q.require(len(texts)==40 and sum(r.count('') for r in texts)==378,'Slot audit')
    return keys,texts


def assess(sequences,keys,i):
    labels,n=keys[i]
    # Every occurrence faces the same key before grouping or measuring novelty.
    grades=[[labels.get(t) for t in row] for row in sequences]
    start = set(grades[i])-{None}
    allhits={v for row in grades for v in row}-{None}
    pools=[set(row)-{''} for row in sequences]
    methods={}
    for method,ordered in rank(pools,i).items():
        covered=set(start)
        recovered=[]
        hits=0
        for j,name in enumerate(ordered,1):
            tag=labels.get(name)
            if tag is not None:
                hits+=1
                if tag not in covered:
                    recovered.append(j)
                    covered.add(tag)
        methods[method]={'offered': len(ordered),'positions': recovered,'hits': hits}
    q.require(len(methods['popular']['positions'])==len(allhits-start),'Incomplete union')
    return {'topic': i,'groups': n,'start': len(start),'extra': len(allhits-start),'methods': methods}


def calculate():
    keys,seq=records()
    indices=[q.index_groups(obj['answers']) for obj in keys.values()]
    return {'schema': 1,'plan': PLAN,'base': LOCK['published-qa.json'],
                'rows': [assess(seq,indices,i) for i in range(len(seq))]}


def summary(study):
    rows=study['rows']
    print('Original, extra',sum(r['start'] for r in rows),sum(r['extra'] for r in rows))
    for m in ['popular','direct','bridge']:
        entries=[r['methods'][m] for r in rows]
        for k in [20,80,10**6]:
            a=[sum(v<=k for v in e['positions']) for e in entries]
            print(m,k,sum(min(k,e['offered']) for e in entries),sum(a),sum(v>0 for v in a))
    for r in rows:
        if r['extra']:
            print(r['topic'],q.TOPICS[r['topic']],r['start'],r['extra'],
                  *[','.join(map(str,r['methods'][m]['positions'])) for m in ['direct','bridge']])


if __name__=='__main__':
    out=calculate()
    blob=json.dumps(out,sort_keys=True,separators=(',',':')).encode()+b'\n'
    if sys.argv[1:]==['--record']:
        with DEST.open('xb') as f:
            f.write(blob)
    q.require(DEST.read_bytes()==blob,'Replay changed')
    print(q.digest(blob))
    summary(out)
