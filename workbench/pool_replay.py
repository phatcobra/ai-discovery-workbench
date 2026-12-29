"""Choose whole lists on other subjects. No network or generation."""
import json
import sys
from collections import Counter
from itertools import combinations_with_replacement
from math import comb, prod
from pathlib import Path

import public_qa as q
from allocation_replay import FAMILIES
from selection_replay import BASE_HASH

BASE = Path(__file__).parent
DEST = BASE / 'pool-study.json'
DEN = 2304
LOCK = {'POOL-PLAN.md':'c6e9bc6ee98ce7940f28c49836a17019674be4a77878f20d1d21388938281f94',
        'public_qa.py':'9d06c81a0a15cec038c0625bce813c16db14fd203339d09c9097724b5fc31cb7',
        'allocation_replay.py':'bbe868994c9dd8ea755f1f8d0949062b6fa97077e7afcd774df1d23057d378d4',
        'published-qa.json':BASE_HASH}
METHODS = ('ordinary','vs','single','ordinaryPool','vsPool','pool','breadth','standalone','soloTotal')
REFS = ('rows','vsRows','bothRows')


def read_counts():
    for f, h in LOCK.items():
        q.require(q.digest((BASE / f).read_bytes()) == h, f+' changed')
    data = (q.CACHE/'manifest.json').read_bytes()
    q.require(q.digest(data) == q.MANIFEST_HASH, 'Bad archive manifest')
    manifest = json.loads(data)
    keys = json.loads(q.cached(q.KEY_HASH))
    original = json.loads(q.OUT.read_bytes())
    raw = [q.split_rows(q.rows(manifest[arm+'_'+model]),arm,model,keys)
           for model in q.MODELS for arm in q.METHODS[1:]]
    q.require(len(raw)==16 and len(keys)==40, 'Incomplete archive')
    for i, (topic, entry) in enumerate(keys.items()):
        lookup, n = q.index_groups(entry['answers'])
        marks = [0]*n
        hits = [[0]*16 for _ in range(n)]
        slots = []
        complete = True
        for j, source in enumerate(raw):
            labels, stats = q.score(source[topic],20,lookup)
            audit = original['pairs'][(j//2)*40+i]['arms'][1+j%2]
            q.require(all(stats[k]==audit[k] for k in stats), 'Source totals changed')
            complete &= stats['irregular']==stats['missing']==0
            for label in labels[:20]:
                if label is not None:
                    marks[label] |= 1 << (j%2)
            slots.append(sum(label is not None for label in labels[20:]))
            for t in (20,40,60,80):
                for label in set(labels[t:t+20])-{None}:
                    hits[label][j] += 1
        # Joint frequencies only. Discard canonical group numbers and list order.
        hist = Counter((m,''.join(map(str,row))) for m,row in zip(marks,hits,strict=True))
        yield {'topic': i, 'groups': n, 'complete': complete, 'slots': slots,
                   'counts': [[m,row,num] for (m,row),num in sorted(hist.items())]}


def schedule(ids):
    c = Counter(ids)
    scale, rem = divmod(DEN,prod(comb(4,f) for f in c.values()))
    q.require(not rem, 'Denominator')
    pairs = [(j,tuple(comb(4-x,f) for x in range(5))) for j,f in c.items()]
    m = len({a//2 for a in ids})
    ordinary = all(x%2==0 for x in ids)
    vs = all(x%2 for x in ids)
    ok = (len(c)==1 and ordinary,len(c)==1 and vs,m==1,ordinary,vs,True,m==4,True,m==1)
    return ids,pairs,scale,ok


def score(profile, plan):
    ids,pairs,scale,_ = plan
    matched = sum(profile['slots'][j] for j in ids)*(DEN//4)
    unique = [0,0,0,0]
    for mask,values,n in profile['counts']:
        miss = scale
        for j,factors in pairs:
            miss *= factors[ord(values[j])-48]
        unique[mask] += n*(DEN-miss)
    total = sum(unique)
    q.require(0 <= total <= matched <= 80*DEN, 'Invalid match counts')
    return unique[0]+unique[2],unique[0]+unique[1],unique[0],total,matched


def choose(items,plans,ref):
    totals = list(zip(*items,strict=True))
    sums = [tuple(map(sum,zip(*rows,strict=True))) for rows in totals]
    def best(k):
        axis = 3 if METHODS[k] in ('standalone','soloTotal') else ref
        return max((i for i,p in enumerate(plans) if p[3][k]),
                   key=lambda i:(sums[i][axis],sums[i][4],-i))
    return {label:best(k) for k,label in enumerate(METHODS)}


def calculate():
    profiles = list(read_counts())
    q.require(sum(p['groups'] for p in profiles)==1642 and
              sorted(i for group in FAMILIES.values() for i in group)==list(range(40)), 'Families')
    plans = [schedule(ids) for ids in combinations_with_replacement(range(16),4)]
    q.require(len(plans)==3876,'Schedules')
    scores = [[score(p,plan) for plan in plans] for p in profiles]
    out = {'schema': 1, 'denominator': DEN, 'base': BASE_HASH, 'plan': LOCK['POOL-PLAN.md'],
               'profiles': profiles, 'arms': list(q.MODELS), 'topics': list(q.TOPICS)}
    for axis,key in enumerate(REFS):
        rows = [None]*40
        for family, held in FAMILIES.items():
            methods = choose([v for i,v in enumerate(scores) if i not in held],plans,axis)
            for i in held:
                prof = profiles[i]
                panel = sum(n for m,f,n in prof['counts'] if m & (axis+1))
                reachable = sum(n for m,f,n in prof['counts'] if not m & (axis+1) and f!='0'*16)
                choices = {}
                for label,j in methods.items():
                    s = scores[i][j]
                    choices[label] = {'arms': list(plans[j][0]),'scores': [s[axis],*s[3:]]}
                rows[i] = {'topic': i, 'family': family, 'groups': prof['groups'], 'panel': panel,
                               'reachable': reachable, 'methods': choices}
        out[key] = rows
    return out


def summary(data):
    for key in REFS:
        rows = data[key]
        print(key,'panel',sum(r['panel'] for r in rows),'reachable',sum(r['reachable'] for r in rows))
        for label in METHODS:
            print(label,*(round(sum(v)/DEN,3) for v in zip(*(r['methods'][label]['scores'] for r in rows))))
        for part in [range(40),*[f for f in FAMILIES.values()],[p['topic'] for p in data['profiles'] if p['complete']]]:
            gaps = [(rows[i]['methods']['pool']['scores'][0]-rows[i]['methods']['single']['scores'][0])/DEN for i in part]
            print(len(gaps),'gap',sum(gaps),'W/T/L',sum(x>0 for x in gaps),gaps.count(0),sum(x<0 for x in gaps))


if __name__=='__main__':
    result = calculate()
    payload = json.dumps(result,sort_keys=True,separators=(',',':')).encode()+b'\n'
    if sys.argv[1:] == ['--record']:
        with DEST.open('xb') as f:
            f.write(payload)
    q.require(payload==DEST.read_bytes(),'Replay changed')
    print(q.digest(payload))
    summary(result)
