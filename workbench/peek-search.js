// Plan without a service string. Each newly learned duration splits the
// remaining labeled possibilities equally. Every final schedule is audited.
;(()=>{
"use strict";
const node=typeof module==="object"&&module.exports;
const queue=node?require("./queue-search"):window.QueueSearch;
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
const seq=n=>Array.from({length:n},(_,i)=>i);
function contract({n,short,long,target}){
 check([n,short,long,target].every(Number.isInteger)&&n>=1&&n<=10&&short>0&&long>short&&long<=3600&&target>0&&target<=3600,
  "Use 1–10 people, two increasing service times and a strict wait limit. Whole seconds only, from 1 to 3,600.");
 return Object.freeze({n,short,long,target})
}
const time=(c,m,i)=>m&(1<<i)?c.long:c.short;
const trace=(c,m)=>seq(c.n).map(i=>[0,time(c,m,i),1+i%2]);
function planner(input){
 const c=contract(input),memo=new Map();
 const {n,short,long,target}=c;
 function solve(u,s,l,x,y,k){
  if(!u&&!s&&!l)return {wins:1,cost:0,act:"done"};
  if(x>=target)return {wins:0,cost:0,act:"drain"};
  k=Math.min(k,u);
  const key=[u,s,l,x,y,k].join(",");
  if(memo.has(key))return memo.get(key);
  let best;
  const take=(act,wins,cost)=>{
   if(!best||wins>best.wins||wins===best.wins&&cost<best.cost)best={act,wins,cost}
  };
  const send=(du,ds,dl,t)=>solve(u-du,s-ds,l-dl,Math.min(x+t,y),Math.max(x+t,y),k);
  if(s){const a=send(0,1,0,short);take("short",a.wins,a.cost)}
  if(u){
   const a=send(1,0,0,short),b=send(1,0,0,long);
   take("next",a.wins+b.wins,a.cost+b.cost)
  }
  if(l){const a=send(0,0,1,long);take("long",a.wins,a.cost)}
  if(u&&k){
   const a=solve(u-1,s+1,l,x,y,k-1),b=solve(u-1,s,l+1,x,y,k-1);
   take("inspect",a.wins+b.wins,a.cost+b.cost+2**u)
  }
  memo.set(key,best);
  return best
 }
 const valid=k=>check(Number.isInteger(k)&&k>=0&&k<=n,"Choose a check limit from zero to the number of people.");
 function start(cap){
  valid(cap);
  const unseen=seq(n),fast=[],slow=[],free=[0,0],rows=[],log=[];
  let used=0;
  function next(){
   const owner=Number(free[0]>free[1]),now=free[owner];
   const {act}=solve(unseen.length,fast.length,slow.length,now,free[1-owner],cap-used);
   if(act==="done")return null;
   const pool=act==="short"?fast:act==="long"?slow:act==="drain"?(fast.length?fast:unseen.length?unseen:slow):unseen;
   return {id:pool[0]+1,action:act==="inspect"?"inspect":"start",time:now,counter:act==="inspect"?null:owner+1,
    known:pool===unseen?null:pool===fast?short:long}
  }
  function step(answer){
   const q=next();check(q,"The run has finished.");
   const t=q.known??answer;
   check((t===short||t===long)&&(answer===undefined||answer===t),"Use the recorded service time.");
   const i=q.id-1;
   const source=q.known===null?unseen:q.known===short?fast:slow;
   check(source.shift()===i,"Order changed.");
   if(q.action==="inspect"){
    used++;(t===short?fast:slow).push(i)
   }else{
    free[q.counter-1]=q.time+t;
    rows.push({id:i+1,arrival:0,lane:1+i%2,duration:t,counter:q.counter,start:q.time,end:q.time+t,wait:q.time})
   }
   log.push({...q,duration:t})
  }
  function result(){
   check(!next()&&rows.length===n,"Complete the run first.");
   const world=rows.reduce((m,r)=>m+(r.duration===long?2**(r.id-1):0),0);
   const scores=queue.audit({trace:trace(c,world),target},rows);
   return {world,used,log,rows,...scores}
  }
  return {next,step,result}
 }
 function replay(m,k){
  check(Number.isInteger(m)&&m>=0&&m<2**n,"Unknown assignment.");
  const game=start(k);
  for(let q;(q=game.next());)game.step(q.known??time(c,m,q.id-1));
  const r=game.result();
  check(r.world===m&&r.used<=k,"Input or check budget mismatch.");
  return r
 }
 return {c,start,replay,root:k=>{
   valid(k);
   return {...solve(n,0,0,0,0,k)}
 }}
}
// Independent capacity bound. The longest service in each group can
// start last, so only the sum of the other durations must fit.
function possible(c,m){
 let count=0;
 for(let i=0;i<c.n;i++)count+=(time(c,m,i)===c.long);
 const short=c.n-count;
 const fits=(s,l)=>s*c.short+l*c.long-(l?c.long:s?c.short:0)<c.target;
 for(let s=0;s<=short;s++)for(let l=0;l<=count;l++)
  if(fits(s,l)&&fits(short-s,count-l))return true;
 return false
}
function analyze(input){
 const p=planner(input),c=p.c,worlds=seq(2**c.n);
 const can=worlds.map(m=>possible(c,m)),visible=can.filter(Boolean).length;
 const caps=seq(c.n+1).map(k=>{
  const root=p.root(k),win=[],queries=[];
  for(const m of worlds){
   const run=p.replay(m,k);
   check(!run.pass||can[m],"Capacity disagreement.");
   win.push(+run.pass);queries.push(run.used)
  }
  const sum=a=>a.reduce((x,y)=>x+y,0);
  check(sum(win)===root.wins&&sum(queries)===root.cost,"Blind replay disagreement.");
  return {k,win,queries,wins:root.wins,checks:root.cost,worst:Math.max(...queries)}
 });
 check(caps.at(-1).wins===visible,"All-visible result disagrees with partition bound.");
 return {c,worlds:worlds.length,visible,minimum:caps.findIndex(a=>a.wins===visible),can,caps}
}
function schedule(input,m,order){
 const c=contract(input);
 check(Number.isInteger(m)&&m>=0&&m<2**c.n&&Array.isArray(order)&&order.length===c.n&&new Set(order).size===c.n&&order.every(i=>Number.isInteger(i)&&i>=1&&i<=c.n),"Give each person once in the order.");
 const free=[0,0],spec={trace:trace(c,m),target:c.target};
 const rows=order.map(id=>{
  const j=Number(free[0]>free[1]),start=free[j],duration=spec.trace[id-1][1];
  free[j]+=duration;
  return {id,arrival:0,lane:spec.trace[id-1][2],duration,counter:j+1,start,end:free[j],wait:start}
 });
 return {rows,...queue.audit(spec,rows)}
}
const api={contract,planner,analyze,schedule};
if(node)module.exports=api;else window.PeekSearch=api;
})();
