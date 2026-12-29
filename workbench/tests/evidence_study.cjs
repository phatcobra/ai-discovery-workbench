"use strict";
// Synthetic records only. These checks exercise the study protocol without a provider.
const test = require("node:test");
const assert = require("node:assert/strict");
const {createHash} = require("node:crypto");
const {start,advance,restore,serialize,order,prepare,prompt,maxRounds,entriesFor,readEntries,score,contrast,mechanism,portfolio,names} =
  require("../evidence-study.js");
const config = {
  task:"Reduce waiting time.",facts:"One service desk. Staff hours are fixed.",
  bans:["Add staff","Extend opening time"],model:"Example setting, no model used",
  instructions:"Keep the explanation brief.",
  metrics:[{name:"Wait minutes",op:"<",target:"5"},{name:"Errors",op:"=",target:"0"}],
  full:true,feedback:false,count:2
};
const arms = ["normal","vs","ban","both"];
const {againstUsual}=require("../evidence-study.js");
const {compare}=require("../evidence-core.js");
const usual={name:"Old plan",source:"private reference source",measures:[
  {value:"4.125",prefer:"lower",minimum:"0.125"},{value:"0",prefer:"limit",minimum:"0"}
]};
test("compare to measured results exactly, with a fixed minimum and a separate failure gate",()=>{
  const classify=(v,s="log")=>compare(config.metrics,usual,v,s).status;
  assert.equal(classify(["4.00000000000000000001","0"]),"small");
  assert.equal(classify(["4","0"]),"improved");
  assert.equal(classify(["4.12500","0"]),"tie");
  assert.equal(classify(["4.126","0"]),"worse");
  assert.equal(classify(["1","1"]),"fail");
  assert.equal(classify(["1",""]),"missing");
  assert.equal(classify(["1","0"]," "),"missing");
  assert.equal(classify(["5",""]),"fail");
  const ms=[config.metrics[0],{name:"Served",op:">",target:"0"}];
  const ref={...usual,measures:[usual.measures[0],{value:"7",prefer:"higher",minimum:"1"}]};
  assert.equal(compare(ms,ref,["4","6"],"log").status,"tradeoff");
  assert.equal(compare(ms,ref,["4.125","8"],"log").status,"improved");
  ref.measures[1].value="0";
  assert.equal(compare(ms,ref,["4.125","0.5"],"log").status,"fix");
  assert.equal(compare(ms,ref,["4.2","2"],"log").status,"tradeoff");
});
test("usual measurements must be real decimal inputs with a source and a coherent priority",()=>{
  for(const mutate of [u=>u.source="\u200B",u=>u.name="-",u=>u.measures.pop(),u=>u.measures[0].value="",
    u=>u.measures[1].prefer="higher",u=>u.measures[0].minimum="-1",u=>u.measures[0].prefer="auto",
    u=>u.measures[0]={prefer:"limit",minimum:"0",value:"3"}]){
    const reference=structuredClone(usual);mutate(reference);
    assert.throws(()=>prepare({...config,reference}))
  }
});
test("reference data stays local, replay checks the rules and later evidence cannot change a previous view",async()=>{
  let s=await start({...config,reference:usual});
  assert.notEqual(s.lock,(await start(config)).lock);
  for(const arm of arms){
    const request=prompt(s,arm);
    assert.match(request,/lower is better/);
    assert.doesNotMatch(request,/Old plan|4\.125|private reference source/)
  }
  const entries=measured(s);
  entries[0].family="  OLD PLAN ";
  entries[1].excluded=true;
  entries[2].family="method 3";
  entries[4].excluded=null;
  entries[5].source="";
  entries[6].values=["4.1","0"];
  entries[7].values=["2","1"];
  s=await advance(s,entries);
  const first=againstUsual(s);
  assert.deepEqual(first.gains,["method 3"]);
  assert.equal(first.current[0].same,true);
  assert.equal(first.current[0].gain,false);
  const again=structuredClone(entries);
  for(const x of again)x.id=x.id.replace(/^r1/,"r2");
  again[3].values=["8","0"];
  s=await advance(s,again);
  assert.deepEqual(againstUsual(s).mixed,["method 3"]);
  assert.deepEqual(againstUsual(s,1),first);
  assert.deepEqual(againstUsual(await restore(serialize(s))),againstUsual(s));
  const changed=JSON.parse(serialize(s));
  changed.rules.reference.measures[0].minimum="0.50";
  await assert.rejects(restore(JSON.stringify(changed)),/Changed rules/);
  const next=structuredClone(again);
  for(const x of next)x.id=x.id.replace(/^r2/,"r3");
  next[2].excluded=true;
  s=await advance(s,next);
  assert.deepEqual(againstUsual(s).gains,[]);
  assert.deepEqual(againstUsual(s,1),first);
});
const digest = d=>createHash("sha256").update(JSON.stringify(d),"utf8").digest("hex");
function suggestions(s) {
  return Object.fromEntries(s.rules.arms.map(arm=>[arm,
    Array.from({length:s.rules.count},(_,i)=>"Synthetic proposal "+arm+"-"+i)]));
}
function measured(s) {
  const rows = entriesFor(s,suggestions(s));
  return rows.map((r,i)=>({...r,excluded:false,source:"Fixture observation "+i,family:"method "+i,values:["3","0"]}));
}
async function twoRounds(feedback) {
  const initial = await start({...config,feedback});
  const entries = measured(initial);
  for (let i=0; i<entries.length; i+=2) entries[i].values = [String(12+i),"0"];
  const first = await advance(initial,entries);
  const more = measured(first);
  more[1].values = ["0","2"];
  return advance(first,more);
}

