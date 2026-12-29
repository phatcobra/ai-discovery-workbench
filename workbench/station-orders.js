;(()=>{
"use strict";
const common=typeof module==="object"&&module.exports;
const engine=common?require("./gap-constraints.js"):window.GapConstraints;
const letters="ABCDEFGH",check=(v,s)=>{if(!v)throw Error(s)};
function describe(jobs){
 check(Array.isArray(jobs)&&jobs.length>=2&&jobs.length<=8,"Use two to eight jobs.");
 const steps=[],stations=[],base=[];
 for(const [j,ops] of jobs.entries()){
    check(Array.isArray(ops)&&ops.length>=1&&ops.length<=8,"Use one to eight steps per job.");
    let prev=null;
    for(const pair of ops){
      check(Array.isArray(pair)&&pair.length===2,"Supply a station and a time.");
      const [m,d]=pair;
      check(Number.isInteger(m)&&m>=0&&m<8&&Number.isInteger(d)&&d>=1&&d<=10000,"Stations are 0–7. Durations are whole numbers from 1 to 10,000.");
      const task={id:steps.length+1,m,d,j,name:letters[j]};
      if(!stations[m])stations[m]=[];
      check(!stations[m].some(z=>z.j===j),"A job may visit a station only once.");
      steps.push(task);stations[m].push(task);
      base.push(prev?[prev.id,task.id,prev.d]:[0,task.id,0]);
      prev=task
    }
 }
 check(steps.length<=48,"Use at most 48 steps.");
 const pairs=[];
 for(const group of stations)if(group)for(let a=0;a<group.length;a++)for(let b=a+1;b<group.length;b++)
   pairs.push([group[a],group[b]]);
 check(pairs.length,"At least two jobs need to share a station.");
 return {base,steps,stations,pairs}
}
function verify(jobs,h,starts){
 let i=0,finish=0;
 const stations={};
 for(const ops of jobs){
   let end=0;
   for(const [m,d] of ops){
     const t=starts[i++];
     if(!Number.isInteger(t)||t<end||t+d>h)return false;
     const busy=stations[m]??=[];
     if(busy.some(([a,b])=>t<b&&t+d>a))return false;
     end=t+d;busy.push([t,end]);finish=Math.max(finish,end)
   }
 }
 return i===starts.length&&finish
}
function enumerate(jobs,h,{budget=60000,cap=20000}={}){
 const {steps,stations,pairs,base}=describe(jobs);
 check(Number.isInteger(h)&&h>=1&&h<=100000,"Use an integer deadline from 1 to 100,000.");
 const fixed=base.concat(steps.map(t=>[t.id,0,t.d-h]));
 const choices=pairs.map(([a,b])=>[[[a.id,b.id,a.d]],[[b.id,a.id,b.d]]]);
 const orders=[],seen=new Set();
 let status;
 const overflow=Error("Too many different orders");
 try{
   status=engine.solve(steps.length+1,fixed,choices,(x,d)=>{
     if(orders.length===cap)throw overflow;
     const starts=x.slice(1),finish=verify(jobs,h,starts);
     check(finish,"Invalid schedule.");
     const signature=stations.map(g=>g.slice().sort((a,b)=>x[a.id]-x[b.id]).map(z=>z.name).join("")).join("/");
     check(!seen.has(signature),"Duplicate schedule.");seen.add(signature);
     const bits=pairs.map(([a,b])=>x[a.id]<x[b.id]?"1":"0").join("");
     const latest=steps.map(t=>-d[t.id*(steps.length+1)]);
     check(verify(jobs,h,latest)&&latest.every((v,i)=>v>=starts[i]),"Invalid latest times.");
     orders.push({signature,starts,finish,bits,latest})
   },{budget})
 }catch(err){if(err!==overflow)throw err;status={cut:true}}
 const list=pairs.map(([a,b],k)=>({m:a.m,a:a.name,b:b.name,yes:orders.reduce((n,r)=>n+Number(r.bits[k]),0)}));
 orders.sort((a,b)=>a.signature<b.signature?-1:a.signature>b.signature?1:0);
 return {status,orders,pairs:list,steps}
}
const api={enumerate,verify,describe};
if(common)module.exports=api;
else window.StationOrders=api;
})();
