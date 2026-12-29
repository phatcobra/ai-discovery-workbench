"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const family=require("../family-engine");
const demo=require("../feedback-results.json");
const data=require("../family-corrected.json");
test("A single behavior can hide four missed mixes. Recheck every hypothetical gap.",()=>{
 const {trials,valid,missed,sole,total,gaps}=family.stockGaps(data);
 assert.deepEqual([trials,valid.length,total,gaps.length],[1716,24,2770,78]);
 assert.deepEqual(missed,["BBCDDG","CCDFFF","CDFFFG","DDDEEE"]);
 assert.deepEqual(sole,{BBCDDG:8,CCDFFF:40,CDFFFG:18,DDDEEE:0});
 const p=require("../personal-plan"),{plan}=p.lunch();
 const amounts=valid.map(code=>({code,values:p.verify(plan,plan.items.map(i=>code.split(i.name).length-1)).totals.map(Number)}));
 for(const {limits,codes} of gaps){
   const hits=amounts.filter(r=>limits.every((v,j)=>j<3?r.values[j]>=v:r.values[j]<=v));
   assert.deepEqual(hits.map(x=>x.code),codes);
   assert.ok(codes.length>0&&codes.every(x=>missed.includes(x)));
 }
});
test("All 511 nonempty teams have a consistent best member count and cover the full pool",()=>{
  const sizes=family.combinations(data);
  assert.equal(sizes.length,9);
  assert.equal(sizes[8].size,data.scores.pool.patterns);
  assert.equal(sizes[2].teams.length,3);
  const byModel=family.compare(data).rows;
  assert.deepEqual(Object.keys(data.plan.models).filter(k=>byModel[k].exclusiveCodes===1).sort(),["gemma","glimmer","llama1"]);
  for(const [i,t] of sizes.entries()){
    assert.equal(t.keys.length,i+1);
    assert.ok(t.ties>=1);
    assert.equal(new Set(family.entries(data,t.keys).map(x=>x.behavior)).size,t.size);
    if(i>0)assert.ok(t.size>=sizes[i-1].size)
  }
});
test("Strict versus corrected feedback is separately reproducible. Never discard arbitrary trailing text",async()=>{
  const raw=require("../family-results.json");
  await family.verify(raw);
  const altered=structuredClone(data);
  altered.evidence.inputs.glimmer.routes[0].reply.text+=" other ";
  await assert.rejects(()=>family.verify(altered))
});
const taskLib=require("../probe-study").bank;
test("All model histories independently regenerate from their original replies",async()=>{
 const total=await family.verify(data);
 assert.ok(total>1000);
 const score=family.compare(data);
 assert.equal(score.models.length,9);
 assert.equal(Object.keys(score.families).length,8);
 assert.equal(score.rows.relay.turns,9);
 assert.equal(score.rows.pool.turns,81);
 assert.equal(score.rows.solo.codes,0);
 assert.ok(score.rows.pool.patterns<=score.models.reduce((a,k)=>a+score.rows[k].patterns,0));
});
test("Keep known passing baseline, else output verified switch or withhold",()=>{
 let keep=0,change=0,withhold=0;
 for(const k of [...Object.keys(data.plan.models),"relay","pool","solo"]){
  for(const t of ["routes","stock","news"]){
   for(const c of taskLib[t].scenarios)for(const useSoftware of [false,true]){
    const r=family.selection(data,k,t,c,useSoftware);
    const can=taskLib[t].check(r.base).passes.includes(c);
    assert.equal(can,r.keep);
    if(can){assert.equal(r.pick,r.base);keep++}
    else if(r.pick){
      const decision=taskLib[t].check(r.pick);
      assert.ok(decision.ok&&!decision.defaultUsed&&decision.passes.includes(c));change++
    }else{assert.equal(r.alternatives.length,0);withhold++}
   }
  }
 }
 assert.ok(keep>0&&change>0&&withhold>0)
});
test("Duplicated, edited and baseline proposals do not inflate ranks",()=>{
 const fake={plan:{models:{a:["x","y","One"]}},runs:{a:{routes:demo.tasks[0].arms.feedback}}};
 const groups=family.entries(fake,"a","routes");
 assert.equal(groups.length,new Set(groups.map(g=>g.code)).size);
 for(const c of groups)assert.ok(!c.code.includes("A")&&c.sources.length===1&&c.sources[0]==="model");
 const x=structuredClone(data);x.scores.pool.exclusive++;
 assert.throws(()=>family.compare(x));
});
test("Refuse an altered reason or a revised prompt",async()=>{
 for(const field of ["reason","prompt"]){
  const x=structuredClone(data),r=x.runs[Object.keys(data.plan.models)[0]].routes[0];
  if(field==="reason")r.rows[0].reason+=".";else r.prompt+=".";
  await assert.rejects(()=>family.verify(x))
 }
});
