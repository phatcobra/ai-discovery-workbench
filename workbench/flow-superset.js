// Closed-form success sets for the fixed, all-outcomes stock interpreter.
;(()=>{
"use strict";
const node=typeof module==="object"&&module.exports;
const K=node?require("./flow-kernel"):window.FlowKernel;
const S=node?require("./flow-select"):window.FlowSelect;
function check(x){if(!x)throw Error("Inconsistent flow coverage proof.")}
function volume(lo,hi,shift,cost){
 let n=BigInt(61-cost);
 for(let j=0;j<lo.length;j++){
   if(lo[j]>hi[j])return 0n;
   // Each legal start x allows all targets from 0 through x + shift.
   n*=BigInt((hi[j]-lo[j]+1)*(lo[j]+hi[j]+2*shift[j]+2)/2)
 }
 return n
}
function describe(d,word){
 const box=K.preimage({...d,base:{...d.base,min:d.cap.map(()=>0)}},word);
 if(!box||box.cost>60)return null;
 const {lo,hi,cost}=box;
 const shift=d.cap.map((_,j)=>word.reduce((s,i)=>{
   const m=d.moves[i];return s+Math.min(...m.give.map(v=>v[j]))-m.take[j]
 },0));
 return {lo,hi,shift,cost,count:String(volume(lo,hi,shift,cost))}
}
function contains(a,b){
 if(!b)return true;
 return !!a&&a.cost<=b.cost&&a.lo.every((v,j)=>v<=b.lo[j]&&a.hi[j]>=b.hi[j]&&a.shift[j]>=b.shift[j])
}
function together(a,b){
 if(!a||!b)return 0n;
 const pair=(k,f)=>a[k].map((v,j)=>f(v,b[k][j]));
 return volume(pair("lo",Math.max),pair("hi",Math.min),pair("shift",Math.min),Math.max(a.cost,b.cost))
}
// Produce a separating situation. Check both claims by independent forward replay.
function witness(d,word,rival,a,b){
 if(contains(b,a))return null;
 const start=d.base.start.map((x,j)=>Math.min(a.hi[j],Math.max(a.lo[j],x)));
 let limit=Math.max(a.cost,d.base.limit),axis=-1;
 if(b&&a.cost<b.cost)limit=Math.min(limit,b.cost-1);
 else if(b){
   axis=start.findIndex((x,i)=>a.lo[i]<b.lo[i]||a.hi[i]>b.hi[i]);
   if(axis>=0){
     const i=axis;
     start[i]=a.lo[i]<b.lo[i]?Math.min(start[i],b.lo[i]-1):Math.max(start[i],b.hi[i]+1);
     axis=-1
   }else{
     axis=a.shift.findIndex((v,j)=>v>b.shift[j]);check(axis>=0)
   }
 }
 const min=start.map((x,j)=>Math.max(j===axis?x+b.shift[j]+1:0,Math.min(d.base.min[j],x+a.shift[j])));
 const situation={start,min,limit};
 const first=K.verify(d,K.compile(d,word),situation),second=K.verify(d,K.compile(d,rival),situation);
 check(first.pass&&!second.pass);
 return {situation,reason:second.reason}
}
function compare(d,first,second){
 const a=describe(d,first),b=describe(d,second),both=together(a,b);
 const x=BigInt(a?.count||0)-both,y=BigInt(b?.count||0)-both;
 const total=d.cap.reduce((n,c)=>n*BigInt((c+1)**2),61n);
 check((x===0n)===contains(b,a)&&(y===0n)===contains(a,b));
 return {onlyFirst:String(x),onlySecond:String(y),both:String(both),neither:String(total-x-y-both),total:String(total),
   firstExample:witness(d,first,second,a,b),secondExample:witness(d,second,first,b,a)}
}
// Apply the original gates at each admission. Change an ID tie only for a
// proven strict superset. A larger count alone cannot displace a specialist.
function select(d,rows,archive,threshold){
 const refs=archive.slice(),marks=[],seen=new Set(archive.map(r=>r.id)),cache=new Map();
 const domain=r=>{
   if(!cache.has(r.id))cache.set(r.id,describe(d,r.word));
   return cache.get(r.id)
 };
 let pending=rows.map((r,i)=>{check(!seen.has(r.id));seen.add(r.id);return i});
 let rank=0;
 while(pending.length){
   const alive=[];
   for(const i of pending){
     const [mark]=S.select([rows[i]],refs,threshold);
     marks[i]=mark;
     if(mark.rank)alive.push(i)
   }
   if(!alive.length)break;
   alive.sort((i,j)=>marks[j].score-marks[i].score||rows[j].validity-rows[i].validity||
     (rows[i].id<rows[j].id?-1:1));
   const initial=alive[0];
   const ties=alive.filter(i=>marks[i].score===marks[initial].score&&rows[i].validity===rows[initial].validity);
   let best=initial;
   for(const i of ties.slice(1)){
     const a=domain(rows[i]),b=domain(rows[best]);check(a&&b);
     if(contains(a,b)&&!contains(b,a))best=i
   }
   const pick=rows[best],mark=marks[best];
   mark.rank=++rank;
   const others=ties.filter(i=>i!==best);
   if(others.length){
     const distinct=new Set(others.map(i=>JSON.stringify(rows[i].word)));
     distinct.delete(JSON.stringify(pick.word));
     if(distinct.size){
       const trade=others.find(i=>!contains(domain(pick),domain(rows[i])));
       const changed=best!==initial;
       const other=changed?initial:trade??others.find(i=>!contains(domain(rows[i]),domain(pick)))??
         others.find(i=>JSON.stringify(rows[i].word)!==JSON.stringify(pick.word));
       mark.tie={alternatives:distinct.size,replaced:changed,comparison:rows[other].id,
         counter:trade===undefined?null:rows[trade].id,proof:compare(d,pick.word,rows[other].word),
         alternative:changed&&trade!==undefined?compare(d,pick.word,rows[trade].word):null}
     }
   }
   refs.push(pick);pending=alive.filter(i=>i!==best)
 }
 return marks
}
const api=Object.freeze({describe,contains,compare,select});
if(node)module.exports=api;else window.FlowSuperset=api
})();
