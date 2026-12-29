"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const c=require("../evidence-study");
const spec={task:"Reduce the wait",facts:"Keep the same hours",bans:["Add workers"],
  metrics:[{name:"Minutes",op:"<",target:"5"}],count:2,model:"scripted",feedback:false,
  full:false,recall:true,instructions:"Keep the established facts."};
function entries(s,a,b){
  return c.entriesFor(s,{repeat:a,recall:b}).map(e=>!e.idea?e:
    {...e,excluded:e.idea==="Add workers",family:e.idea.split(" ")[0],source:"PRIVATE123",
      values:[e.idea.includes("slow")?"9":"3"]})
}
async function seed(){
  const s=await c.start(spec);
  return c.advance(s,entries(s,["pool line","Add workers"],["stagger arrivals","handoff slow"]))
}
test("seed is identical and reminder carries only the joint prior labels",async()=>{
  const s=await seed();
  assert.equal(s.rules.schema,"idea-comparison-3");
  assert.equal(s.rounds[0].prompts.repeat,s.rounds[0].prompts.recall);
  const a=c.prompt(s,"repeat"),b=c.prompt(s,"recall");
  assert.equal(a,s.rounds[0].prompts.repeat);
  assert.ok(b.startsWith(a+"\n"));
  assert.match(b,/0 < p < 0\.10/);
  assert.ok(b.includes('["pool","stagger"]'));
  for(const v of ["PRIVATE123","pool line","handoff","stagger arrivals"])assert.ok(!b.includes(v));
  assert.equal(c.contrast(s).included,0);
  const next=await c.advance(s,entries(s,["pool again","stagger more"],["stagger other","route tickets"]));
  const trials=c.discoveries(next);
  assert.deepEqual(trials[1].repeat,[]);assert.deepEqual(trials[1].recall,["route"]);
  assert.equal(trials[1].passed,0);
  assert.equal(trials[1].prior,2);
  assert.equal(c.contrast(next).rows[0].up,1);
  assert.equal(c.contrast(next).included,1);
  assert.ok(!next.rounds[1].prompts.recall.includes("route"));
  assert.ok(c.prompt(next,"recall").includes("route"));
  assert.deepEqual(await c.restore(c.serialize(next)),next);
  const doc=JSON.parse(c.serialize(next));doc.rounds[0].entries[0].family="new";
  await assert.rejects(()=>c.restore(JSON.stringify(doc)))
});
test("no passing seed means no treatment and missing history cannot be a win",async()=>{
  let s=await c.start(spec);
  s=await c.advance(s,entries(s,["timing slow","-"],["sort slow","switch slow"]));
  assert.equal(c.prompt(s,"repeat"),c.prompt(s,"recall"));
  s=await c.advance(s,entries(s,["plan A","plan B"],["count items","count last"]));
  assert.equal(c.discoveries(s)[1].exposed,false);
  s=await c.advance(s,entries(s,["plan A","plan B"],["new task","swap directions"]));
  assert.equal(c.discoveries(s)[2].exposed,true);
  assert.equal(c.contrast(s).included,0)
});
test("a false improvement does not hide fewer passes or a lost method",async()=>{
  const s=await seed();
  const mixed=await c.advance(s,entries(s,["pool line","stagger arrivals"],["route tickets","space slow"]));
  assert.equal(c.contrast(mixed).rows[0].cost,1);
  const worse=await c.advance(s,entries(s,["route tickets","new entry"],["stagger arrivals","pool line"]));
  assert.equal(c.discoveries(worse)[1].difference,-2);
  const tie=await c.advance(s,entries(s,["send code","pool line"],["send code","stagger arrivals"]));
  assert.equal(c.discoveries(tie)[1].difference,0)
});
test("literal aliases, no source and disputed methods stay out of memory",async()=>{
  let s=await c.start(spec);
  const rows=entries(s,["same code","weak source"],["same code","other proof"]);
  rows[1].source="";rows[2].family="synonym";
  s=await c.advance(s,rows);
  const prompt=c.prompt(s,"recall");
  assert.ok(prompt.includes('["other"]'));assert.ok(!prompt.includes('"synonym"'));
  for(const v of [{treatment:"different"},{feedback:true},{full:true},{recall:"true"}])
    assert.throws(()=>c.prepare({...spec,...v}))
});
