// Derive sufficient conditions for a verified rescue. Fixed final targets only.
;(()=>{
"use strict";
const node=typeof module==="object"&&module.exports;
const K=node?require("./flow-kernel"):window.FlowKernel;
const C=node?require("./route-count"):window.RouteCount;
const D=node?require("./flow-difference"):window.FlowDifference;
const check=v=>{if(!v)throw Error("Condition did not agree with the verifier.")};
function region(d,word,r){
 const b=K.preimage(d,word);
 if(!b)return null;
 const middle=[...d.base.start,d.base.limit];
 const lo=[...b.lo,b.cost].map((n,i)=>Math.max(n,middle[i]-r));
 const hi=[...b.hi,60].map((n,i)=>Math.min(n,middle[i]+r));
 return lo.some((v,i)=>v>hi[i])?null:{lo,hi}
}
const touches=(a,b)=>!!b&&b.lo.every((v,j)=>v<=a.hi[j]&&b.hi[j]>=a.lo[j]);
const inside=(b,x)=>!!b&&x.every((v,j)=>b.lo[j]<=v&&v<=b.hi[j]);
const volume=b=>b.lo.reduce((v,x,i)=>v*BigInt(1+b.hi[i]-x),1n);
function checkCase(d,records,s){
 const verified=records.map(x=>K.verify(d,K.compile(d,x.word),s));
 const good=verified.flatMap((v,i)=>v.pass?[i]:[]);
 const selected=good[0]??null;
 return {s,good,selected,proof:selected===null?null:verified[selected]}
}
function explain(d,t,preserveUnique=true){
 if(!t.rare)return null;
 const pick=t.rare.selected,word=t.records[pick].word,s=t.rare.s;
 const point=[...s.start,s.limit],possible=region(d,word,t.radius);
 check(inside(possible,point));
 const box={lo:point.slice(),hi:point.slice()};
 // Preserve the stronger uniqueness statement only when it holds at the seed.
 const sole=preserveUnique&&t.rare.good.length===1;
 const avoid=t.records.flatMap(({word:w},i)=>{
   if(i===pick||(!sole&&w.length>2))return [];
   const target=region(d,w,t.radius);
   return touches(possible,target)?[{i,target}]:[]
 });
 const evidence=[];
 for(let j=0;j<point.length;j++)for(const dir of [-1,1]){
   const side=dir===1?"hi":"lo";
   while(box[side][j]!==possible[side][j]){
     box[side][j]+=dir;
     const hit=avoid.find(x=>touches(box,x.target));
     if(!hit)continue;
     const v=box.lo.map((x,k)=>Math.max(x,hit.target.lo[k]));
     const s={start:v.slice(0,-1),min:d.base.min.slice(),limit:v.at(-1)};
     check(K.verify(d,K.compile(d,t.records[hit.i].word),s).pass);
     evidence.push({axis:j,dir,other:hit.i,s});
     box[side][j]-=dir;break
   }
 }
 check(!avoid.some(x=>touches(box,x.target)));
 check(inside(possible,box.lo)&&inside(possible,box.hi)&&inside(box,point));
 return {box,size:String(volume(box)),sole,evidence}
}
function analyze(d,r){
 const report=D.search(d,r);
 const condition=explain(d,report);
 if(condition){
   const count=C.count(d,report.rare.s);
   if(count.status==="complete")check(BigInt(count.wins)>0n);
   condition.firstSuccess=count;
   const fallback=explain(d,report,false);
   check(BigInt(fallback.size)<=BigInt(report.additional));
   condition.fallback=fallback
 }
 return {report,condition}
}
// Short procedures have priority. The optional longer plan can only be used
// for a setting in its certified region, and must pass a fresh forward check.
function decide(d,result,s){
 const {report:t,condition}=result;
 for(let i=0;i<t.short;i++){
   const w=t.records[i].word;
   if(K.verify(d,K.compile(d,w),s).pass)return {choice:"short",word:w}
 }
 if(!condition||s.min.some((x,i)=>x!==d.base.min[i])||
    !inside(condition.fallback.box,[...s.start,s.limit]))return {choice:"unresolved"};
 const word=t.records[t.rare.selected].word;
 check(K.verify(d,K.compile(d,word),s).pass);
 return {choice:"fallback",word}
}
// Compare any two allowed procedures independently, including uncompetitive ones.
function pair(d,a,b,r,goals=false){
 const counts=D.compare(d,a,b,r,goals);
 function inspect(word){
   const code=K.compile(d,word);
   return {word,base:K.verify(d,code,d.base),
     atA:counts.witnessA?K.verify(d,code,counts.witnessA.s):null,
     atB:counts.witnessB?K.verify(d,code,counts.witnessB.s):null}
 }
 return {counts,a:inspect(a),b:inspect(b),r,goals}
}
// Keep the quantities and resources identical. Vary only the order of operations.
function orders(d,w,s){
 K.compile(d,w);
 check(w.length<=4);
 const attempts=[];
 function visit(prefix,left){
   if(left.length){
     for(const i of new Set(left)){
       const tail=left.slice();tail.splice(tail.indexOf(i),1);
       visit(prefix.concat(i),tail)
     }
     return
   }
   const proof=K.verify(d,K.compile(d,prefix),s);
   let at=null;
   if(!proof.pass){
     at=prefix.length;
     for(let k=1;k<prefix.length;k++){
       const v=K.verify(d,K.compile(d,prefix.slice(0,k)),s);
       if(!v.pass&&v.reason!=="target"){at=k;break}
     }
   }
   attempts.push({word:prefix,pass:proof.pass,at,reason:at?K.verify(d,K.compile(d,prefix.slice(0,at)),s).reason:proof.reason})
 }
 visit([],w.slice());
 return attempts
}
const api=Object.freeze({analyze,checkCase,pair,orders,decide});
if(node)module.exports=api;else window.FlowCondition=api
})();