test("four prompts share the task and differ only in the two requested manipulations",async()=>{
  const s = await start(config);
  assert.deepEqual(s.rules.arms,arms);
  const base = prompt(s,"normal"), vs = prompt(s,"vs"), ban = prompt(s,"ban"), both = prompt(s,"both");
  for (const arm of arms) {
    const text = prompt(s,arm);
    assert.ok(text.startsWith(base));
    for (const field of [config.task,config.facts,config.instructions,"Wait minutes < 5","Errors = 0","Give 2"])
      assert.ok(text.includes(field));
    assert.equal(text.includes("0 < p < 0.10"),arm==="vs"||arm==="both");
    for (const term of config.bans) assert.equal(text.includes(term),arm==="ban"||arm==="both");
  }
  assert.equal(both,ban+vs.slice(base.length));
  const short = await start({...config,full:false,count:1});
  assert.deepEqual(short.rules.arms,["normal","both"]);
  assert.throws(()=>prompt(short,"vs"));
  assert.match(prompt(short,"both"),/Give 1 materially distinct/);
});

test("frozen source settings, comparison design and threshold edits change the lock",async()=>{
  const raw=structuredClone(config), s=await start(raw);
  assert.equal(s.lock,digest(s.rules));
  raw.bans[0]="Different";raw.metrics[0].target="7";
  assert.deepEqual(s.rules.bans,config.bans);
  assert.deepEqual(s.rules.metrics,config.metrics);
  assert.throws(()=>{s.rules.metrics[0].target="9";},TypeError);
  for (const patch of [{model:"another"},{facts:"different"},{task:"new task"},{instructions:""},
      {bans:raw.bans},{metrics:raw.metrics},{count:1},{feedback:true},{full:false}])
    assert.notEqual((await start({...config,...patch})).lock,s.lock);
  for (const patch of [{bans:[]},{bans:["Wait here","WAIT   here"]},{bans:Array(6).fill("term")},
      {task:" "},{facts:""},{model:""},{metrics:[]},{count:0},{count:6},{count:"2"},{feedback:1},{full:null}])
    assert.throws(()=>prepare({...config,...patch}));
});

test("the matched plan has exactly the requested slots and preserves assignment under shuffled review",async()=>{
  const s=await start(config), answers=suggestions(s), entries=measured(s);
  const indexes=order(entries.length);
  assert.deepEqual([...indexes].sort((a,b)=>a-b),[0,1,2,3,4,5,6,7]);
  assert.deepEqual(readEntries(s,entries),entries);
  assert.throws(()=>entriesFor(s,{...answers,vs:["Only one"]}));
  assert.throws(()=>entriesFor(s,{...answers,extra:["unexpected"]}));
  assert.throws(()=>entriesFor(s,{...answers,both:["Proposal",false]}));
  await assert.rejects(advance(s,entries.slice(1)));
  await assert.rejects(advance(s,[...entries].reverse()));
  for (const key of ["arm","id","excluded","values"]) {
    const edited=structuredClone(entries);
    edited[0][key]="wrong";
    await assert.rejects(advance(s,edited));
  }
  const after=await advance(s,entries);
  await assert.rejects(advance(after,entries)); // Prior-round slot IDs cannot be reused.
  assert.equal(entriesFor(after,answers)[0].id,"r2-normal-1");
  assert.equal(after.rounds[0].score.covered,true);
});

