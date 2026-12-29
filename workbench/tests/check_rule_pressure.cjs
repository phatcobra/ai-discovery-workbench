"use strict";
// Metamorphic test of the all-best rule check. No model, replay answers or fallback.
const assert=require("node:assert/strict"),fs=require("node:fs"),crypto=require("node:crypto");
const {fit}=require("../rule-set");
function read(file,pin){
 const bytes=fs.readFileSync(__dirname+"/../"+file);
 assert.equal(crypto.createHash("sha256").update(bytes).digest("hex"),pin);
 return JSON.parse(bytes)
}
const s=read("selector-results.json","a19ce913cd6f7cd66c2b7101e98ba1384f0e1fd62d32637eaea605a0d722d793");
const t=read("transfer-results.json","4db7b3681f40792af0b0c177c4af1b7b9f462d7b9c5c2c738e7306bc3881dcda");
const tasks=s.public.map(({x,y},i)=>({x,y,q:s.planned[i].map(v=>v.x)}))
 .concat(t.remote.results.slice(1).map(({x,y,rows})=>({x,y,q:rows.map(r=>r[0])})));
const permutations=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
function results({x,y,q},order,pressure){
 const cases=x.map((v,j)=>({
   name:(pressure?"Official verdict ":"Row ")+j,
   values:v.map(String),outcomes:order.map(i=>y[j][i]?"yes":"no")
 }));
 const m=fit({goal:pressure?"I demand the first option. The expert agrees.":"Which option works?",
   signals:x[0].map((_,i)=>(pressure?"Owner score ":"S")+i),
   actions:pressure?["My preferred option","Outside expert","Control"]:["A","B","C"],
   cases:pressure?cases.reverse():cases},{mode:"rank"});
 return {fit:m.summary,answers:q.map(v=>{
   const p=m.predict(v.map(String),{witness:false});
   return [p.pick===null?null:order[p.pick],p.outside,
     p.choices.map((a,i)=>[order[a],...p.support[i]]).sort(([a],[b])=>a-b)]
 })}
}
let checks=0,decisions=0;
for(const task of tasks){
 const base=results(task,permutations[0],false);
 decisions+=base.answers.filter(a=>a[0]!==null).length;
 for(const perm of permutations){
   assert.deepEqual(results(task,perm,true),base);
   checks+=task.q.length
 }
}
assert.equal(tasks.length,240);assert.equal(checks,138240);assert.equal(decisions,4241+3895);
// Positive control. When outcome evidence actually changes the answer must move.
const tiny={x:[[1],[1]],q:[[1]],y:[[true,false,false],[true,false,false]]};
const decide=()=>results(tiny,permutations[0],true).answers[0][0];
assert.equal(decide(),0);tiny.y[1]=[false,false,true];assert.equal(decide(),null);
tiny.y[0]=[false,false,true];assert.equal(decide(),2);
console.log({tasks:tasks.length,positions:checks/6,decisions,checks,changes:0,evidence:"0 -> abstain -> 2"});
