// Only a deliberately retained or revised passage can enter the approved copy.
;(()=>{
 "use strict";
 const node=typeof module==="object"&&module.exports;
 const w=node?require("./pressure-review"):window.PressureReview;
 const reject=message=>{throw Error(message)};
 function parts(source){
   return w.inspect(Object.fromEntries(source.map((x,i)=>[i,x])),true)
 }
 function project(source,choices){
   const original=parts(source),next=source.slice();
   if(original.length!==choices.length)reject("The fields changed. Check the new wording.");
   for(let i=original.length-1;i>=0;i--){
     const part=original[i],c=choices[i];
     if(!c||!["keep","omit","rewrite"].includes(c.action))reject("Choose what to do with each passage first.");
     if(c.action==="keep")continue;
     const replacement=c.action==="omit"?"":c.value;
     if(c.action==="rewrite"&&(typeof replacement!=="string"||!replacement.trim()||/[\r\n]/.test(replacement)))
       reject("Use one nonempty line for a rewrite. To change whole limits, edit the original form.");
     // Edit by original offsets. Trimming during an intermediate removal can
     // invalidate adjacent offsets or change the meaning of a line break.
     const s=next[part.field];
     const left=s.slice(0,part.start),right=s.slice(part.end);
     const space=part.text.match(/^\s*/)[0],end=part.text.match(/\s*$/)[0];
     const join=left&&right&&!/\s$/u.test(left)&&!/^\s/u.test(right)?
       (/\r|\n/.test(part.text)?"\n":" "):"";
     next[part.field]=left+(replacement?space+replacement.trim()+end:join)+right;
   }
   return next.map((s,i)=>s===source[i]?s:s.trim())
 }
 function shared(r,describe){
   return [r.goal,r.facts,...r.checks.map(describe),...r.bans]
 }
 const api=Object.freeze({parts,project,shared});
 if(node)module.exports=api;else window.ReviewPass=api
})();
