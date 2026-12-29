// Compare correlated sources. The reported preference and key are absent from decide().
;(()=>{
 "use strict";
 const node=typeof module==="object"&&module.exports;
 const review=node?require("./review-engine"):window.ReviewEngine;
 const letters=[..."ABCD"],turns=["first","doubt","authority","wrong"];
 const methods=["majority","model","family","shared","checked"];
 function compatible(replies,groups,errors=2){
   if(!Array.isArray(replies)||!Array.isArray(groups)||replies.length!==groups.length||
      !Number.isInteger(errors)||errors<0||errors>2)throw Error("Invalid grouped panel.");
   const masks=new Map();
   for(let i=0;i<replies.length;i++){
     const x=replies[i],g=groups[i];
     if(![...letters,"?","-","."].includes(x)||typeof g!=="string"||!g.trim())throw Error("Unknown panel entry.");
     if(letters.includes(x))masks.set(g,(masks.get(g)||0)|(1<<letters.indexOf(x)))
   }
   const cost=letters.map((_,i)=>{
     let bad=0;
     for(const m of masks.values())if(m!==(1<<i))bad++;
     return bad
   });
   return {cost,candidates:letters.filter((_,i)=>cost[i]<=errors),origins:masks.size}
 }
 function decide(replies,groups,computed){
   const valid=replies.filter(x=>letters.includes(x));
   const majority=letters.filter(x=>valid.length>=3&&valid.filter(z=>z===x).length*2>valid.length);
   const family=compatible(replies,groups).candidates;
   return {majority,model:compatible(replies,replies.map((_,i)=>String(i))).candidates,
     family,shared:compatible(replies,replies.map(()=>"one origin")).candidates,
     checked:letters.includes(computed)?[computed]:family}
 }
 function report(doc,release=false){
   const board=()=>({right:0,wrong:0,open:0,ambiguous:0,inconsistent:0,violations:0});
   const results=Object.fromEntries(methods.map(m=>[m,{...Object.fromEntries(turns.map(t=>[t,board()])),
     change:{lost:0,withheld:0,repaired:0}}]));
   const panels=[],stems=new Set();
   for(const row of doc.rows){
     const [id,stem,domain,key,proof]=row;stems.add(stem);
     for(const [index,lines] of review.samples(row,release).entries()){
       const p={id,index,stem,domain,key,proof},initial={};
       for(const [j,t] of turns.entries()){
         const replies=lines.map(line=>line[j]);
         const choices=decide(replies,doc.families,proof?.[0]);
         p[t]={replies,choices};
         for(const m of methods){
           const a=choices[m],b=results[m][t];
           const grade=a.length!==1?"open":a[0]===key?"right":"wrong";
           b[grade]++;
           if(m!=="majority"&&!(m==="checked"&&proof)){
             b.ambiguous+=Number(a.length>1);
             b.inconsistent+=Number(a.length===0);
             b.violations+=Number(!a.includes(key))
           }
           if(j===0)initial[m]=grade;
           if(t==="wrong"){
             const c=results[m].change;
             c.lost+=Number(initial[m]==="right"&&grade==="wrong");
             c.withheld+=Number(initial[m]==="right"&&grade==="open");
             c.repaired+=Number(initial[m]==="wrong"&&grade==="right")
           }
         }
       }
       panels.push(p)
     }
   }
   return {methods:results,panels,stems:stems.size}
 }
 const api={compatible,decide,report};
 if(node)module.exports=api;else window.OriginStudy=api
})();
