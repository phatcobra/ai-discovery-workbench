// Only features, canonical IDs and a deterministic complexity tie-break enter this order.
;(()=>{
 "use strict";
 const node=typeof module==="object"&&module.exports;
 const cmp=(a,b)=>a<b?-1:a>b?1:0;
 const norm=x=>x.normalize("NFKC").replace(/\p{Cf}/gu,"").trim().toLowerCase().replace(/\s+/gu," ").replace(/[.!?]+$/,"").trim();
 function choose(pool,reference,n){
   const seen=new Set(),todo=[];
   for(const p of pool){
     if(seen.has(p.id))continue;
     seen.add(p.id);
     todo.push({p,parts:new Set(p.parts),shared:0,total:1})
   }
   function include(used){
     for(const x of todo){
       let k=0;
       for(const s of x.parts)if(used.has(s))k++;
       const t=x.parts.size+used.size-k;
       if(x.shared*t<x.total*k){x.shared=k;x.total=t}
     }
   }
   for(const used of reference)include(new Set(used));
   const order=(a,b)=>a.shared*b.total-b.shared*a.total||a.p.length-b.p.length||cmp(a.p.id,b.p.id);
   const picks=[];
   while(picks.length<n&&todo.length){
     let j=0;
     for(let i=1;i<todo.length;i++)if(order(todo[i],todo[j])<0)j=i;
     const x=todo.splice(j,1)[0];picks.push(x.p);
     include(x.parts)
   }
   return picks
 }
 function parts(plan){
   return plan.flatMap(p=>["step "+norm(p.action),...(p.signal?["if "+norm(p.signal)]:[])])
 }
 function trials(cards,history,n){
   const options=cards.map(c=>({id:JSON.stringify(c.plan.map(x=>[norm(x.action),norm(x.signal)])),parts:parts(c.plan),length:c.plan.length,card:c}));
   return choose(options,history.map(parts),n).map(p=>p.card)
 }
 function study(doc,keys,id,slots=4){
   const task=(node?require("./probe-study"):window.ProbeStudy).bank[id];
   const base=(node?require("./probe-fixed"):window.ProbeFixed).controls[id];
   if(!task||!Array.isArray(keys)||new Set(keys).size!==keys.length||!keys.length||
      !Number.isInteger(slots)||slots<1||slots>12)throw Error("Choose at least one model and 1–12 places.");
   const tokens=k=>id==="routes"?[...k.slice(1,-1)]:[...k];
   const map=new Map();let banned=0,submitted=0;
   for(const k of keys){
     if(!Object.hasOwn(doc.plan.models,k))throw Error("Choose individual models.");
     for(const turn of doc.runs[k][id])for(const r of turn.rows)if(r.via==="model"){
       submitted++;
       const canonical=id==="routes"?r.code:[...(id==="news"?r.code.replaceAll("F","A"):r.code)].sort().join("");
       if(r.key!==canonical)throw Error("Unexpected canonical code.");
       if(canonical.includes("A")){banned++;continue}
       if(!map.has(canonical))map.set(canonical,{id:canonical,length:canonical.length,parts:tokens(canonical),names:new Set()});
       map.get(canonical).names.add(k)
     }
   }
   const pool=[...map.values()];
   const voted=sign=>pool.slice().sort((a,b)=>sign*(a.names.size-b.names.size)||cmp(a.id,b.id)).slice(0,slots);
   const popular=voted(-1),rare=voted(1),blind=choose(pool,[tokens(base)],slots);
   // Only now consult feasibility. This audit checks the entire pool once for all methods.
   const patterns=new Map(),valid=[];
   for(const item of pool){
     const result=task.check(item.id);
     item.reason=result.reason;
     if(!result.ok||result.defaultUsed)continue;
     valid.push(item);
     const sig=JSON.stringify([...result.passes].sort());
     item.hit=sig;
     patterns.set(sig,(patterns.get(sig)||0)+1)
   }
   function score(picks){
     const passes=picks.filter(x=>x.hit);
     return {codes:picks.map(x=>x.id),working:passes.length,behaviors:new Set(passes.map(x=>x.hit)).size}
   }
   const distinct=[],used=new Set();
   while(used.size<patterns.size&&distinct.length<slots){
     const [pick]=choose(valid.filter(x=>!used.has(x.hit)),[tokens(base),...distinct.map(x=>x.parts)],1);
     used.add(pick.hit);distinct.push(pick)
   }
   const k=Math.min(slots,pool.length);
   let expected=0;
   for(const count of patterns.values()){
     let miss=1;
     for(let j=0;j<k;j++)miss*=Math.max(0,pool.length-count-j)/(pool.length-j);
     expected+=1-miss
   }
   const facts=Object.fromEntries(pool.map(p=>[p.id,{votes:p.names.size,pass:!!p.hit,reason:p.reason,pattern:p.hit||null}]));
   const ordinary=task.check(base);
   const shortlists={popular,rare,blind,verified:distinct};
   const gaps=task.scenarios.filter(x=>!ordinary.passes.includes(x)).map(change=>{
     const useful=valid.filter(x=>JSON.parse(x.hit).includes(change));
     const rescuedBy=Object.keys(shortlists).filter(method=>shortlists[method].some(x=>useful.includes(x)));
     return {change,codes:useful.map(x=>x.id).sort(),models:[...new Set(useful.flatMap(x=>[...x.names]))].sort(),rescuedBy}
   });
   return {popular:score(popular),rare:score(rare),blind:score(blind),verified:score(distinct),
      random:{working:pool.length?k*valid.length/pool.length:0,behaviors:expected},
      inspected:pool.length,submitted,banned,valid:valid.length,patterns:patterns.size,facts,gaps,ordinary:ordinary.reason}
 }
 // Follow up only where the ordinary plan fails and at most one individual
 // model found a remedy. Reuse the frozen finite language, no new model inputs.
 function challenge(doc,id,report){
   const gaps=report.gaps.filter(g=>g.models.length<=1);
   if(!gaps.length)return {checked:0,valid:0,answers:[]};
   const task=(node?require("./probe-study"):window.ProbeStudy).bank[id];
   const language=(node?require("./feedback-engine"):window.FeedbackSearch).domain(id);
   const archive=new Set(Object.values(doc.runs).flatMap(run=>run[id].flatMap(turn=>turn.rows.map(row=>row.key))));
   const valid=language.map(code=>task.check(code)).filter(x=>x.ok&&!x.defaultUsed);
   const answers=gaps.map(({change,codes})=>{
     const others=valid.filter(v=>!codes.includes(v.canonical)&&v.passes.includes(change))
       .map(v=>({code:v.canonical,reason:v.reason,prior:archive.has(v.canonical)}));
     return {change,removed:codes,others}
   });
   return {checked:language.length,valid:valid.length,answers}
 }
 const api={choose,trials,study,challenge,norm};
 if(node)module.exports=api;else window.BlindRank=api
})();