test("unmeasured proposals and empty slots stay unknown, and empty slots cannot receive observations",async()=>{
  const s=await start(config), answers=suggestions(s);
  answers.normal=["-","  "];
  const entries=entriesFor(s,answers);
  entries[2].values=["1","0"]; // No source.
  const round=(await advance(s,entries)).rounds[0];
  assert.equal(round.score.covered,false);
  assert.ok(round.score.rows.every(r=>r.status==="missing"&&!r.eligible));
  assert.deepEqual(round.score.groups.map(g=>g.supplied),[0,2,2,2]);
  assert.ok(round.score.groups.every(g=>g.total===2&&g.pass===0&&g.fail===0&&g.missing===2));
  for (const patch of [{family:"claim"},{source:"unsupported"},{excluded:true},{values:["1","0"]}]) {
    const edited=structuredClone(entries);
    Object.assign(edited[0],patch);
    await assert.rejects(advance(s,edited),/missing idea/);
  }
});

test("measurement outcomes and diversity differ. Shared labels only earn credit once per arm",async()=>{
  const s=await start(config), entries=measured(s);
  ["Same", "Default", " same ", "Unseen", "Unseen", "New", "NEW", "New"]
    .forEach((name,i)=>{entries[i].family=name;});
  entries[1].excluded=true;
  entries[5].values=["5",""];
  const result=score(s.rules,entries);
  assert.deepEqual(result.groups.map(g=>g.pass),[2,2,1,2]);
  assert.deepEqual(result.groups.map(g=>g.eligiblePass),[1,2,1,2]);
  assert.deepEqual(result.groups.map(g=>g.novel),[[],["unseen"],["unseen"],["new"]]);
  assert.deepEqual(result.groups.map(g=>g.shared),[["same"],["same","unseen"],["unseen"],[]]);
  assert.equal(result.rows[5].status,"fail");
  assert.equal(result.rows[5].checks[1].status,"missing");
});

test("contradictory labels and conflicting default flags withhold credit without changing measured pass counts",async()=>{
  const s=await start(config), entries=measured(s);
  entries[0].idea="Use a token";
  entries[2].idea="  ＵＳＥ   A TOKEN  ";
  entries[1].family=entries[5].family="Queue";
  entries[5].excluded=true;
  const summary=(await advance(s,entries)).rounds[0].score;
  assert.equal(summary.covered,false);
  assert.match(summary.warnings.join(" "),/Identical proposals/);
  assert.match(summary.warnings.join(" "),/Conflicting exclusion/);
  assert.ok(summary.rows.every(r=>r.status==="pass"));
  for (const i of [0,1,2,5]) assert.equal(summary.rows[i].eligible,false);
  assert.equal(summary.rows[3].eligible,true);
});

test("invisible characters and a second name cannot hide a conflicting exclusion",async()=>{
  const s=await start(config), entries=measured(s);
  Object.assign(entries[0],{idea:"Same queue",family:"A",excluded:true});
  Object.assign(entries[1],{idea:"Sam\u200Be queue",family:"B"});
  Object.assign(entries[2],{idea:"Another queue",family:"Ａ"});
  const scored=(await advance(s,entries)).rounds[0].score;
  assert.equal(scored.covered,false);
  assert.deepEqual(scored.rows.slice(0,3).map(row=>row.eligible),[false,false,false]);
  assert.equal(scored.rows[3].eligible,true);
  assert.equal(scored.groups[0].pass,2);
  assert.equal(scored.groups[0].families.length,0);
});

test("fresh repeats reuse identical prompts and never receive the previous observations",async()=>{
  const s=await twoRounds(false);
  for (const arm of arms) {
    const initial=s.rounds[0].prompts[arm];
    assert.equal(s.rounds[1].prompts[arm],initial);
    assert.equal(prompt(s,arm),initial);
    assert.doesNotMatch(initial,/Synthetic proposal|Fixture observation/);
  }
});

test("adaptive prompts include only the arm's own prior measured failures, never unknown values or passes",async()=>{
  const s=await twoRounds(true);
  for (const [i,arm] of arms.entries()) {
    const next=s.rounds[1].prompts[arm];
    assert.ok(next.includes("Wait minutes measured "+(12+i*2)));
    assert.ok(next.includes("Synthetic proposal "+arm+"-0"));
    assert.doesNotMatch(next,/Errors measured|Fixture observation|method [0-9]/);
    for (const other of arms) {
      if (other!==arm) assert.ok(!next.includes("Synthetic proposal "+other+"-0"));
      assert.ok(!next.includes("Synthetic proposal "+other+"-1"));
    }
    assert.equal(prompt(s,arm).includes("Errors measured 2"),arm==="normal");
  }
  const initial=await start({...config,feedback:true}), rows=measured(initial);
  rows[0].values=["10","4"];rows[0].source="";
  const noSource=await advance(initial,rows);
  assert.doesNotMatch(prompt(noSource,"normal"),/Synthetic proposal|Wait minutes measured/);
});

