"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),{createHash}=require("node:crypto");
const {source}=require("../rule-replay.cjs"), reference=require("../rule-replay.json");
const {fit}=require("../rule-fast");
for(const key of ["selector","transfer"])test(key+" replay: new solver matches all saved single and rank decisions",()=>{
 const tasks=source(key);
 assert.equal(tasks.length,120);
 const all=tasks.map(({x,y,queries})=>{
   assert.equal(queries.length,96);
   const input={goal:"Training observations",signals:x[0].map((_,i)=>"S"+i),actions:["A","B","C"],
     cases:x.map((v,i)=>({name:"Row "+i,values:v.map(String),outcomes:y[i].map(t=>t?"yes":"no")}))};
   return ["single","rank"].map(mode=>{
     const m=fit(input,{mode});
     const decisions=queries.map(q=>{
       const v=q.map(String),fixed=m.predict(v,{gaps:false,witness:false}),wide=m.predict(v,{witness:false});
       return [fixed.choices,wide.choices,wide.pick,wide.outside,wide.support]
     });
     return {summary:m.summary,decisions}
   })
 });
 assert.equal(createHash("sha256").update(JSON.stringify(all)).digest("hex"),reference[key].hash)
});

