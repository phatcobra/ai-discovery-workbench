// An in-memory, delayed reveal. The reviewer gets no author, ranking or model rationale.
;(()=>{
 "use strict";
 const node=typeof module==="object"&&module.exports;
 const core=node?require("./personal-search"):window.PersonalSearch;
 const random=node?require("node:crypto").webcrypto:window.crypto;
 function choose(n){
   const a=new Uint32Array(1),bound=2**32-2**32%n;
   do{random.getRandomValues(a)}while(a[0]>=bound);
   return a[0]%n
 }
 function deal(state,pick=choose){
   const r=state.rules;
   if(!r.independent||r.mode!=="grow")throw Error("Use independent idea search.");
   const report=core.report(state);
   const trials=report.rows.filter(x=>x.round===report.rounds&&!x.comparisonOnly&&!x.block&&!x.history.length)
     .map(x=>({id:x.id,text:x.text,signals:x.coverage?x.plan.filter(p=>p.signal).map(p=>p.signal):[]}))
     .sort((a,b)=>a.text<b.text?-1:a.text>b.text?1:0);
   if(trials.length<2)throw Error("Add a second eligible idea or build plans normally.");
   for(let i=trials.length-1;i>0;i--){
     const j=pick(i+1);
     if(!Number.isInteger(j)||j<0||j>i)throw Error("Invalid shuffle.");
     [trials[i],trials[j]]=[trials[j],trials[i]]
   }
   const cards=Object.freeze(trials.map(x=>x.text));
   const signals=Object.freeze(trials.map(x=>Object.freeze(x.signals)));
   // Only observation records return to the normal evidence engine. No
   // evaluation or source information is handed back until all slots close.
   async function finish(entries){
     if(!Array.isArray(entries)||entries.length!==trials.length)
       throw Error("Record evidence or mark each trial untested.");
     let next=state;
     for(let i=0;i<trials.length;i++){
       const v=entries[i];
       if(v===null)continue;
       if(!v)throw Error("Check trial "+(i+1)+".");
       try{
         next=await core.append(next,{type:"observe",id:trials[i].id,values:v.values,source:v.source,path:v.path,note:v.note})
       }catch(e){
         const error=Error("Trial "+(i+1)+" · "+e.message);error.index=i;throw error
       }
     }
     return next
   }
   return Object.freeze({cards,signals,finish})
 }
 const api=Object.freeze({deal});
 if(node)module.exports=api;else window.TrialDeck=api
})();
