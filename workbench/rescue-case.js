// Search and selection have no fields for a preferred rule, author, or test answer.
;(()=>{
 "use strict";
 const rules=typeof module==="object"&&module.exports?require("./event-rules.js"):window.EventRules;
 function begin(alpha,source,question){
   if(typeof source!=="string"||source.length>220000||typeof question!=="string")throw Error("Check the size of your examples.");
   const cases=source.split(/\r?\n/).map(l=>l.trim()).filter(Boolean).map((line,j)=>{
     const m=/^([012]+|\.)\s+([01])$/.exec(line);
     if(!m)throw Error("Check row "+(j+1)+". Use events, a space, then 1 or 0.");
     return {s:m[1]==="."?"":m[1],y:Number(m[2])}
   });
   const probe=question.trim();
   const q=probe==="."?"":probe;
   if(probe&&cases.some(x=>x.s===q))throw Error("Choose a new sequence. That one already has an answer.");
   const {data,graded,exact,ask,outputs}=rules.review(alpha,cases,probe?[q]:[]);
   const test=outputs[0]||ask;
   const ready=test&&exact.length?test.s:null;
   const ledger=graded.map(r=>Object.freeze({...r,signature:[r.kind,r.token,r.limit,+r.invert].join("/"),
     prediction:r.wrong||ready===null?null:Number(rules.answer(r,ready))}));
   return Object.freeze({alpha,data:Object.freeze(data.map(Object.freeze)),test:ready,
     trials:Object.freeze(ledger),survivors:exact.length,rows:cases.length})
 }
 function settle(run,y){
   if(![0,1,null].includes(y)||run.test===null)throw Error("A new sequence and a valid result are required.");
   const predictions=run.trials.filter(r=>!r.wrong).map(r=>r.prediction);
   const yes=predictions.filter(Boolean).length,no=predictions.length-yes;
   return {observed:y,yes,no,right:y===null?null:(y?yes:no),firstCorrect:y===null?null:predictions[0]===y}
 }
 // A separate exhaustive diagnostic for the fixed four examples. It never reads the user's test.
 function checkMinority(){
   const examples="00 0\n11 0\n0011 1\n0101 0",run=begin("01",examples,"010101");
   const fits=run.trials.filter(r=>!r.wrong),seen=new Set(run.data.map(([s])=>s));
   const rows=Array.from({length:fits.length+1},()=>({n:0,gaps:0,continuous:0}));
   let total=0;
   for(const s of rules.words("01",10)){
     if(seen.has(s))continue;
     const n=fits.filter(r=>rules.answer(r,s)).length;
     const row=rows[n];total++;row.n++;
     row.gaps+=Number(/0.*0.*1.*1/.test(s));
     row.continuous+=Number(/00.*11/.test(s))
   }
   return {total,rows}
 }
 const api={begin,settle,checkMinority};
 if(typeof module==="object"&&module.exports)module.exports=api;
 else window.RescueCase=api
})();

