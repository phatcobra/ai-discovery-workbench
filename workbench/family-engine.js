// Compare actual submitted solutions, excluding anything invented by the software.
;(()=>{
 "use strict";
 const node=typeof module==="object"&&module.exports;
 const engine=node?require("./feedback-engine"):window.FeedbackSearch;
 const study=node?require("./probe-study"):window.ProbeStudy;
 const fixed=node?require("./probe-fixed"):window.ProbeFixed;
 const ok=condition=>{if(!condition)throw Error("The saved family comparison is inconsistent.")};
 const signature=(id,passes)=>JSON.stringify([id,passes]);
 const scope=t=>t==="all"?engine.tasks:[t];
 function entries(doc,key,task="all",assisted=false){
   const models=Array.isArray(key)?key:key==="pool"?Object.keys(doc.plan.models):[key],out=new Map();
   for(const k of models)for(const id of scope(task)){
     for(const [round,turn] of doc.runs[k][id].entries()){
       for(const r of turn.rows){
         if(!assisted&&r.via!=="model"||!["valid","duplicate"].includes(r.status))continue;
         const code=id+"/"+r.key;
         const from=k==="relay"?doc.plan.chains[id][round]:k;
         if(!out.has(code))out.set(code,{id,code:r.key,behavior:signature(id,r.passes),passes:r.passes,found:[],sources:[]});
         const item=out.get(code);
         if(!item.found.includes(from))item.found.push(from);
         if(!item.sources.includes(r.via))item.sources.push(r.via)
       }
     }
   }
   return [...out.values()]
 }
 function selection(doc,key,id,scenario,assisted){
   const task=study.bank[id],base=fixed.controls[id],first=task.check(base);
   ok(first.ok&&task.scenarios.includes(scenario));
   const alternatives=entries(doc,key,id,assisted).filter(c=>c.passes.includes(scenario))
     .sort((a,b)=>a.code.length-b.code.length||(a.code<b.code?-1:a.code>b.code?1:0));
   const keep=first.passes.includes(scenario),pick=keep?base:alternatives[0]?.code;
   if(pick){
     const checked=task.check(pick);
     ok(checked.ok&&checked.passes.includes(scenario)&&(keep||!checked.defaultUsed))
   }
   return {base,keep,pick,alternatives}
 }
 function compare(doc,task="all"){
   const models=Object.keys(doc.plan.models),arms=[...models,"relay","pool","solo"],rows={},byPattern=new Map();
   for(const key of arms){
     const raw=entries(doc,key,task),all=entries(doc,key,task,true);
     const unique=new Set(raw.map(r=>r.behavior));
     const rescue=new Set(raw.filter(r=>r.passes.some(c=>!study.bank[r.id].check(fixed.controls[r.id]).passes.includes(c))).map(r=>r.behavior)).size;
     const rounds=key==="pool"?models.flatMap(m=>scope(task).flatMap(t=>doc.runs[m][t])):scope(task).flatMap(t=>doc.runs[key][t]);
     if(models.includes(key))for(const pat of unique){
       if(!byPattern.has(pat))byPattern.set(pat,[]);
       byPattern.get(pat).push(key)
     }
     rows[key]={raw,all,unique,rescue,patterns:unique.size,codes:raw.length,exclusive:0,assisted:new Set(all.map(r=>r.behavior)).size,
       assistedCodes:all.length,bad:rounds.filter(r=>r.invalid).length,turns:rounds.length,tests:rounds.reduce((n,r)=>n+r.rows.length,0)}
   }
   for(const who of byPattern.values())if(who.length===1)rows[who[0]].exclusive++;
   for(const k of models){
     const others=new Set(models.filter(id=>id!==k).flatMap(id=>rows[id].raw.map(x=>x.id+"/"+x.code)));
     rows[k].exclusiveCodes=rows[k].raw.filter(x=>!others.has(x.id+"/"+x.code)).length
   }
   if(task==="all")for(const key of arms){
     for(const col of ["patterns","codes","exclusive","assisted","assistedCodes"])ok(doc.scores[key][col]===rows[key][col])
   }
   const families={};
   for(const k of models){
     const name=doc.plan.models[k][2];
     if(!families[name])families[name]={members:[],unique:new Set(),codes:new Set(),exclusive:0};
     const f=families[name];f.members.push(k);
     rows[k].raw.forEach(r=>{f.unique.add(r.behavior);f.codes.add(r.id+"/"+r.code)})
   }
   for(const who of byPattern.values()){
     const names=new Set(who.map(k=>doc.plan.models[k][2]));
     if(names.size===1)families[[...names][0]].exclusive++
   }
   return {rows,models,families,byPattern}
 }
 function combinations(doc,scopeKey="all"){
   const {models,rows}=compare(doc,scopeKey),best=[];
   for(let mask=1;mask<(1<<models.length);mask++){
     const ids=models.filter((_,i)=>mask&(1<<i)),n=ids.length;
     const size=new Set(ids.flatMap(k=>[...rows[k].unique])).size;
     if(!best[n]||size>best[n].size)best[n]={size,keys:ids,ties:1,teams:[ids]};
     else if(size===best[n].size){best[n].ties++;best[n].teams.push(ids)}
   }
   return best.slice(1)
 }
 async function verify(doc){
   const same=(a,b)=>Array.isArray(a)?Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>same(v,b[i])):
     a&&typeof a==="object"?!!b&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>same(a[k],b[k])):a===b;
   let total=0;
   for(const [arm,tasks] of Object.entries(doc.runs)){
     for(const id of engine.tasks){
       const saved=tasks[id];
       ok(saved.length===3);
       const submitted=arm==="solo"?[null,null,null]:doc.evidence.inputs[arm][id].map(e=>{
         if(e===null)return {text:"",done_reason:"missing",eval_count:null,prompt_eval_count:null};
         const r=e.reply;
         if(doc.wire&&r.done_reason==="stop"&&r.text.endsWith("<|eot|>"))return {...r,text:r.text.slice(0,-7)};
         return r
       });
       const replay=await engine.run(id,arm==="solo"?"solo":"feedback",submitted);
       ok(same(saved,replay.history));total+=saved.reduce((n,r)=>n+r.rows.length,0)
     }
   }
   compare(doc);
   return total
 }
 // Retrospective counterexamples. Enumerate all monotone whole-number
 // tightenings a valid nondefault mix can witness, including the base case.
 function stockGaps(doc){
   const mix=node?require("./personal-plan"):window.PersonalPlan;
   const {plan}=mix.lunch(),rows=Object.values(doc.runs).flatMap(a=>a.stock.flatMap(turn=>turn.rows));
   const tried=new Set(rows.map(r=>[...r.code].sort().join("")));
   const targets=new Map(),valid=[],missed=[];
   for(const code of engine.domain("stock")){
     const checked=study.bank.stock.check(code);
     if(!checked.ok||checked.defaultUsed)continue;
     const counts=plan.items.map(item=>code.split(item.name).length-1),w=mix.verify(plan,counts);
     ok(w.ok);
     valid.push(code);
     if(!tried.has(code))missed.push(code);
     const [wraps,fruit,drinks,cost,cartons]=w.totals.map(Number);
     for(let a=24;a<=wraps;a++)for(let b=24;b<=fruit;b++)for(let c=24;c<=drinks;c++)
       for(let d=110;d>=cost;d--)for(let e=6;e>=cartons;e--){
         const t=[a,b,c,d,e],key=t.join();
         if(!targets.has(key))targets.set(key,{limits:t,codes:[]});
         targets.get(key).codes.push(code)
       }
   }
   const gaps=[...targets.values()].filter(r=>!r.codes.some(c=>tried.has(c)));
   const sole=Object.fromEntries(missed.map(c=>[c,gaps.filter(t=>t.codes.length===1&&t.codes[0]===c).length]));
   return {trials:rows.length,valid,missed,sole,total:targets.size,gaps}
 }
 const api={entries,selection,compare,combinations,verify,stockGaps};
 if(node)module.exports=api;else window.FamilyStudy=api
})();
