// Post-hoc diagnostics. They cannot feed the learned schedule or the original search.
;(()=>{
 "use strict";
 const node=typeof module==="object"&&module.exports;
 const R=node?require("./rotation"):window.Rotation;
 const check=node?require("./coverage-engine"):window.CoverageChallenge;
 function custom(input){
   check.solve(input); // validates the existing dashboard schema and source requirements
   const scenarios=input.situations.map(x=>x.name);
   if(scenarios.length>22||input.limit>3)throw Error("Rotation handles up to 22 situations and a limit of 1–3 options per group. The fixed comparison above still applies.");
   const codes=input.options.slice(),k=input.limit;
   const passes=codes.map((_,i)=>input.situations.map(x=>({"+":"1","-":"0","?":"?","!":"!"})[x.scores[i]]).join(""));
   return {id:"custom",scope:"local",codes,scenarios,passes,k,...R.analyze(passes,k)}
 }
 function tieRange(f){
   if(!f.scores||f.k!==2||f.excluded==="later")throw Error("Use one two-model problem split.");
   const {numerator:n,denominator:d}=f.fit.solution;
   const choices=R.evaluate(f.train.passes,f.k);
   const performance=R.evaluate(f.target.passes,f.k);
   const fixed=[],rotation=[],sum=Array(f.train.scenarios.length).fill(0);
   if(d>3||choices.length!==36)throw Error("Unexpected tie study size.");
   choices.forEach((c,i)=>{if(c.covered===f.fit.fixed.covered)fixed.push(performance[i].covered)});
   function enumerate(first,left,score){
     if(!left){if(sum.every(x=>x>=n))rotation.push(score/d);return}
     for(let i=first;i<choices.length;i++){
       const row=choices[i].bits;
       row.forEach((v,j)=>sum[j]+=v);
       enumerate(i,left-1,score+performance[i].covered);
       row.forEach((v,j)=>sum[j]-=v)
     }
   }
   enumerate(0,d,0);
   const describe=xs=>({count:xs.length,min:Math.min(...xs),max:Math.max(...xs)});
   return {fixed:describe(fixed),rotation:describe(rotation)}
 }
 function present(record){
   const data={
     goal:record.title||"Keep a working option available after the change",
     options:record.codes.slice(),focus:0,limit:record.k,
     situations:record.scenarios.map((name,j)=>({
       name,source:record.note||"Archived development tests · "+record.id+" · "+record.scope,
       scores:record.passes.map(s=>({"1":"+","0":"-","?":"?","!":"!"})[s[j]])
     }))
   };
   check.solve(data);
   return data
 }
 // Post-selection only. Keep one representative of every distinct vector
 // and ask whether anyone can gain without taking a success away elsewhere.
 function alternatives(r){
   const {numerator:n,denominator:d}=r.solution;
   if(!n||n===d||r.rarity.limited||r.rarity.optimal>800)return null;
   const book=new Map();
   for(const row of R.evaluate(r.passes,r.k)){
     const key=row.bits.join("");
     if(!book.has(key))book.set(key,row)
   }
   const rows=[...book.values()],count=r.passes[0].length;
   const winners=new Map(),vector=Array(count).fill(0),slots=[];
   let tried=0,passes=0;
   function enumerate(first,remaining){
     if(!remaining){
       tried++;
       if(vector.some(x=>x<n))return;
       passes++;
       const signature=vector.join(",");
       if(!winners.has(signature)){
         const plans=[];
         for(const i of slots){
           if(plans.at(-1)?.ids===rows[i].ids)plans.at(-1).weight++;
           else plans.push({ids:rows[i].ids,weight:1})
         }
         winners.set(signature,{vector:vector.slice(),plans})
       }
       return
     }
     for(let i=first;i<rows.length;i++){
       slots.push(i);const bits=rows[i].bits;
       for(let j=0;j<count;j++)vector[j]+=bits[j];
       enumerate(i,remaining-1);
       for(let j=0;j<count;j++)vector[j]-=bits[j];
       slots.pop()
     }
   }
   enumerate(0,d);
   if(passes!==r.rarity.optimal||tried!==r.rarity.all)throw Error("Inconsistent schedule counts.");
   const list=[...winners.values()];
   const frontier=list.filter(a=>!list.some(b=>a!==b&&a.vector.every((x,i)=>x<=b.vector[i])));
   const floor=R.verify(r.passes,r.k,r.solution).achieved;
   const improve=frontier.filter(t=>t.vector.every((x,i)=>x>=floor[i])&&t.vector.some((x,i)=>x>floor[i]));
   return {distinct:list.length,frontier,improve}
 }
 const api=Object.freeze({custom,tieRange,present,alternatives});
 if(node)module.exports=api;else window.RotationTools=api
})();
