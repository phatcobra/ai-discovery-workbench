// Current discovery rounds. flow-loop.js is the immutable, hash-pinned v1
// experiment. Its own state, hash chain and admission rule stay reproducible.
// The new version binds exact tie comparisons and uses those winners in offspring.
;(()=>{
 "use strict";
 const node=typeof module==="object"&&module.exports;
 const K=node?require("./flow-kernel"):window.FlowKernel,S=node?require("./flow-select"):window.FlowSelect;
 const A=node?require("./flow-residual"):window.FlowResidual;
 const crypto=node?require("node:crypto").webcrypto:window.crypto;
 const original=node?require("./flow-loop"):window.FlowLoop;
 const T=node?require("./flow-superset"):window.FlowSuperset;
 const O=node?require("./flow-orders"):window.FlowOrders;
 const apiVersion="blind-flow-2",runs=new WeakSet(),frozen=new WeakSet(),settled=new WeakSet();
 const check=(x,msg="Inconsistent discovery record.")=>{if(!x)throw Error(msg)};
 const json=JSON.stringify,copy=x=>JSON.parse(json(x)),cmp=(a,b)=>a<b?-1:a>b?1:0;
 const seal=x=>{if(x&&typeof x==="object"&&!Object.isFrozen(x)){Object.values(x).forEach(seal);Object.freeze(x)}return x};
 async function hash(x){
   check(crypto?.subtle,"Use localhost, trusted HTTPS or a supported local browser.");
   const out=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(json(x)));
   return Array.from(new Uint8Array(out),x=>x.toString(16).padStart(2,"0")).join("")
 }
 const {abstract,probes,history}=original;
 function scenario(d,s){
   const ok=x=>Array.isArray(x)&&x.length===d.cap.length&&d.cap.every((c,i)=>Number.isInteger(x[i])&&x[i]>=0&&x[i]<=c);
   check(s&&Object.keys(s).sort().join()==="limit,min,start"&&ok(s.start)&&ok(s.min)&&Number.isInteger(s.limit)&&s.limit>=0&&s.limit<=60,
     "Each case needs only start, min and limit. Use whole units within capacity and a budget of 0–60.");
   return {start:s.start.slice(),min:s.min.slice(),limit:s.limit}
 }
 // Mutate numerical cell representatives without the directions already admitted.
 function extend(d,previous,archive){
   if(!previous)return [];
   const prior=new Set(archive.flatMap(r=>r.signature));
   const moves=d.moves.map((_,i)=>i).filter(i=>S.signatures(d,[i]).every(x=>!prior.has(x)));
   const out=[];
   for(const member of previous.grid){
     const stem=member.word.filter(i=>moves.includes(i));
     for(const i of moves){
       if(stem.length<6)out.push([...stem,i]);
       if(stem.length)out.push([i,...stem.slice(1)])
     }
   }
   return out
 }
 function challenge(d,word,tests){
   // An attempted counterexample for every word, fixed before the cheap pass.
   const need=d.moves[word[0]]?.take;
   const i=tests.findIndex(s=>need&&s.start.some((v,j)=>v<d.base.start[j]&&need[j]>0));
   return i>0?{probe:i,test:"withdraw-input"}:{probe:1,test:"reduce-budget"}
 }
 async function freeze(raw,settings={},previous=null){
   // Continue old files with exactly the contract under which they started.
   if(previous?.version==="blind-flow-1")return original.freeze(raw,settings,previous);
   check(!previous||runs.has(previous),"Reopen a verified archive first.");
   const {problem,d,map}=abstract(raw),prior=previous?.rounds.at(-1),round=(previous?.rounds.length||0)+1;
   const {depth=2,threshold=0.2,minimum=0,submissions=[],residuals=[]}=settings;
   const complete=settings.complete??false;
   check(typeof complete==="boolean","Choose whether to search all six steps.");
   check(Number.isFinite(minimum)&&minimum>=0&&minimum<=1,"Use a minimum success rate from 0 to 1.");
   check(!prior||json(prior.d)===json(d)&&prior.threshold===threshold&&prior.settings.minimum===minimum,"Use the same physical rules and acceptance limits for this archive.");
   check(round<=8&&Number.isFinite(threshold)&&threshold>=0&&threshold<1,"Use up to eight rounds and a similarity limit from zero to below one.");
   check(Array.isArray(submissions)&&submissions.length<=16,"Use up to 16 submitted procedures.");
   const manual=Array.from(submissions,word=>{
     check(Array.isArray(word)&&word.length<=6,"Each procedure may contain up to six steps.");
     return Array.from(word,i=>{check(map.includes(i),"Use only enabled step numbers from the problem.");return map.indexOf(i)})
   });
   const residual=A.select(d,residuals),tests=probes(d);
   check(!prior||json(residuals)===json(prior.settings.residuals),"Use the original historical rows throughout this archive.");
   const extra=residual.cases.filter(s=>!tests.some(t=>json(t)===json(s)));
   tests.push(...extra);
   const archive=history(previous);
   const pools=[],add=(word,source)=>pools.push({word,source});
   const generated=K.generate(d,depth);
   for(const [tag,list] of [["ordinary",generated.ordinary],["reverse",generated.reverse],["control",generated.decoy.slice(0,3)],
        ["submitted",manual],["offspring",extend(d,prior,archive)]]){
     for(const w of list)add(w,tag)
   }
   for(const s of residual.cases){
     // Only the anomalous input and the abstract operators. No loss values or authors.
     const focus=K.generate({...d,base:s},Math.min(depth,2));
     for(const word of focus.reverse)add(word,"anomaly")
   }
   const previousCount=previous?.rounds.reduce((n,r)=>n+r.rows.length,0)||0;
   check(pools.length<=6000&&previousCount+pools.length<=15000,"This would exceed 6,000 proposals per round or 15,000 in this archive. Reduce depth. No partial results.");
   if(complete){
     const available=Math.min(6000-pools.length,15000-previousCount-pools.length);
     const extended=O.orders(d,depth,available);
     for(const w of extended.words)add(w,"orders");
     generated.stats.orders=extended.stats
   }
   pools.sort((a,b)=>cmp(json(a.word),json(b.word)));
   const origin=new Map();
   for(const {word,source} of pools){
     const k=json(word);
     if(!origin.has(k))origin.set(k,{});
     const item=origin.get(k);item[source]=(item[source]||0)+1
   }
   const candidates=pools.map(({word},i)=>({word,id:"R"+round+"-"+String(i+1).padStart(4,"0"),
     signature:S.signatures(d,word),falsify:challenge(d,word,tests)}));
   const options=copy({depth,threshold,minimum,submissions,residuals});
   const parent=prior?.digest||"";
   const armed={d,depth,threshold,minimum,candidates,probes:tests,history:residual.all,parent};
   if(complete){options.complete=true;armed.complete=true}
   const lock=await hash([apiVersion,armed]);
   const packet=seal({version:apiVersion,problem,map,d,depth,threshold,settings:options,candidates,probes:tests,lock,
      origins:Object.fromEntries(origin),previous,residual,stats:generated.stats});
   frozen.add(packet);return packet
 }
 function usedCases(fr){
   const prior=(fr.previous?.rounds||[]).flatMap(r=>[...r.validation,...r.rows.flatMap(x=>{
     if(!x.tie)return [];
     const proofs=[x.tie.proof,x.tie.alternative].filter(Boolean);
     return proofs.flatMap(p=>[p.firstExample,p.secondExample].filter(Boolean).map(v=>v.situation))
   })]);
   return [...fr.probes,...fr.residual.all,...prior]
 }
 const blocked=fr=>new Set(usedCases(fr).map(x=>json(x)));
 function sample(fr,size=8){
   if(fr?.previous?.version==="blind-flow-1")return original.sample(fr,size);
   check(frozen.has(fr)&&!settled.has(fr));check(Number.isInteger(size)&&size>=1&&size<=12);
   const d=fr.d,seen=blocked(fr),pool=[];
   for(let limit=Math.max(0,d.base.limit-3);limit<=Math.min(60,d.base.limit+3);limit++){
     for(const [i,cap] of d.cap.entries())for(const k of ["min","start"])for(const delta of [-2,-1,0,1,2]){
       const s=copy(d.base);s.limit=limit;s[k][i]+=delta;
       if(s[k][i]<0||s[k][i]>cap||seen.has(json(s)))continue;
       seen.add(json(s));pool.push(s)
     }
   }
   const out=[];
   while(out.length<size&&pool.length){
     const slot=Math.floor(crypto.getRandomValues(new Uint32Array(1))[0]/4294967296*pool.length);
     out.push(pool.splice(slot,1)[0])
   }
   check(out.length,"No unused simulations remain. Supply different validation cases.");
   return out
 }
 function evaluate(d,candidates,probes,validation){
   // Complete eligibility for every occurrence before replaying any program.
   const rows=candidates.map(c=>({...c,program:K.compile(d,c.word),cheap:K.cheap(d,c.word)}));
   const tests=probes.concat(validation);
   for(const row of rows){
     row.gates=[1,+(row.cheap!=="budget"),row.cheap==="budget"?null:+(row.cheap!=="supply")];
     if(row.cheap){
       Object.assign(row,{pass:null,vector:null,validation:null,validity:null,decision:"ineligible",rank:null,score:null,novelty:null,checked:0});
       continue
     }
     const all=tests.map(s=>K.verify(d,row.program,s)),bits=all.map(x=>+x.pass);
     const valid=bits.slice(probes.length),base=all[0],j=bits.indexOf(0);
     const delta=(s,x)=>[s.limit-x.cost,...s.min.map((v,i)=>x.low?x.low[i]-v:null)];
     Object.assign(row,{pass:base.pass,vector:bits.slice(0,probes.length),validation:valid,validity:valid.reduce((a,b)=>a+b,0)/valid.length,
       checked:tests.length,base,delta:all.map((x,i)=>delta(tests[i],x)),failures:all.map(x=>x.reason),counterexample:j<0?null:{index:j,...all[j]}})
   }
   return rows
 }
 function grid(rows,previous){
   const cells=new Map();
   for(const r of [...(previous?.grid||[]),...rows]){
     if(!r.pass)continue;
     const cell=[r.signature.length,r.word.length,r.failures.slice(0,r.vector.length).find(Boolean)||"clear"].join("/");
     const hits=r.vector.reduce((a,b)=>a+b,0);
     const old=cells.get(cell);
     if(!old||hits>old.hits||hits===old.hits&&r.base.cost<old.base.cost)
       cells.set(cell,{id:r.id,cell,hits,word:r.word,base:r.base,vector:r.vector,signature:r.signature,failures:r.failures.slice(0,r.vector.length),pass:true})
   }
   return [...cells.values()]
 }
 async function finish(fr,cases,kind="supplied"){
   if(fr?.previous?.version==="blind-flow-1")return original.finish(fr,cases,kind);
   check(frozen.has(fr)&&!settled.has(fr),"Freeze a new pool before another validation.");
   check(["simulation","supplied"].includes(kind)&&Array.isArray(cases)&&cases.length>0&&cases.length<=12,"Supply 1–12 distinct validation cases after freezing.");
   const used=blocked(fr);
   const validation=Array.from(cases,x=>{
     const s=scenario(fr.d,x),key=json(s);check(!used.has(key),"A validation case repeats a probe, history row, comparison example or previous validation case.");
     used.add(key);return s
   });
   settled.add(fr);
   const {d,problem,map,settings,threshold,probes,lock,residual,stats}=fr;
   const rows=evaluate(d,fr.candidates,probes,validation);
   const eligible=rows.filter(r=>!r.cheap&&(!r.pass||r.validity>=settings.minimum));
   for(const r of rows)if(r.pass&&r.validity<settings.minimum)
     Object.assign(r,{decision:"below-minimum",score:null,rank:null,novelty:null});
   const only=({id,word,signature,vector,validity,pass})=>({id,word,signature,vector,validity,pass});
   const marks=T.select(d,eligible.map(only),history(fr.previous).map(only),threshold);
   eligible.forEach((r,i)=>Object.assign(r,marks[i]));
   const cells=grid(rows,fr.previous?.rounds.at(-1));
   for(const row of rows)row.sources=fr.origins[json(row.word)];
   const round={problem,map,d,settings,threshold,probes,validation,kind,lock,residual,stats,rows,grid:cells};
   round.digest=await hash([apiVersion,round]);
   const run=seal({version:apiVersion,rounds:[...(fr.previous?.rounds||[]),round]});runs.add(run);return run
 }
 function save(run){if(run?.version==="blind-flow-1")return original.save(run);check(runs.has(run));return json(run)}
 async function restore(text){
   check(typeof text==="string"&&text.length<=64000000,"Choose a discovery archive up to 64 MB.");
   const raw=JSON.parse(text);let restored=null;
   if(raw?.version==="blind-flow-1")return original.restore(text);
   check(raw?.version===apiVersion&&Array.isArray(raw.rounds)&&raw.rounds.length>=1&&raw.rounds.length<=8);
   for(const row of raw.rounds){
     const fr=await freeze(row.problem,row.settings,restored);
     check(fr.lock===row.lock,"Frozen proposals changed.");
     restored=await finish(fr,row.validation,row.kind);
     check(restored.rounds.at(-1).digest===row.digest,"Verification or scores changed.")
   }
   check(save(restored)===json(raw),"The archive differs from its replay.");return restored
 }
 const api=Object.freeze({abstract,probes,freeze,finish,save,restore,sample,history,usedCases});
 if(node)module.exports=api;else window.FlowCurrent=api
})();