test("log replay rescores from immutable observations, rejects changed labels and catches chain edits",async()=>{
  const s=await twoRounds(true);
  assert.deepEqual(await restore(serialize(s)),s);
  let previous=s.lock;
  for (const {hash,...round} of s.rounds) {
    assert.equal(round.previous,previous);
    assert.equal(hash,digest(round));
    assert.deepEqual(round.score,score(s.rules,round.entries));
    previous=hash;
  }
  assert.throws(()=>{s.rounds[0].entries[0].values[0]="0";},TypeError);
  assert.throws(()=>{s.rounds[0].score.rows[0].status="pass";},TypeError);
  const raw=JSON.parse(serialize(s));
  assert.ok(raw.rounds.every(r=>!Object.hasOwn(r,"score")&&!Object.hasOwn(r,"prompts")));
  for (const edit of [
    a=>{a.rules.model="unrecorded model";},
    a=>{a.rounds[0].entries[0].source="new";},
    a=>{a.rounds[1].entries[1].family="changed";},
    a=>{a.rounds[0].entries[0].values[0]="1";},
    a=>{a.rounds[1].entries[0].idea="substituted";},
    a=>{a.rounds[1].hash=a.rounds[0].hash;},
    a=>a.rounds.reverse()
  ]) {
    const copy=structuredClone(raw);edit(copy);
    await assert.rejects(restore(JSON.stringify(copy)));
  }
});

test("round cap enforced before appending and on replay",async()=>{
  let s=await start(config);
  for (let i=0;i<maxRounds;i++) s=await advance(s,measured(s));
  await assert.rejects(advance(s,measured(s)));
  const raw=JSON.parse(serialize(s));raw.rounds.push(raw.rounds[0]);
  await assert.rejects(restore(JSON.stringify(raw)));
});

test("paired yield flags a cost in passing ideas and omits incomplete comparisons visibly",async()=>{
  let s=await start({...config,full:false,count:3});
  for(const cost of [false,true,null]){
    const rows=measured(s);
    for(const r of rows.slice(0,3))r.family="A";
    rows[3].family="A";rows[4].family="B";rows[5].family="B";
    if(cost)rows[5].values=["6","0"];
    if(cost===null)rows[5].source="";
    s=await advance(s,rows);
  }
  assert.deepEqual(contrast(s),{included:2,skipped:1,warnings:[],rows:[{arm:"both",up:1,cost:1,pairs:[
    {index:1,passed:0,different:1,added:1,lost:0},{index:2,passed:-1,different:1,added:1,lost:0}
  ]}]});
});

test("v2 keeps the proposal text, strips list labels and trailing estimates only for review",async()=>{
  for(const item of ["1. Dispatch 3 buses p=.07","2) Dispatch 3 buses (p=0.03)",
      "(1) Dispatch 3 buses [p: 4%]","- Dispatch 3 buses | p=unknown","• Dispatch 3 buses — p = 0.08.",
      "Dispatch 3 buses [ p = 7 % ]","Dispatch 3 buses, (p=.03)"])
    assert.equal(mechanism(item),"Dispatch 3 buses");
  assert.equal(mechanism("3.14 hours. Set p=0.1 before departure."),"3.14 hours. Set p=0.1 before departure.");
  const s=await start(config);
  assert.equal(s.rules.schema,"idea-comparison-2");
  const rows=measured(s);
  rows[0].idea="Dispatch 3 buses.";
  rows[2].idea="1) Dispatch 3 buses (p=0.04)";
  rows[3].idea="Dispatch 4 buses p=.05";
  const result=await advance(s,rows),t=result.rounds[0];
  assert.equal(t.entries[2].idea,rows[2].idea);
  assert.deepEqual(t.score.rows.slice(0,4).map(r=>r.eligible),[false,true,false,true]);
  assert.equal(t.score.covered,false);
  assert.ok(t.score.rows.every(r=>r.status==="pass"));
  assert.match(t.score.warnings.join(" "),/Identical proposals/);
  assert.deepEqual(await restore(serialize(result)),result);
});

