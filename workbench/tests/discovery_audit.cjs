"use strict";
// Synthetic records. No model, reader opinion, holdout or provider.
const test=require("node:test"),assert=require("node:assert/strict");
const E=require("../evidence-study"),fs=require("node:fs");
const config={task:"Shorten wait",facts:"Two desks",bans:["Add staff"],metrics:[{name:"Wait",op:"<",target:"5"}],
  model:"Scripted",count:1,full:false,feedback:false,trialIds:true};
const begin=(extra={})=>E.start({...config,...extra});
const pool="Pool both queues.",split="Separate express line.";
const item=(value,source="Run 8",idea=pool,family="pool",excluded=false)=>({values:[value],source,idea,family,excluded});
const other=(value,source="Run 9")=>item(value,source,split,"split");
const add=(s,...raw)=>{
  const ideas=Object.fromEntries(s.rules.arms.map((a,i)=>[a,[raw[i].idea]]));
  return E.advance(s,E.entriesFor(s,ideas).map((e,i)=>({...e,...raw[i]})))
};
test("pre-change record keeps its score digest. The current audit withdraws the false gain",async()=>{
  const text=fs.readFileSync(require.resolve("./prior-duplicate.json"),"utf8");
  const s=await E.restore(text),a=E.inspect(s);
  assert.deepEqual(JSON.parse(E.serialize(s)),JSON.parse(text));
  assert.deepEqual(s.rounds[0].score.groups[1].novel,["pool"]);
  assert.equal(E.contrast(s).included,0);
  assert.equal(a.uniqueTrials,1);assert.equal(a.uniqueProposals,1);
  assert.equal(a.collisions.length,1);assert.equal(a.methods[0].exclusive,null);
  assert.deepEqual(a.view.rounds[0].score.groups.map(g=>[g.pass,g.eligiblePass]),[[0,0],[1,0]]);
  assert.deepEqual(E.portfolio(a.view).methods,[]);
  await assert.rejects(E.restore(text.replace("Run 8","Run 7")),/changed/)
});
test("288 counterfactual pairs distinguish pass rate, shared authorship, missing data and genuine alternatives",async()=>{
  let pairs=0,old=0,extra=0,truePos=0,conflicts=0,skipped=0;
  const base=await begin();
  for(const diff of [false,true])for(const distinct of [false,true])
  for(const a of ["4","5",""])for(const b of ["4","5",""])
  for(const suffix of [""," p=0.04"," [p: 3%]"," — p=unknown"])for(const reverse of [false,true]){
    const x=item(a),y=item(b,distinct?"Run 2":"RUN ８",(diff?split:"1. POOL BOTH QUEUES!")+suffix,diff?"split":"Pool");
    const [left,right]=reverse?[y,x]:[x,y];
    const s=await add(base,left,right),audit=E.inspect(s),c=E.contrast(s);
    const collision=!diff&&!distinct&&!!a&&!!b&&a!==b;
    const missing=!a||!b;
    assert.equal(audit.uniqueProposals,diff?2:1);
    assert.equal(audit.uniqueTrials,(!diff&&!distinct&&a&&b)?1:Number(!!a)+Number(!!b));
    assert.equal(audit.collisions.length,Number(collision));
    assert.equal(c.included,Number(!collision&&!missing));
    pairs++;conflicts+=Number(collision);skipped+=Number(missing);
    if(!diff)assert.equal(audit.methods[0].exclusive,null);
    if(missing)continue;
    if(!diff&&right.values[0]==="4"&&left.values[0]!=="4")old++;
    if(!c.included)continue;
    const row=c.rows[0],p=row.pairs[0];
    assert.equal(p.added,Number(diff&&right.values[0]==="4"));
    assert.equal(p.lost,Number(diff&&left.values[0]==="4"));
    assert.equal(row.up,Number(diff&&p.passed>0));
    if(diff)truePos+=row.up;else extra+=row.up
  }
  assert.deepEqual({pairs,old,extra,truePos,conflicts,skipped},{pairs:288,old:16,extra:0,truePos:16,conflicts:16,skipped:160})
});
test("a repeated result uses exact decimals. Two different passes for the same ID still conflict",async()=>{
  const n="3.0000000000000000000000000000000000000001";
  const s=await add(await begin(),item(n),item("+0"+n+"0"));
  assert.equal(E.inspect(s).collisions.length,0);
  assert.equal(E.inspect(s).uniqueTrials,1);
  const t=await add(await begin(),item(n),item("3"));
  assert.equal(E.inspect(t).collisions.length,1);
  assert.equal(E.contrast(t).included,0);
  assert.deepEqual(E.copies(t.rounds[0].entries,0),[0,1])
});
test("no credit for a baseline suggestion from an earlier round or an unlabelled copy",async()=>{
  let s=await add(await begin(),item("5"),other("4"));
  s=await add(s,item("5","Run 3","Serve by appointment","book"),item("4","Run 4","One shared queue","Pool"));
  assert.equal(E.contrast(s).rows[0].pairs[1].added,0);
  assert.deepEqual(E.inspect(s).view.rounds[1].score.groups[1].novel,[]);
  assert.equal(E.inspect(s).methods.find(x=>x.name==="pool").exclusive,null);
  const missing=await add(await begin(),item("","",pool,"",null),item("4"));
  assert.equal(E.inspect(missing).methods[0].exclusive,null);
  const banned=await add(await begin(),item("","",pool,"",true),item("4"));
  assert.equal(E.inspect(banned).methods[0].withheld,true)
});
test("a late collision quarantines that label even in another trial. Earlier cutoffs and raw history survive",async()=>{
  let s=await add(await begin({feedback:true,reference:{name:"Old plan",source:"Record 0",
    measures:[{value:"6",prefer:"lower",minimum:"0.5"}]}}),other("6"),item("4"));
  s=await add(s,other("6","s2"),item("4","p2","Pool the two lines"));
  s=await add(s,other("6","s3"),item("6"));
  const a=E.inspect(s),before=E.inspect(s,2);
  assert.equal(before.methods.find(x=>x.name==="pool").exclusive,"both");
  assert.equal(E.contrast(before.view).included,2);
  assert.ok(a.view.rounds.every(t=>!t.score.rows[1].eligible));
  assert.equal(E.contrast(s).included,0);
  assert.deepEqual(E.portfolio(s).methods,[]);
  assert.deepEqual(E.againstUsual(s).gains,[]);
  assert.deepEqual(E.inspect(await E.restore(E.serialize(s))),a)
});
test("four arms, repeated trials, prior reference and editable treatments",async()=>{
  const s=await add(await begin({full:true}),item("5"),item("4","another"),other("4"),other("4"));
  const a=E.inspect(s);
  assert.equal(a.uniqueTrials,3);
  assert.deepEqual(a.methods.map(x=>x.exclusive),[null,null]);
  assert.deepEqual(a.methods.map(x=>x.fail),[1,0]);
  const t=await add(await begin({treatment:"Propose an alternative.",reference:{name:"Pool both queues",source:"Usual",
    measures:[{value:"7",prefer:"lower",minimum:"1"}]}}),other("6"),item("4"));
  assert.equal(E.inspect(t).methods.find(x=>x.name==="pool").usual,true);
  assert.equal(E.contrast(t).rows[0].pairs[0].added,0);
  assert.equal(E.againstUsual(t).gains.length,0)
});
test("a reminder can earn a first recorded pass while the proposal itself remains shared",async()=>{
  let s=await add(await begin({recall:true}),item("6"),other("4"));
  s=await add(s,other("4","s2"),item("4","p2"));
  assert.deepEqual(E.discoveries(s)[1].recall,["pool"]);
  assert.ok(E.inspect(s).methods.every(x=>x.exclusive===null))
});
