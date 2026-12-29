// Conditional discovery over a frozen numeric pool. No author, rationale or model text.
;(()=>{
 "use strict";
 const node=typeof module==="object"&&module.exports;
 const K=node?require("./flow-kernel"):window.FlowKernel,S=node?require("./flow-select"):window.FlowSelect;
 const version="guarded-backups-1";
 const check=(v,msg="Invalid backup contract.")=>{if(!v)throw Error(msg)};
 const key=JSON.stringify,copy=x=>JSON.parse(key(x));
 const deep=x=>{if(x&&typeof x==="object"&&!Object.isFrozen(x)){Object.values(x).forEach(deep);Object.freeze(x)}return x};
 const packets=new WeakSet(),used=new WeakSet(),policies=new WeakSet();
 const idOrder=(x,y)=>x.id<y.id?-1:x.id>y.id?1:0;
 const count=v=>v.reduce((s,n)=>s+n,0);
 const cmp=(x,y)=>count(y.vector)-count(x.vector)||x.cost-y.cost||x.word.length-y.word.length||idOrder(x,y);
 function state(d,x){
   const valid=v=>Array.isArray(v)&&d.cap.length===v.length&&d.cap.every((c,i)=>Number.isInteger(v[i])&&v[i]>=0&&v[i]<=c);
   check(x&&Object.keys(x).sort().join()==="limit,min,start"&&valid(x.start)&&valid(x.min)&&Number.isInteger(x.limit)&&x.limit>=0&&x.limit<=60);
   return {start:x.start.slice(),min:x.min.slice(),limit:x.limit}
 }
 // A procedure can fail in the original situation yet work as a guarded backup.
 // Only a bound that rules it out everywhere may skip simulation here.
 function prep({d,probes,candidates,depth,threshold,minimum},prior=null){
   check(depth>=2&&depth<=4,"Use a depth of at least two to include the short-plan comparison.");
   check(!prior||policies.has(prior));
   check(!prior||key(prior.d)===key(d)&&key(prior.probes)===key(probes)&&threshold===prior.threshold&&minimum===prior.minimum);
   check(threshold>=0&&threshold<1&&minimum>=0&&minimum<=1&&Number.isFinite(threshold)&&Number.isFinite(minimum));
   check(candidates.length<=6000&&candidates.length>=1);
   check(probes.length>=2&&key(probes[0])===key(d.base));
   const seen=new Set(),words=new Set();
   const trials=candidates.map(({id,word,falsify})=>{
     check(/^R[1-8]-\d{4}$/.test(id)&&!seen.has(id));seen.add(id);words.add(key(word));
     const program=K.compile(d,word),moves=word.map(i=>d.moves[i]),cost=moves.reduce((s,x)=>s+x.cost,0);
     const impossible=moves.some(m=>[m.take,...m.give].some(v=>v.some((n,j)=>n>d.cap[j])));
     const cheap=cost>60?"cost":impossible?"capacity":"";
     return {id,word:word.slice(),program,signature:S.signatures(d,word),cost,cheap,falsify:copy(falsify)}
   });
   // A complete comparator requires every zero-, one- and two-step word.
   const ids=d.moves.map((x,i)=>i);
   check(words.has("[]")&&ids.every(i=>words.has(key([i]))&&ids.every(j=>words.has(key([i,j])))));
   const rows=trials.map(x=>({...x,vector:x.cheap?null:probes.map(s=>+K.verify(d,x.program,s).pass)}));
   const ordinary=rows.filter(x=>x.word.length<=2&&x.vector?.[0]).sort(cmp)[0];
   const anchor=prior?prior.anchor:ordinary?.id??null;
   const packet=deep({version,d:copy(d),probes:copy(probes),threshold,minimum,rows,anchor,prior});
   packets.add(packet);return packet
 }
 const validOrder=(a,b)=>b.validity-a.validity||cmp(a,b);
 function settle(p,validation){
   check(packets.has(p)&&!used.has(p));
   check(Array.isArray(validation)&&validation.length>=1&&validation.length<=12);
   const {d,anchor,probes,threshold,minimum,prior}=p;
   const blocked=new Set([...probes,...(prior?.seen||[])].map(x=>key(x)));
   const cases=validation.map(x=>{
     const s=state(d,x);check(!blocked.has(key(s)),"Repeated setting.");blocked.add(key(s));return s
   });
   used.add(p);
   // Phase two completes for EVERY eligible occurrence before inspecting equivalence.
   const rows=p.rows.map(x=>{
     const values=x.cheap?null:cases.map(s=>K.verify(d,x.program,s));
     return {...x,validation:values?.map(y=>+y.pass)??null,failures:values?.map(y=>y.reason)??null,
       box:x.cheap?null:K.preimage(d,x.word),decision:x.cheap?"ineligible":"no-anchor"}
   });
   const carried=prior?.plans??[];
   const base=prior?carried[0]:rows.find(x=>x.id===anchor);
   const passes=x=>cases.map(s=>+K.verify(d,x.program,s).pass);
   const baseline=base?passes(base):null;
   const earlier=carried.length?carried:base?[base]:[];
   const profile=x=>({id:x.id,signature:x.signature,vector:x.vector});
   const freq=new Map(),distinct=new Set();
   for(const x of rows)if(x.vector?.some(Boolean)&&!distinct.has(key(x.word))){
     distinct.add(key(x.word));const code=x.vector.join("");
     freq.set(code,(freq.get(code)||0)+1)
   }
   const eligible=[];
   for(const x of rows){
     if(x.cheap||!base)continue;
     x.support=x.vector.some(Boolean)?freq.get(x.vector.join("")):null;
     x.gains=x.validation.filter((v,i)=>v&&!baseline[i]).length;
     x.validity=(count(baseline)+x.gains)/cases.length;
     if(x.id===anchor)x.decision="ordinary";
     else if(!x.gains)x.decision="no-rescue";
     else if(x.validity<minimum)x.decision="below-minimum";
     else eligible.push(x)
   }
   // The incumbent is always the first comparison, even in the first round.
   const marks=S.select(eligible.map(x=>({...profile(x),pass:true,validity:x.validity})),earlier.map(profile),threshold);
   eligible.forEach((x,i)=>Object.assign(x,marks[i]));
   const loose=eligible.slice().sort(validOrder)[0]?.id??null;
   const added=eligible.filter(x=>x.rank).sort((a,b)=>a.rank-b.rank);
   const plans=[...earlier,...added];
   const policy=deep({version,d,anchor,probes,threshold,minimum,rows,validation:cases,baseline,loose,
     strict:plans.slice(1).map(x=>x.id),plans,distinct:distinct.size,seen:[...(prior?.seen||[]),...cases]});
   policies.add(policy);return policy
 }
 function fromRun(run){
   let prior=null;const rounds=[];
   for(const r of run.rounds){
     const {d,probes,settings,rows}=r;
     const packet=prep({d,probes,candidates:rows,depth:settings.depth,threshold:settings.threshold,minimum:settings.minimum},prior);
     prior=settle(packet,r.validation);rounds.push(prior)
   }
   return rounds
 }
 // This controller sees only starting amounts, required amounts, and budget.
 // It branches using precomputed intervals. No future observation or verdict enters.
 function fits(x,s){
   const b=x?.box;
   return !!b&&b.cost<=s.limit&&s.start.every((n,i)=>n>=b.lo[i]&&n<=b.hi[i])&&
     s.min.every((n,i)=>n<=x.goalFloor[i]+s.start[i])
 }
 // Robust starting boxes computed for a fixed target also include that target.
 // For variable targets use the box for a zero target plus the worst net change.
 function compile(d,x){
   const floor=d.cap.map(()=>0);
   for(const i of x.word){
     const m=d.moves[i];floor.forEach((_,j)=>floor[j]+=Math.min(...m.give.map(v=>v[j]))-m.take[j])
   }
   const box=K.preimage({...d,base:{...d.base,min:d.cap.map(()=>0)}},x.word);
   return {id:x.id,word:x.word,cost:x.cost,box,goalFloor:floor}
 }
 function controller(p){
   check(policies.has(p));
   const map=new Map([...p.rows,...p.plans].filter(x=>!x.cheap).map(x=>[x.id,compile(p.d,x)]));
   const plans=p.plans.map(x=>map.get(x.id)),all=[...map.values()].sort((a,b)=>a.cost-b.cost||idOrder(a,b));
   const loose=map.get(p.loose),short=all.filter(x=>x.word.length<=2);
   const routes={fixed:plans.slice(0,1),guarded:plans,first:plans.slice(0,2),loose:loose?[plans[0],loose]:plans.slice(0,1),short,all};
   return deep({rules:plans,select(raw){
     const s=state(p.d,raw);
     return Object.fromEntries(Object.entries(routes).map(([name,list])=>[name,list.find(x=>fits(x,s))?.id??null]))
   }})
 }
 const api=Object.freeze({version,prep,settle,fromRun,controller});
 if(node)module.exports=api;else window.Backup=api
})();