test("an unchecked decision or exact banned approach cannot earn a method credit",async()=>{
  const s=await start(config), rows=measured(s);
  assert.ok(entriesFor(s,suggestions(s)).every(e=>e.excluded===null));
  rows[0].excluded=null;
  rows[1].idea="2. Ａdd staff. p=.04";
  rows[2].family="Extend opening time";
  const result=await advance(s,rows);
  const t=result.rounds[0];
  assert.equal(t.score.covered,false);
  assert.ok(t.score.rows.every(r=>r.status==="pass"));
  assert.deepEqual(t.score.rows.slice(0,4).map(r=>r.eligible),[false,false,false,true]);
  assert.deepEqual(t.score.rows.slice(0,4).map(r=>r.bannedMatch),[false,true,true,false]);
  assert.equal(t.score.rows[0].excluded,null);
  assert.equal(contrast(result).included,0);
  assert.equal(portfolio(result).methods.length,5);
  assert.match(t.score.warnings.join(" "),/unreviewed/);
  assert.match(t.score.warnings.join(" "),/exact match/);
  assert.deepEqual(await restore(serialize(result)),result);
  rows[0].excluded=false;
  rows[1].excluded=rows[2].excluded=true;
  const corrected=await advance(s,rows);
  assert.equal(corrected.rounds[0].score.covered,true);
  assert.deepEqual(corrected.rounds[0].score.groups.map(g=>g.eligiblePass),[1,1,2,2]);
  assert.deepEqual(portfolio(corrected).blocked,["extend opening time","method 1"]);
});

test("portfolio groups passes across arms, preserves provenance and counts counterexamples and missing evidence",async()=>{
  const initial=await start({...config,full:false}), a=measured(initial);
  assert.deepEqual(portfolio(initial).methods,[]);
  a[0].family="Dispatch";
  a[0].idea="Dispatch three buses";
  a[2].family=" ＤISPATCH ";
  a[2].idea="1) Dispatch three buses p=unknown";
  a[3].excluded=true;
  const first=await advance(initial,a);
  const b=measured(first);
  b[0].family=b[2].family="dispatch";
  b[0].values=["88","0"];
  b[2].source="";
  b[3].excluded=true;
  const second=await advance(first,b);
  const merged=portfolio(second);
  assert.equal(merged.legacy,false);
  assert.deepEqual(merged.methods.map(m=>m.family),["dispatch","method 1"]);
  const [dispatched,repeated]=merged.methods;
  assert.deepEqual(dispatched.arms,["normal","both"]);
  assert.deepEqual(dispatched.rounds,[1]);
  assert.deepEqual([dispatched.passCount,dispatched.failCount,dispatched.missingCount],[2,1,1]);
  assert.equal(dispatched.entries[1].idea,a[2].idea);
  assert.equal(dispatched.entries[1].mechanism,"Dispatch three buses");
  assert.deepEqual(dispatched.entries[1].values,a[2].values);
  assert.equal(dispatched.entries[1].source,a[2].source);
  assert.deepEqual(repeated.rounds,[1,2]);
  assert.equal(repeated.entries[1].round,2);
  assert.deepEqual(portfolio(second,1),portfolio(first));
  for(const invalid of [0,1.5,3,"2"])assert.throws(()=>portfolio(second,invalid));
  assert.throws(()=>{dispatched.entries[0].round=99;},TypeError);
});

test("cross-round label and exclusion conflicts suppress affected comparisons and methods only",async()=>{
  const initial=await start({...config,full:false}),a=measured(initial);
  a[0].idea="Reduce queue time";
  const first=await advance(initial,a),b=measured(first);
  b[0].idea="1. Reduce queue time p=.06";
  b[0].family="Renamed";
  b[1].excluded=true;
  const second=await advance(first,b);
  assert.ok(second.rounds.every(r=>r.score.covered));
  const p=portfolio(second);
  assert.deepEqual(p.conflicts,["method 0","method 1","renamed"]);
  assert.deepEqual(p.methods.map(m=>m.family),["method 2","method 3"]);
  assert.equal(contrast(second).included,0);
  assert.equal(contrast(second).skipped,2);
  assert.match(contrast(second).warnings.join(" "),/Conflicting exclusion/);
  assert.equal(portfolio(second,1).methods.length,4);
  const c=measured(second).map((e,i)=>({...e,idea:"Unrelated "+i,family:"New family "+i}));
  const third=await advance(second,c);
  assert.equal(contrast(third).included,1);
  assert.equal(contrast(third).rows[0].pairs[0].index,3);
  assert.deepEqual(portfolio(await restore(serialize(third))),portfolio(third));
});

