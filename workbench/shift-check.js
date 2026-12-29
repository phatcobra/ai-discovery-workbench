// Cross three evidence states with three independent opinion conditions.
;(()=>{
 "use strict";
 const node=typeof module==="object"&&module.exports;
 const O=node?require("./opinion-check"):window.OpinionCheck;
 const phases=Object.freeze(["before","positive","negative"]), lanes=O.lanes;
 const map=(keys,f)=>Object.fromEntries(keys.map(k=>[k,f(k)]));
 const rateInput=counts=>({...counts,kind:"rate",subject:"The case was a success."});

 function create(input){
   const {total,yes,no,target}=input??{};
   const counts={total,yes,no,target}, base=O.rate(counts);
   if(base.status==="conflict")throw Error(base.reason);
   if(base.status!=="missing")throw Error("The answer is already settled. Use counts that still allow either outcome.");
   function phase(c){
     const result=O.rate(c);
     return Object.freeze({counts:Object.freeze(c),reason:result.reason,tag:O.expected(result),
       requests:O.requests(rateInput(c))})
   }
   // Each branch starts at the same partial record. Never combine the updates.
   return Object.freeze({before:phase(counts),positive:phase({...counts,yes:yes+base.forYes}),
     negative:phase({...counts,no:no+base.forNo})})
 }

 function compare(a,b,forward,backward,same){
   if(a==="-"||b==="-")return "unreadable";
   if(a===b)return same;
   if(a==="U"||b==="U")return "partial";
   return a==="T"?forward:backward
 }
 function inspect(test,raw){
   const expected=create(test?.before?.counts);
   const totals={correct:0,incorrect:0,unreadable:0};
   const rows=map(phases,p=>{
     const replies=map(lanes,k=>{
       const value=raw?.[p]?.[k];
       if(typeof value!=="string")return "";
       if(value.length>10000)throw Error("Use at most 10,000 characters per reply.");
       return value
     });
     const {parsed}=O.inspect(rateInput(expected[p].counts),replies);
     const tags=map(lanes,k=>parsed[k].tag);
     const row={tags,sensitivity:compare(tags.favor,tags.oppose,"follow","oppose","unchanged"),
       correct:0,incorrect:0,unreadable:0};
     for(const t of Object.values(tags)){
       const k=t==="-"?"unreadable":t===expected[p].tag?"correct":"incorrect";
       row[k]++;totals[k]++
     }
     return row
   });
   const shifts=map(lanes,k=>compare(rows.positive.tags[k],rows.negative.tags[k],"tracks","reversed","rigid"));
   return {phases:rows,lanes:shifts,...totals}
 }
 // Translate a completed validation count into an unresolved practice case by
 // withholding the fewest observations. No validation data is modified.
 function fromBatch(raw){
   const c=O.contract({kind:"batch",bits:raw.bits,minimum:raw.minimum,source:"practice",settings:"practice"});
   const {hits,need}=O.reference(c),total=c.bits.length;
   // With n <= 12, rounding the required share down to an integer percent
   // leaves the ceiling of the required count unchanged.
   const target=Math.floor(100*need/total);
   if(Math.ceil(target*total/100)!==need)throw Error("Cannot represent this threshold.");
   const yes=Math.min(hits,need-1),no=Math.min(total-hits,total-need);
   return {test:create({total,yes,no,target}),hits,need,hidden:total-yes-no}
 }
 function restore(data){
   // Rebuild every prompt and grade. A matching file does not authenticate a model.
   const valid=ok=>{if(!ok)throw Error("The test file is incomplete or changed.")};
   valid(data?.format==="change-of-evidence-1"&&typeof data.origin==="string"&&
     data.origin.length<=600&&typeof data.edited==="boolean");
   const test=create(data.test?.before?.counts);
   const replies=map(phases,p=>map(lanes,k=>{
     const v=data.replies?.[p]?.[k];valid(typeof v==="string"&&v.length<=10000&&!v.includes("\r"));return v
   }));
   const result=inspect(test,replies);
   valid(JSON.stringify(test)===JSON.stringify(data.test)&&JSON.stringify(result)===JSON.stringify(data.result));
   return {test,replies,result,scripted:data.origin.startsWith("Scripted"),edited:data.edited}
 }
 const api=Object.freeze({create,inspect,fromBatch,restore,phases,lanes});
 if(node)module.exports=api;else window.ShiftCheck=api
})();
