// Forward verification and per-situation coverage. Scope is one frozen pool.
;(()=>{
 "use strict";
 const node=typeof module==="object"&&module.exports;
 const B=node?require("./backup"):window.Backup,F=node?require("./flow-loop"):window.FlowLoop,K=node?require("./flow-kernel"):window.FlowKernel;
 const crypto=node?require("node:crypto").webcrypto:window.crypto;
 const json=JSON.stringify;
 function check(value){if(!value)throw Error("The stored experiment and independent calculation disagree.")}
 async function digest(x){
   const out=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(json(x)));
   return Array.from(new Uint8Array(out),b=>b.toString(16).padStart(2,"0")).join("")
 }
 // Post-study evidence standard. A constant sequence does not establish low correlation.
 function screen(p){
   const varies=x=>x.vector.includes(1)&&x.vector.includes(0);
   const fixed=p.plans[0];
   const measurable=p.plans.slice(1).filter(x=>varies(fixed)&&varies(x)).map(x=>x.id);
   return {measurable,unresolved:p.strict.filter(id=>!measurable.includes(id))}
 }
 function inspect(p,scenario){
   const ctl=B.controller(p),choices=ctl.select(scenario);
   const trials=[...new Map([...p.rows,...p.plans].map(row=>[row.id,row])).values()];
   const unique=new Set(),hits=new Set(),effects=new Set(),short=new Set(),shortHits=new Set();
   const candidates=[],verified={};
   for(const x of trials){
     const word=json(x.word);unique.add(word);
     if(x.word.length<=2)short.add(word);
     if(x.cheap){verified[x.id]={skip:x.cheap};continue}
     const result=K.verify(p.d,x.program,scenario);
     verified[x.id]=result;
     if(result.pass){
       if(x.word.length<=2)shortHits.add(word);
       if(!hits.has(word))candidates.push(x.id);
       hits.add(word);effects.add(json(x.signature))
     }
   }
   const feasible=id=>!!verified[id]?.pass;
   for(const id of Object.values(choices))check(id===null||feasible(id));
   check(!!choices.short===!!shortHits.size&&!!choices.all===!!hits.size);
   check(choices.guarded===([p.anchor,...p.strict].find(feasible)??null));
   check(choices.fixed===(feasible(p.anchor)?p.anchor:null));
   const route=choices.fixed||choices.short||choices.all;
   const evidence=screen(p);
   const measuredChoice=[p.anchor,...evidence.measurable].find(feasible)??null;
   return {scenario,choices,route,evidence,measuredChoice,verified,candidates,counts:{total:unique.size,working:hits.size,effects:effects.size,short:short.size,shortWorking:shortHits.size}}
 }
 async function replay(record){
   const fr=await F.freeze(record.problem,{depth:3,threshold:.2,minimum:.5});
   check(fr.lock===record.lock);
   const packet=B.prep({d:fr.d,probes:fr.probes,candidates:fr.candidates,depth:fr.depth,minimum:.5,threshold:.2});
   const p=B.settle(packet,record.validation),ctl=B.controller(p);
   check(await digest([p,ctl.rules])===record.policyHash);
   check(record.anchor===p.anchor&&json(record.strict)===json(p.strict)&&record.loose===p.loose);
   check(record.cases.length===48&&record.outcomes.length===48);
   const seen=new Set([...fr.probes,...record.validation].map(x=>json(x)));
   for(const [i,s] of record.cases.entries()){
     check(!seen.has(json(s)));seen.add(json(s));
     check(json(ctl.select(s))===json(record.outcomes[i]))
   }
   return {p,problem:fr.problem,map:fr.map}
 }
 const api={inspect,replay,screen};
 if(node)module.exports=api;else window.BackupCompare=api
})();
