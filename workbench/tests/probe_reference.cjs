// Post-run feasibility only. The generator and the locked checker never read these examples.
"use strict";
const assert=require("node:assert/strict"),study=require("../probe-study");
const observed=require("../five-slot-records.json");
const ui=require("node:fs").readFileSync(require("node:path").join(__dirname,"..","probe-ui.js"),"utf8");
const expected={routes:[1,7,3,1],stock:[2,24,0,0],news:[4,6,0,2]};
for (const [id,t] of Object.entries(study.bank)){
 const valid=new Map();
 function check(code){const r=t.check(code);if(r.ok)valid.set(r.canonical||code,r)}
 function stock(s,alphabet){
  if(s)check(s);
  if(s.length===6)return;
  for(let i=0;i<alphabet.length;i++) stock(s+alphabet[i],alphabet.slice(i))
 }
 if(id==="stock")stock("","ABCDEFG");
 else {const a=id==="routes"?"ABCDEFG":"ABCDEFGHI";for(const x of a)for(const y of a)check(id==="routes"?"S"+x+y+"T":x+y)}
 const choices=[...valid.keys()],alts=choices.filter(v=>!valid.get(v).defaultUsed),controls=choices.filter(v=>valid.get(v).defaultUsed);
 let best=null,rank=-1;
 function search(list,i){if(list.length===5){
  const r=study.score(id,list.join("\n"));
  const score=100*r.covered.length+10*r.families+r.patterns;
  if(score>rank){rank=score;best={list,coverage:r.covered.length,families:r.families,patterns:r.patterns}}
  return
 }
 for(let j=i;j<alts.length;j++) search([...list,alts[j]],j+1)
 }
 for(const c of controls)search([c],0);
 // Select for scenario coverage, then family count, then distinct patterns.
 const r=observed[id].results;
 assert.deepEqual([controls.length,alts.length,r.ordinary.alternatives,r.prompted.alternatives],expected[id]);
 assert.ok(!r.comparable && r.ordinary.complete && r.prompted.complete);
 assert.equal(best.coverage,t.scenarios.length);
 assert.equal(study.score(id,best.list.join("\n")).alternatives,4);
 assert.ok(ui.includes(best.list.join(" ")));
 console.log(id,controls.length,"controls,",alts.length,"alternatives. Full coverage with",best.list.join(" "));
}
