// A separate development replay. The phone can reproduce it without randomness.
;(()=>{
 "use strict";
 const node=typeof module==="object"&&module.exports;
 const F=node?require("./flow-loop"):window.FlowLoop, K=node?require("./flow-kernel"):window.FlowKernel;
 const requireIt=x=>{if(!x)throw Error("The recorded experiment did not replay.")};
 const json=JSON.stringify;
 async function study(q,draw){
   const frozen=await F.freeze(q.problem,q.settings),d=frozen.d;
   const used=new Set([...q.cases,...frozen.probes].map(x=>json(x)));
   const pool=new Map();
   for(let limit=d.base.limit-3;limit<=d.base.limit+3;limit++)for(const [i,cap] of d.cap.entries()){
     for(const key of ["min","start"])for(let v=-2;v<=2;v++){
       const t=JSON.parse(json(d.base));t.limit=limit;t[key][i]+=v;
       if(t[key][i]<0||t[key][i]>cap||used.has(json(t)))continue;
       pool.set(json(t),t)
     }
   }
   const population=pool.size;
   function take(j){
     const cases=draw(j,[...pool.values()]);
     requireIt(cases.length===12);
     for(const s of cases)requireIt(pool.delete(json(s)));
     return cases
   }
   const r1=await F.finish(frozen,take(0),"simulation");
   const f2=await F.freeze(q.problem,{...q.settings,depth:4,submissions:[]},r1);
   const run=await F.finish(f2,take(1),"simulation");
   const hits=row=>row.vector.reduce((a,b)=>a+b,0);
   const ordinary=r1.rounds[0].rows.filter(x=>x.sources.ordinary&&x.pass)
     .sort((a,b)=>hits(b)-hits(a)||a.base.cost-b.base.cost||a.id.localeCompare(b.id))[0];
   requireIt(ordinary);
   const plans=[ordinary,...F.history(run)];
   const cases=take(2);
   const audit=plans.map(x=>({id:x.id,word:x.word,pass:cases.map(s=>+K.verify(d,x.program,s).pass)}));
   return {run,record:{population,rounds:run.rounds.map(x=>({lock:x.lock,digest:x.digest,validation:x.validation})),cases,audit}}
 }
 async function replay(q,record){
   const result=await study(q,i=>i===2?record.cases:record.rounds[i].validation);
   requireIt(json(result.record)===json(record));
   return result
 }
 if(node)module.exports={study,replay};else window.FlowStudy={replay}
})();