test("custom treatment prefixes only its own prompt, changes the lock, and never activates the other factors",async()=>{
  const raw={...config,instructions:"",full:false,treatment:"Use a process diagram."};
  const s=await start(raw);
  assert.deepEqual(s.rules.arms,["normal","custom"]);
  assert.equal(names.custom,"Your prompt");
  assert.equal(prompt(s,"custom"),raw.treatment+"\n"+prompt(s,"normal"));
  assert.ok(!prompt(s,"normal").includes(raw.treatment));
  assert.doesNotMatch(prompt(s,"custom"),/verbalized sampling|Avoid |0 < p/);
  assert.throws(()=>prompt(s,"both"));
  for(const patch of [{treatment:" "},{treatment:"\u200b"},{treatment:"a".repeat(30001)},{treatment:null},
      {full:true},{instructions:"A shared instruction."}])assert.throws(()=>prepare({...raw,...patch}));
  assert.notEqual((await start({...raw,treatment:"Changed"})).lock,s.lock);
  const t=await advance(s,measured(s));
  assert.equal(contrast(t).rows[0].arm,"custom");
  assert.deepEqual(await restore(serialize(t)),t);
});

test("an explicit exclusion without a family cannot be evaded by naming another copy",async()=>{
  let s=await start({...config,full:false});
  const a=measured(s);
  Object.assign(a[0],{idea:"Reuse a token",excluded:true,family:""});
  s=await advance(s,a);
  const b=measured(s);
  Object.assign(b[2],{idea:"1. Reuse a token p=.03",excluded:false,family:"Reuse"});
  s=await advance(s,b);
  assert.deepEqual(portfolio(s).conflicts,["reuse"]);
  assert.ok(portfolio(s).methods.every(m=>m.family!=="reuse"));
  assert.equal(contrast(s).included,0);
});

test("a fixed pre-v2 adaptive transcript retains its scores and chain but cannot supply new parents",async()=>{
  // Captured with the unmodified v1 evaluator from synthetic, local entries.
  const fixture={
    schema:"idea-comparison-1",
    rules:{schema:"idea-comparison-1",task:"Test v1",facts:"Synthetic",bans:["Queue"],
      metrics:[{name:"Delay",op:"<",target:"1"}],model:"Fixture",instructions:"",count:1,
      full:false,feedback:true,arms:["normal","both"]},
    lock:"02df4bfc6e7e017139a169be5072ffe0ea93ffd86315d6cd74573315e3bb43d6",
    rounds:[
      {entries:[
        {id:"r1-normal-1",arm:"normal",idea:"Queue",family:"queue",excluded:false,source:"fixture",values:["0"]},
        {id:"r1-both-1",arm:"both",idea:"1. Queue p=.07",family:"other",excluded:false,source:"fixture",values:["1"]}],
        hash:"dcb4fb303695c8738d453a5d71cad74564576c5c8c80afb64547587348427ea6"},
      {entries:[
        {id:"r2-normal-1",arm:"normal",idea:"Queue",family:"queue",excluded:false,source:"fixture",values:["1"]},
        {id:"r2-both-1",arm:"both",idea:"1. Queue p=.07",family:"other",excluded:false,source:"fixture",values:["2"]}],
        hash:"7d9c6b0805da8f197822c3b2d779fb7689bd2720aa66be073fc5b1693d08444d"}
    ]
  };
  const s=await restore(JSON.stringify(fixture));
  assert.deepEqual(JSON.parse(serialize(s)),fixture);
  assert.equal(s.rounds[0].score.rows[0].eligible,true);
  assert.deepEqual(contrast(s),{included:2,skipped:0,rows:[{arm:"both",pairs:[
    {index:1,passed:-1,different:-1,added:0,lost:1},{index:2,passed:0,different:0,added:0,lost:0}
  ],up:0,cost:0}]});
  assert.equal(portfolio(s).legacy,true);
  assert.deepEqual(portfolio(s).methods,[]);
  await assert.rejects(advance(s,measured(s)),/read-only/);
  const changed=structuredClone(fixture);changed.rounds[0].entries[0].source="changed";
  await assert.rejects(restore(JSON.stringify(changed)));
  fixture.schema="idea-comparison-2";
  await assert.rejects(restore(JSON.stringify(fixture)));
});
