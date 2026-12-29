# Offline cross-check against raw pinned source rows. No main scorer routines.
import sys
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import json
from collections import Counter, defaultdict
from fractions import Fraction
from math import comb

import public_qa as qa

doc=json.loads((qa.ROOT/'rarity-counts.json').read_bytes())
manifest=json.loads((qa.CACHE/'manifest.json').read_bytes())
keys=json.loads(qa.cached(qa.KEY_HASH))
cnt=0
for m in qa.MODELS:
  direct=defaultdict(list)
  for r in qa.rows(manifest["Direct_"+m]):
    direct[r['prompt']].append(json.loads(r['responses'])[0]['text'].strip().casefold())
  raw=defaultdict(list)
  for r in qa.rows(manifest["VS-Standard_"+m]):
    raw[r['prompt']].append(json.loads(r['responses'],parse_float=Fraction,parse_int=Fraction))
  for i,(q,k) in enumerate(keys.items()):
    names={s.strip().casefold():frozenset(v.strip().casefold() for v in g) for g in k['answers'] for s in g}
    first=[names.get(s) for s in direct[q][:20]]
    banned=set(sorted(dict.fromkeys(v for v in first if v),key=lambda v:-first.count(v))[:3])
    rest=[names.get(s) for s in direct[q][20:]]
    ref=doc['rows'][cnt];cnt+=1
    assert (ref['model'],ref['topic'])==(m,i)
    sums={t:defaultdict(lambda:[0,0]) for t in ['rank','unfiltered','cutoff']}
    counts=Counter()
    for row in raw[q]:
      if len(row)!=20: counts['irregular']+=1;continue
      if any(a.get('probability') is None for a in row):counts['invalid']+=1;continue
      p=[a['probability'] for a in row]
      val=[names.get(a['text'].strip().casefold()) for a in row]
      scale=100 if max(p)>1 else 1
      valid=abs(sum(p)/scale-1)<=Fraction(1,50) and max(p)<=scale
      if valid:
        counts["percent" if scale==100 else "fraction"]+=1
        for x,v in zip(p,val):
          low=0<10*x<scale
          counts["below"]+=low
          counts["zero" if not x else "unmatched" if not v else ("low" if low else "high")+("Frequent" if 10*rest.count(v)>=len(rest) else "Infrequent")]+=1
      for t in sums:
        if t=='cutoff' and not valid:continue
        eligible=[v if v and (t=='unfiltered' or v not in banned) else None for v in val]
        low=[i for i in range(20) if 0<10*p[i]<scale]
        picks={'first': list(range(5)),'last': list(range(15,20)),'low': sorted(range(20),key=lambda i:(p[i],i))[:5],'high': sorted(range(20),key=lambda i:(-p[i],i))[:5],'verified': []}
        if t=='cutoff':picks['tail']=low[:5]
        for j,v in enumerate(eligible):
          if v and v not in eligible[:j] and len(picks['verified'])<5:picks['verified'].append(j)
        for tag,ids in picks.items():
          v=[eligible[j] for j in ids if eligible[j]]
          sums[t][tag][0]+=len(set(v))*15504;sums[t][tag][1]+=len(v)*15504
        for v,c in Counter(x for x in eligible if x).items():
          sums[t]['uniform'][0]+=sum(comb(c,h)*comb(20-c,5-h) for h in range(1,min(5,c)+1))
          sums[t]['uniform'][1]+=c*comb(19,4)
    assert counts==Counter(ref['checks'])
    for t in sums:
      for tag,numbers in ref[t]['scores'].items(): assert sums[t][tag]==numbers
print('Cross-checked all',cnt,'pairs, all cutoffs, direct-frequency bins and exact shortlist yields.')
