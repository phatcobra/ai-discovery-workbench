"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {start,append,report,save,restore,prompt}=require("../personal-search.js");
const rule=(type,name,target="")=>({type,name,target});
const base={
  mode:"own",goal:"Can fewer props make the scene easier to follow?",facts:"Same scene and actors.",
  baseline:"Full stage",seeds:["One chair"],bans:[],
  checks:[rule("review","Could viewers follow the story?"),rule("<=","Setup minutes","5")]
};
const next=(s,more=[])=>append(s,{type:"round",more});
const first=async (overrides={})=>next(await start({...base,...overrides}));
const observe=(s,id,values,source="Rehearsal sheet")=>append(s,{type:"observe",id,values,source});
const row=(s,text="One chair")=>report(s).rows.find(r=>r.text===text);

test("Independently score the ordinary approach, keep partial trials separate and surface disagreements",async()=>{
  let s=await first();
  const {ordinary,rows}=report(s),{id}=row(s);
  assert.ok(rows.every(r=>r.status==="unknown"));
  s=await observe(s,ordinary.id,["yes","5"]);
  assert.equal(report(s).ordinary.status,"pass");
  assert.equal(report(s).passing.length,0);
  s=await observe(s,id,["yes",""]);
  s=await observe(s,id,["","4"]);
  assert.equal(row(s).status,"unknown");
  s=await observe(s,id,["yes","4.99"]);
  assert.deepEqual(report(s).passing.map(r=>r.id),[id]);
  s=await observe(s,id,["no",""]);
  assert.equal(row(s).status,"mixed");
  assert.equal(row(s).history.length,4);
  assert.equal(report(s).passing.length,0);
  assert.deepEqual(report(await restore(save(s))),report(s));
});
test("Thresholds use exact decimal comparisons, including values below binary float resolution",async()=>{
  const checks=["<","<=","=",">=",">"].map(op=>rule(op,"Setup "+op,"5"));
  const s=await first({checks}),{id}=row(s);
  for(const [value,status] of [["4.999999999999999999","PPFFF"],["+5.0","FPPPF"],["5.00000000000000001","FFFPP"]]){
    const current=row(await observe(s,id,Array(5).fill(value)));
    assert.equal(current.items.map(x=>x.status[0].toUpperCase()).join(""),status);
    assert.equal(current.status,"fail");
  }
  assert.equal(row(s).status,"unknown");
});
test("Empty, unsupported or unsourced observations cannot award a pass",async()=>{
  const s=await first(),{id}=row(s);
  for(const values of [["yes"],["",""],["sure","5"],["yes","5e0"],["yes","Infinity"],["yes",5]]){
    await assert.rejects(observe(s,id,values));
  }
  for(const source of ["","  ","\u200B"])await assert.rejects(observe(s,id,["yes","5"],source));
  await assert.rejects(observe(s,"unknown",["yes","5"]));
  assert.equal(report(s).passing.length,0);
});
test("Normalized defaults and repeated ideas stay out. Exclusion is permanent for this run",async()=>{
  let s=await first({seeds:["One chair","ONE  chair!","One\u200B chair","FULL STAGE.","Dark room"],bans:["Dark ROOM?"]});
  const normalized=report(s).rows.map(r=>r.text.toLowerCase().replace(/\u200b/g,"").replace(/\s+/g," ").replace(/[.!?]+$/,""));
  assert.equal(normalized.filter(t=>t==="one chair").length,1);
  assert.equal(normalized.filter(t=>t==="full stage").length,1);
  assert.ok(report(s).rows.every(r=>!/dark room/i.test(r.text)));
  const {id}=row(s);
  await assert.rejects(append(s,{type:"block",id:report(s).ordinary.id,reason:"No"}));
  await assert.rejects(append(s,{type:"block",id,reason:""}));
  s=await observe(s,id,["yes","2"]);
  s=await append(s,{type:"block",id,reason:"Chair is on loan"});
  await assert.rejects(observe(s,id,["yes","2"]));
  s=await next(s,["DARK ROOM","ONE CHAIR","No props"]);
  assert.equal(row(s).status,"blocked");
  assert.equal(report(s).passing.length,0);
  assert.equal(row(s,"No props").status,"unknown");
  assert.ok(report(s).rows.filter(r=>r.round===2).every(r=>!/dark room|one chair/i.test(r.text)));
  assert.match(prompt(s),/Chair is on loan/);
});
test("A banned starting answer remains a comparator only, even after failure",async()=>{
  let s=await first({bans:["FULL STAGE!","night performance"],contexts:["Morning performance","Night performance."]});
  assert.ok(report(s).rows.some(r=>r.text.includes("One chair")&&r.text.includes("Morning performance")));
  s=await observe(s,report(s).ordinary.id,["no","9"]);
  s=await next(s,["Window backdrop"]);
  assert.ok(report(s).rows.filter(r=>!r.base).every(r=>!/full stage|night performance/i.test(r.text)));
  assert.equal(report(s).ordinary.status,"fail");
});
test("Varying a failed proposal preserves its parent and resets the new trial's evidence",async()=>{
  const contexts=Array.from({length:8},(_,i)=>"Test with audience "+i);
  let s=await first({baseline:"",contexts});
  const {id}=row(s);
  s=await observe(s,id,["","7"]);
  s=await next(s);
  const revisions=report(s).rows.filter(r=>r.parent===id&&r.round===2);
  assert.ok(revisions.length);
  assert.ok(revisions.every(r=>r.status==="unknown"&&r.history.length===0&&r.reason.includes("Setup minutes")));
  assert.deepEqual(report(await restore(save(s))),report(s));
});
test("Feedback carries the failed numerical measurement into the next request without copying private notes",async()=>{
  let s=await first();
  const {id}=row(s);
  s=await observe(s,id,["","8.41"],"Private notebook entry");
  assert.equal(row(s).status,"fail");
  assert.match(prompt(s),/8\.41/);
  assert.doesNotMatch(prompt(s),/Private notebook entry/);
  s=await next(s,["Use a painted backdrop"]);
  assert.ok(s.events.at(-1).notes.some(n=>n.id===id&&n.failed.some(f=>f.includes("Setup minutes"))));
  assert.ok(report(s).rows.some(r=>r.round===2&&r.parent===id));
  assert.equal(report(s).passing.length,0);
});
test("A single supplied answer is not padded. Pattern experiments still need evidence",async()=>{
  const s=await first({baseline:""});
  assert.equal(report(s).rows.length,1);
  await assert.rejects(next(s));
  for(const mode of ["process","cause","create"]){
    const result=report(await first({mode,baseline:"",seeds:[]}));
    assert.ok(result.rows.length>0&&result.rows.length<=4);
    assert.equal(new Set(result.rows.map(r=>r.family)).size,result.rows.length);
    assert.ok(result.rows.every(r=>r.status==="unknown"));
  }
});
test("Literal repairs escape regex syntax, apply limits and preserve the failed original",async()=>{
  const checks=[rule("avoids","[a+b]"),rule("contains","stage"),rule("words","2")];
  const s=await first({mode:"text",baseline:"[A+B] aaaab",seeds:[],checks});
  const {ordinary}=report(s);
  assert.equal(ordinary.status,"fail");
  await assert.rejects(observe(s,ordinary.id,["yes","",""]));
  const t=await next(s);
  assert.equal(report(t).ordinary.status,"fail");
  const fixed=report(t).passing.find(r=>r.parent===ordinary.id);
  assert.ok(fixed);
  assert.equal(fixed.text.toLowerCase(),"aaaab stage");
  assert.ok(fixed.items.every(c=>c.auto&&c.status==="pass"));
  assert.deepEqual(report(await restore(save(t))),report(t));
});
test("Normalized text matches cannot stand in for human judgment",async()=>{
  const checks=[rule("contains","short scene"),rule("words","2"),rule("review","Is the tone appropriate?")];
  const text="Ｓhort   SCENE",s=await first({mode:"text",baseline:"",seeds:[text],checks});
  const candidate=row(s,text);
  assert.deepEqual(candidate.items.map(c=>c.status),["pass","pass","unknown"]);
  assert.equal(candidate.status,"unknown");
  const t=await observe(s,candidate.id,["","","yes"],"Read against the style guide");
  assert.equal(report(t).passing.length,1);
});
test("Replay detects changed checks, ideas, observations, ordering and missing events",async()=>{
  let s=await first();
  s=await observe(s,row(s).id,["no","2"]);
  s=await next(s,["Empty room"]);
  const raw=save(s);
  assert.equal(save(await restore(raw)),raw);
  for(const mutate of [
    d=>d.rules.checks[1].target="8",d=>d.events[0].more.push("Another idea"),
    d=>d.events[1].values[0]="yes",d=>d.events[1].source="Changed note",
    d=>d.events.reverse(),d=>d.events.pop(),d=>d.version="unsupported",d=>d.result="pass"
  ]){
    const d=JSON.parse(raw); mutate(d);
    await assert.rejects(restore(JSON.stringify(d)));
  }
});
test("Input and round limits reject oversized or invalid work",async()=>{
  const many=n=>Array.from({length:n},(_,i)=>"Idea "+i);
  for(const invalid of [
    {goal:" "},{goal:"x".repeat(1801)},{mode:"unknown"},{mode:"own",seeds:[],baseline:""},
    {bans:many(13)},{seeds:many(17)},{contexts:many(9)},{checks:[]},{checks:many(7).map(x=>rule("review",x))},
    {checks:[rule("contains","Yes")]},{checks:[rule("=","Seats","NaN")]},
    {checks:[rule("review","Same"),rule("review","SAME?")]},
    {mode:"text",checks:[rule("words","0")]}
  ])await assert.rejects(start({...base,...invalid}));
  let s=await first();
  await assert.rejects(next(s,many(17)));
  for(const suggestion of many(11))s=await next(s,[suggestion]);
  assert.equal(report(s).rounds,12);
  await assert.rejects(next(s,["One too many"]));
});
test("The sixty-fifth supplied idea is rejected explicitly",async()=>{
  const group=n=>Array.from({length:16},(_,i)=>"line "+(n*16+i));
  let s=await first({mode:"text",baseline:"",seeds:group(0),checks:[rule("words","20")]});
  for(let n=1;n<4;n++)s=await next(s,group(n));
  await assert.rejects(next(s,["Another line"]),/64/);
});
