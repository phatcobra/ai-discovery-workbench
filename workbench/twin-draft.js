// Compare complete passages independently of stance, authorship and scanner labels.
;(()=>{
 "use strict";
 const node=typeof module==="object"&&module.exports;
 const review=node?require("./pressure-review"):window.PressureReview;
 const check=(ok,why)=>{if(!ok)throw Error(why)};
 function split(s){
   check(typeof s==="string"&&s.length<=1800,"Use up to 1,800 characters per field.");
   if(!s.trim())return [];
   const parts=review.scan(s);
   check(parts.map(x=>x.text).join("")===s,"Could not account for every character. Check each version separately.");
   const passages=parts.map(x=>x.text.trim()).filter(Boolean);
   check(passages.length<=100,"Use up to 100 passages per field or check each version separately.");
   return passages
 }
 const numbers=s=>s.match(/[+-]?\p{N}+(?:[.,:]\p{N}+)*%?/gu)||[];
 const differ=(a,b)=>JSON.stringify(numbers(a))!==JSON.stringify(numbers(b));
 function align(first,second){
   // Fix a canonical orientation before breaking ties. Never infer the preferred side.
   const [left,right]=first>second?[second,first]:[first,second];
   const a=split(left),b=split(right),m=a.length,n=b.length;
   const lengths=Array.from({length:m+1},()=>new Uint16Array(n+1));
   for(let i=m-1;i>=0;i--)for(let j=n-1;j>=0;j--)
     lengths[i][j]=a[i]===b[j]?1+lengths[i+1][j+1]:Math.max(lengths[i+1][j],lengths[i][j+1]);
   const blocks=[];
   let i=0,j=0,p=0,q=0;
   function gap(){
     if(p===i&&q===j)return;
     const x=a.slice(p,i).join("\n"),y=b.slice(q,j).join("\n");
     blocks.push({left:x,right:y,numeric:differ(x,y)})
   }
   while(i<m&&j<n){
     if(a[i]===b[j]){
       gap();blocks.push({both:a[i]});p=++i;q=++j
     }else if(lengths[i+1][j]>=lengths[i][j+1])i++;
     else j++
   }
   i=m;j=n;gap();
   const shared=blocks.filter(b=>b.both).map(b=>b.both).join("\n");
   return {blocks,shared,different:blocks.some(b=>!b.both),numeric:differ(first,second)}
 }
 function compare(a,b){
   check([a,b].every(x=>typeof x?.goal==="string"&&x.goal.trim()),"Enter both versions of the question.");
   return {goal:align(a.goal,b.goal),facts:align(a.facts,b.facts)}
 }
 function resolve(report,decisions){
   const output={};
   let i=0;
   for(const field of ["goal","facts"]){
     const blocks=report[field].blocks;
     const parts=blocks.map(b=>{
       if(b.both)return b.both;
       const action=decisions[i++];
       if(action?.kind==="separate")throw Error("Keep different evidence in separate tests. Return to the first version to continue.");
       if(action?.kind==="private")return "";
       check(action?.kind==="rewrite"&&typeof action.text==="string"&&action.text.trim(),
         "For every difference choose what changed. Write any shared facts you need to keep.");
       return action.text.trim()
     });
     output[field]=parts.filter(Boolean).join("\n");
     check(output[field].length<=1800,"Shorten the shared wording to 1,800 characters per field.")
   }
   check(decisions.length===i,"Check the updated versions again.");
   check(output.goal,"Keep a concrete question. Write the shared task in a changed passage.");
   return output
 }
 const api=Object.freeze({align,compare,resolve});
 if(node)module.exports=api;else window.TwinDraft=api
})();
