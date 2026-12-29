// Score new schedules from the distribution of source list counts.
// Keep choices independent of the model's stated certainty and social cues.
;(()=>{
"use strict";
const need=(b,msg)=>{if(!b)throw Error(msg)};
const comb=[[1,0,0,0,0],[1,1,0,0,0],[1,2,1,0,0],[1,3,3,1,0],[1,4,6,4,1]];
function replay(profile,arms,ref=1){
  need(Array.isArray(arms)&&arms.length===4&&[...arms].every(n=>Number.isInteger(n)&&n>=0&&n<16),"Select four sources.");
  need([0,1,2,3].includes(ref),"Unknown panel.");
  const take=new Map();
  for(const j of arms)take.set(j,(take.get(j)||0)+1);
  const den=2304;
  let extra=0,total=0;
  for(const [mask,text,n] of profile.counts){
    let missed=den;
    for(const [j,k] of take)missed=missed*comb[4-Number(text[j])][k]/comb[4][k];
    const got=n*(den-missed);
    if(!(mask&ref))extra+=got;
    total+=got
  }
  return [extra,total,arms.reduce((s,j)=>s+profile.slots[j]*den/4,0)]
}
function lines(s){
  need(typeof s==="string"&&s.length<=12000,"Limit each box to 12,000 characters.");
  const items=s.split(/\r?\n/).map(v=>v.trim().toLowerCase()).filter(Boolean);
  need(items.length<=100&&items.every(x=>x.length<=120),"Use up to 100 lines per box and 120 characters per line.");
  return items
}
function propose(pools){
  const target=pools[0],all=new Set(pools.flatMap(s=>[...s]));
  const overlap=(a,b)=>{
    const size=[...a].filter(s=>b.has(s)).length;
    return size/(a.size+b.size-size||1)
  };
  const near=pools.map((s,i)=>i?overlap(target,s):0);
  const borrowed=new Map(),joined=new Map();
  for(let j=1;j<pools.length;j++){
    const best=Math.max(...pools.map((s,i)=>i===j?near[j]:near[i]*overlap(s,pools[j])));
    if(!best)continue;
    for(const s of pools[j])if(!target.has(s)){
      const record=borrowed.get(s)||{text:s,link:0,near:0};
      record.link=Math.max(record.link,best);
      record.near=Math.max(record.near,near[j]);
      borrowed.set(s,record)
    }
  }
  const parts=new Map();
  for(const x of target){
    for(let i=1;i<x.length;i++)if(x[i]===" "){
      const a=x.slice(0,i);
      if(!parts.has(a))parts.set(a,new Set());
      parts.get(a).add(x.slice(i))
    }
  }
  need(parts.size<=500,"Too many possible splits. Use shorter options.");
  for(const [a,xs] of parts)for(const [b,ys] of parts){
    if(a===b)continue;
    const shared=[...xs].filter(x=>ys.has(x));
    if(!shared.length)continue;
    for(const y of ys)if(!xs.has(y)){
      const text=a+y;
      if(all.has(text))continue;
      const r=joined.get(text)||{text,count:0,witness:[a+shared[0],b+shared[0],b+y]};
      r.count+=shared.length;
      joined.set(text,r)
    }
  }
  const order=(x,y)=>x.text<y.text?-1:x.text>y.text?1:0;
  return {borrowed:[...borrowed.values()].sort((a,b)=>b.link-a.link||order(a,b)),
          joined:[...joined.values()].sort((a,b)=>b.count-a.count||order(a,b))}
}
function ideas(target,others,key){
  const groups=[lines(target),...others.split(/\r?\n\s*\r?\n/).map(lines).filter(g=>g.length)];
  need(groups[0].length&&groups.length<=9,"Enter some attempts and at most eight related lists.");
  const pools=groups.map(x=>new Set(x.sort()));
  const result=propose(pools);
  // Optional exact reference check covers all proposed strings, including those off screen.
  const ref=new Set(lines(key));
  for(const bucket of Object.values(result))for(const r of bucket)
    r.match=ref.size?ref.has(r.text):null;
  return result
}
if(typeof module==="object"&&module.exports)module.exports={replay,ideas,propose};
else window.GapSearch={replay,ideas};
})();
