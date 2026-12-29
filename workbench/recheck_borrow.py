"""Retrospective sensitivity checks and a separate exploratory completion search."""
import json
import sys
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

import borrow_replay as br
import public_qa as q

DEST=Path(__file__).with_name('borrow-check.json')


def loose(s):
    text=unicodedata.normalize('NFKD',s.casefold())
    return ' '.join(''.join(c if c.isalnum() else ' ' for c in text
                            if not unicodedata.combining(c)).split())


def complete(terms):
    # A x, A y, B x permit B y. Count witnesses, never read the key.
    pairs=defaultdict(set)
    for text in set(terms):
        for j,c in enumerate(text):
            if j and c==' ':
                pairs[text[:j]].add(text[j:])
    result=Counter()
    for xs in pairs.values():
        for b,ys in pairs.items():
            common=len(xs & ys)
            if common:
                for y in xs-ys:
                    result[b+y]+=common
    return result


def indices(keys,normalize):
    answer=[]
    for item in keys.values():
        names,count=q.index_groups(item['answers'])
        m={}
        for raw,value in names.items():
            word=normalize(raw)
            if word:
                q.require(m.setdefault(word,value)==value,'Ambiguous group after normalization')
        answer.append((m,count))
    return answer


def calculate():
    keys,seq=br.records()
    manifest=json.loads((q.CACHE/'manifest.json').read_bytes())
    allanswers=[[] for _ in keys]
    for model in q.MODELS:
        for method in q.METHODS:
            table=q.split_rows(q.rows(manifest[method+'_'+model]),method,model,keys)
            for i,k in enumerate(keys):
                allanswers[i].extend(x for batch in table[k] for x in batch)
    q.require(sum(map(len,allanswers))==96000-378+144,'Raw totals differ')
    aligned=indices(keys,q.normalize)
    soft=indices(keys,loose)
    primary=json.loads(br.DEST.read_bytes())
    fields={'schema': 1,'original': q.digest(br.DEST.read_bytes())}
    for name,source,ix in [('full',allanswers,aligned),('loose',[[loose(v) for v in s] for s in allanswers],soft)]:
        fields[name]=[br.assess(source,ix,i) for i in range(40)]
    fulltext={x for lst in allanswers for x in lst if x}
    archive={x for lst in seq for x in lst if x}
    grids=[]
    for i,((lookup,_),terms) in enumerate(zip(aligned,seq,strict=True)):
        known={lookup.get(x) for x in archive}
        scores=complete(terms)
        evaluated={candidate:lookup.get(candidate) for candidate in scores}
        ordered=sorted(scores.keys()-archive,key=lambda x:(-scores[x],x))
        seen=set(known)
        ranks=[]
        for j,x in enumerate(ordered,1):
            if evaluated[x] not in seen:
                ranks.append(j)
                seen.add(evaluated[x])
                q.require(not any(x in text for text in fulltext),'Phrase in raw reply')
        grids.append({'topic': i,'tried': len(ordered),'ranks': ranks})
    q.require(sum(x['tried'] for x in grids)==521,'Grid size')
    q.require([r['topic'] for r in grids if r['ranks']]==[36],'Extra topic')
    words=complete(seq[36])
    mapper=aligned[36][0]
    represented={mapper.get(x) for x in archive}
    recovered={s for s in words if mapper.get(s) not in represented}
    q.require(recovered=={a+' '+b for a in ['upper','lower','middle'] for b in ['pennsylvanian','ordovician']},'Check chart again')
    fields['grid']=grids
    counts=[]
    pools=[set(v)-{''} for v in seq]
    for i,(lookup,_) in enumerate(aligned):
        expanded={soft[i][0].get(loose(x)) for x in allanswers[i]}
        old={lookup.get(x) for x in seq[i]}
        details={}
        for arm,items in br.rank(pools,i).items():
            known=set(old)
            places=[]
            for j,x in enumerate(items,1):
                v=lookup.get(x)
                if v is None or v in known:
                    continue
                known.add(v)
                if v not in expanded:
                    places.append(j)
            q.require(set(places)<=set(primary['rows'][i]['methods'][arm]['positions']),'Rank drift')
            details[arm]=places
        counts.append(details)
    fields['strict']=counts
    return fields


if __name__=='__main__':
    d=calculate()
    payload=json.dumps(d,sort_keys=True,separators=(',',':')).encode()+b'\n'
    if sys.argv[1:]==['--record']:
        with DEST.open('xb') as f:
            f.write(payload)
    q.require(payload==DEST.read_bytes(),'Sensitivity check changed')
    print(q.digest(payload))
    for k in ['full','loose']:
        print(k)
        br.summary({'rows':d[k]})
    for n in [20,80,100000]:
        print('Same positions after audit',n,{m:sum(x<=n for r in d['strict'] for x in r[m]) for m in d['strict'][0]})
    print(d['grid'][36])
