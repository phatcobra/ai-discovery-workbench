// Maximize the number of individually recoverable overruns at a fixed deadline.
// Every order capable of a repair is also legal with the extension removed.
;(()=>{
"use strict";
const S=typeof module==="object"&&module.exports?require("./station-orders.js"):window.StationOrders;
const ensure=(v,m)=>{if(!v)throw Error(m)};
const total=a=>a.reduce((s,n)=>s+n,0);
const codes="ABCDEFGH";
function make(jobs){
 const {pairs,steps}=S.describe(jobs),length=steps.map(x=>x.d);
 const edge=[];
 for(let i=1;i<steps.length;i++)if(steps[i-1].j===steps[i].j)edge.push([i-1,i]);
 return {length,pairs,edge}
}
function prepare(ctx,o,orders){
 const {pairs,edge,length}=ctx;
 const next=length.map(()=>[]),prev=length.map(()=>[]);
 function link(i,j){next[i].push(j);prev[j].push(i)}
 for(const [i,j] of edge)link(i,j);
 const earlier=pairs.map(([a,b],i)=>{
   const x=o.bits[i]==="1"?a.id-1:b.id-1;
   link(x,a.id+b.id-2-x);return x
 });
 const choices=orders.map(b=>{
   // A prefix is spoiled when the first inverted machine pair starts.
   const diff=new Set();
   for(let i=0;i<earlier.length;i++)if(o.bits[i]!==b.bits[i])diff.add(earlier[i]);
   return {last:b.latest,diff:[...diff]}
 });
 return {next,prev,choices}
}
function expiry(b,lo,hi){
 let t=Infinity;
 for(const i of b.diff)t=Math.min(t,hi[i]);
 for(let i=0;i<lo.length;i++)if(lo[i]>b.last[i])t=Math.min(t,b.last[i]);
 return t
}
function tolerance(length,x,choices,cap){
 const row=length.map(()=>0);
 for(const b of choices){
   const t=expiry(b,x,x);
   for(let i=0;i<x.length;i++)if(x[i]+length[i]<=t)
     row[i]=Math.max(row[i],Math.min(cap,b.last[i]-x[i]))
 }
 return row
}
function bound(length,lo,hi,choices,row,cap){
 const estimate=row.slice();
 let gap=0,target=-1,cut=-1;
 for(const b of choices){
   const t=expiry(b,lo,hi);
   for(let i=0;i<lo.length;i++){
     const amount=Math.min(cap,b.last[i]-lo[i]),at=lo[i]+length[i];
     if(amount<=estimate[i]||at>t)continue;
     estimate[i]=amount;
     if(amount-row[i]>gap){
       gap=amount-row[i];cut=at;
       target=b.diff.find(j=>lo[j]<at)
     }
   }
 }
 return {score:total(estimate),target,cut}
}
function push(y,i,t,links,length,sign){
 if(sign*y[i]>=sign*t)return;
 y[i]=t;
 for(const j of links[i])push(y,j,sign>0?t+length[i]:t-length[j],links,length,sign)
}
function solve(jobs,h,{cap=100000,orderLimit=150,orderNodes=12000,timeNodes=18000}={}){
 ensure(Number.isSafeInteger(cap)&&cap>=1&&cap<=100000,"Choose an extension limit of 1 to 100,000.");
 ensure([orderLimit,orderNodes,timeNodes].every(n=>Number.isSafeInteger(n)&&n>=1)&&orderLimit<=500&&timeNodes<=50000,"Invalid search limit.");
 const res=S.enumerate(jobs,h,{budget:orderNodes,cap:orderLimit});
 if(res.status.cut)return {state:"unknown",stage:"orders"};
 const {orders}=res;
 if(!orders.length)return {state:"impossible"};
 const ctx=make(jobs),{length}=ctx;
 let nodes=0,base=0,early=0,flex=0;
 const ceiling=length.map(()=>0),cases=[];
 for(const [index,o] of orders.entries()){
   const {choices,next,prev}=prepare(ctx,o,orders);
   const fixed=o.latest.map((t,i)=>Math.min(cap,t-o.starts[i]));
   fixed.forEach((v,i)=>ceiling[i]=Math.max(ceiling[i],v));
   const row={index,signature:o.signature,fixed,starts:o.starts,last:o.latest,staticScore:total(fixed),
     late:tolerance(length,o.latest,choices,cap),score:-1};
   const stack=[[o.starts,o.latest]];
   while(stack.length){
     if(++nodes>timeNodes)return {state:"unknown",stage:"timing"};
     const [lo,hi]=stack.pop();
     const tested=tolerance(length,lo,choices,cap),score=total(tested);
     if(row.score<0){row.early=tested;row.earlyScore=score}
     if(score>row.score){
       row.score=score;row.best=tested;row.timing=lo
     }
     const upper=bound(length,lo,hi,choices,tested,cap);
     if(upper.score<=row.score)continue;
     const {target,cut}=upper;
     ensure(lo[target]<cut&&cut<=hi[target],"Invalid timing partition.");
     const y=lo.slice(),g=hi.slice();
     push(y,target,cut,next,length,1);push(g,target,cut-1,prev,length,-1);
     stack.push([lo,g],[y,hi])
   }
   ensure(S.verify(jobs,h,row.timing),"Invalid witness.");
   cases.push(row);
   if(row.staticScore>cases[base].staticScore)base=index;
   if(row.earlyScore>cases[early].earlyScore)early=index;
   if(row.score>cases[flex].score)flex=index
 }
 return {state:"ok",h,cap,nodes,ceiling,cases,base,early,flex,
    scores:[cases[base].staticScore,cases[early].earlyScore,cases[flex].score,total(ceiling)]}
}
// A maximum-extension repair is conservative for every shorter single delay.
function repair(jobs,h,result,index,mode,i,k){
 ensure(result.state==="ok"&&result.h===h&&Number.isInteger(index)&&result.cases[index],"Choose a completed schedule.");
 const c=result.cases[index],{length}=make(jobs);
 ensure(["fixed","early","best","late"].includes(mode)&&Number.isInteger(i)&&i>=0&&i<length.length&&Number.isInteger(k)&&k>0&&k<=result.cap,"Check the operation and extra time.");
 const x=mode==="best"?c.timing:mode==="late"?c.last:c.starts;
 const at=x[i]+length[i];
 if(k>c[mode][i])return null;
 const extended=jobs.map(r=>r.map(pair=>pair.slice()));
 let n=0;
 for(const a of extended)for(const pair of a)if(n++===i)pair[1]+=k;
 // Recheck actual occupied intervals, including a ban on backdating unstarted tasks.
 for(const b of [c,...result.cases]){
   if(mode==="fixed"&&b!==c)continue;
   const starts=x.map((v,p)=>v<at?v:b.last[p]);
   if(!starts.every((v,p)=>x[p]<at?v===x[p]:v>=at))continue;
   const finish=S.verify(extended,h,starts);
   if(finish)return {at,starts,finish}
 }
 throw Error("Missing repair. Do not use this result.")
}
const api={solve,repair};
if(typeof module==="object"&&module.exports)module.exports=api;
else window.RecoverySearch=api;
})();
