// For a fixed sequence the net change on each coordinate is additive.
// The order still determines whether every intermediate step is safe.
;(()=>{
"use strict";
const K=typeof module==="object"&&module.exports?require("./flow-kernel"):window.FlowKernel;
function orders(d,depth,limit=6000){
 K.compile(d,[]);
 if(!Number.isInteger(depth)||depth<1||depth>4||!Number.isInteger(limit)||limit<0||limit>6000)
   throw Error("Invalid depth or remaining proposal limit.");
 const n=d.moves.length,delta=d.moves.map(m=>m.take.map((x,i)=>Math.min(...m.give.map(v=>v[i]))-x));
 const fact=[1,1,2,6,24,120,720],counts=Array(n).fill(0),words=[];
 const stats={groups:0,budget:0,insufficient:0,expanded:0,sequences:0};
 function unfold(len,word){
   if(word.length===len){words.push(word);return}
   for(let i=0;i<n;i++)if(counts[i]){
     counts[i]--;unfold(len,[...word,i]);counts[i]++
   }
 }
 function visit(first,len,cost,final){
   if(len>=depth+2){
     stats.groups++;
     if(cost>d.base.limit)stats.budget++;
     else if(final.some((v,i)=>v<d.base.min[i]))stats.insufficient++;
     else{
       const size=fact[len]/counts.reduce((p,c)=>p*fact[c],1);
       if(words.length+size>limit)throw Error("The six-step search would exceed this round or archive limit. Turn it off for a shorter search, or reduce the allowed actions. No partial ranking was produced.");
       stats.expanded++;stats.sequences+=size;
       unfold(len,[])
     }
   }
   if(len<6)for(let i=first;i<n;i++){
     counts[i]++;
     visit(i,len+1,cost+d.moves[i].cost,final.map((x,j)=>x+delta[i][j]));
     counts[i]--
   }
 }
 visit(0,0,0,d.base.start);
 return {words,stats}
}
const api=Object.freeze({orders});
if(typeof module==="object"&&module.exports)module.exports=api;else window.FlowOrders=api
})();
