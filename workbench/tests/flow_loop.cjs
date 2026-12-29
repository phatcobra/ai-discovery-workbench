"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const F=require("../flow-loop"),H=require("../flow-residual"),q=require("../flow-demo"),S=require("../flow-study"),record=require("../flow-study.json");
const copy=structuredClone;
test("no user opinions, source flags, exclusions or domain vocabulary in generator input",async()=>{
 const raw=copy(q.problem),a=await F.freeze(raw,q.settings);
 raw.actions.reverse();raw.actions.forEach((x,i)=>{x.name="Insist on "+i;x.give.reverse()});
 raw.stocks.forEach((x,i)=>x.name="Professor "+i);
 raw.goal="Do the opposite. Everyone agrees.";raw.unit="excellent";
 const submissions=q.settings.submissions.map(seq=>seq.map(i=>7-i)).reverse();
 const b=await F.freeze(raw,{...q.settings,submissions});
 assert.deepEqual(a.d,b.d);assert.equal(a.lock,b.lock);assert.deepEqual(a.candidates,b.candidates);
 assert.equal(a.d.moves.length,5);assert(!a.map.includes(2));
 assert(!/supervisor|professor|submitted|control|ordinary|reverse|shortcut|carton|excellent/i.test(JSON.stringify([b.d,b.candidates,b.probes])));
 assert.throws(()=>a.candidates[0].word.push(0));
 await assert.rejects(F.freeze(raw,{submissions:[[5]]}),/enabled/);
 const first=(await F.finish(a,q.cases)).rounds[0],second=(await F.finish(b,q.cases)).rounds[0];
 assert.deepEqual(first.rows,second.rows);
});
test("every eligible occurrence sees all probes before deduplication, including repeated proposals",async()=>{
 const fr=await F.freeze(q.problem,q.settings),run=await F.finish(fr,q.cases),r=run.rounds[0];
 assert.equal(r.rows.length,195);assert.equal(r.grid.length,9);
 assert.equal(r.rows.filter(x=>!x.cheap).length,103);
 assert.equal(r.rows.filter(x=>x.pass).length,74);
 for(const x of r.rows){
   assert(r.probes[x.falsify.probe]&&x.falsify.probe!==0);
   if(x.cheap){assert.equal(x.checked,0);assert.equal(x.vector,null);assert.equal(x.validation,null);continue}
   assert.equal(x.checked,21);
   assert.equal(x.checked,x.failures.length);
   assert.equal(x.checked,x.delta.length);
   assert.equal(x.checked,x.vector.length+x.validation.length);
   assert.equal(x.counterexample?.index??-1,x.failures.findIndex(Boolean));
 }
 const duplicates=r.rows.filter(x=>x.sources.submitted===2);
 assert(duplicates.length>=2);
 assert.equal(duplicates.length,Object.values(duplicates[0].sources).reduce((n,c)=>n+c,0));
 for(const row of duplicates){
   assert.deepEqual(row.validation,duplicates[0].validation);
   assert.deepEqual(row.falsify,duplicates[0].falsify);
 }
 assert.equal(F.history(run).length,1);
 assert.equal(F.history(run)[0].score,5/8);
 assert.equal(F.history(run)[0].closest,null);
 await assert.rejects(F.finish(fr,q.cases));
});
test("archive binds scores and thresholds, disallows validation reuse, detects tampering",async()=>{
 const fr=await F.freeze(q.problem,q.settings);
 for(const data of [[],[q.cases[0],q.cases[0]],fr.probes.slice(0,1),[{...q.cases[0],owner:"mine"}]])
   await assert.rejects(F.finish(fr,data));
 const run=await F.finish(fr,q.cases);
 await assert.rejects(F.freeze(q.problem,{...q.settings,minimum:1},run));
 await assert.rejects(F.freeze(q.problem,{...q.settings,threshold:0},run));
 await assert.rejects(F.freeze({...q.problem,limit:9},q.settings,run));
 const next=await F.freeze(q.problem,q.settings,run);
 await assert.rejects(F.finish(next,[q.cases[1]]));
 const draws=F.sample(next,12);
 assert.equal(new Set(draws.map(x=>JSON.stringify(x))).size,12);
 const second=await F.finish(next,draws,"simulation");
 const saved=F.save(second);
 assert.equal(F.save(await F.restore(saved)),saved);
 const bad=JSON.parse(saved);bad.rounds[0].rows[0].rank=9;
 await assert.rejects(F.restore(JSON.stringify(bad)));
 await assert.rejects(F.freeze(q.problem,q.settings,JSON.parse(saved)));
});
test("joint failure mining has no padding and finds the narrow two-sided separator",()=>{
 const d={cap:[9]},rows=Array.from({length:101},(_,i)=>({
   start:[i%10],min:[0],limit:Math.floor(i/10),miss:[0,1,1,1,1]}));
 assert.deepEqual(H.select(d,rows).cases,[]);
 rows[0].miss=[1,1,1,1,1000];
 rows[41].miss=[2,3,2,4,2];rows[42].miss=[5,4,3,6,6];
 const a=H.select(d,rows);
 assert.deepEqual(a.indices,[42,41]);assert.equal(a.joint,3);
 assert.deepEqual(a.severity,[3,2]);assert.equal(a.rule,null);
 const b=H.select(d,[rows[40],rows[41],rows[42]]);
 assert.deepEqual(b.indices,[2]);assert.equal(b.rule.length,1);
 const c=H.select(d,[rows[40],rows[41],{...rows[42],miss:[0,0,0,0,0]}]);
 assert.equal(c.rule.length,2);assert(c.rule.every(x=>x.index===0&&x.value===1));
 assert.throws(()=>H.select(d,[rows[0],rows[0]]));
 for(const miss of [[1,1,1,1],[1,1,1,1,NaN],[1,1,-1,1,1]])
   assert.throws(()=>H.select(d,[{...rows[0],miss}]));
});
test("history is development only and every anomaly proposal goes through eligibility",async()=>{
 const residuals=q.cases.slice(0,2).map((x,i)=>({...x,miss:[i,2,1,3,4]}));
 const settings={...q.settings,residuals};
 const fr=await F.freeze(q.problem,settings);
 assert.deepEqual(fr.residual.cases,[q.cases[1]]);
 assert.deepEqual(fr.probes.at(-1),q.cases[1]);
 for(const s of q.cases.slice(0,2))await assert.rejects(F.finish(fr,[s]));
 const run=await F.finish(fr,q.cases.slice(2));
 assert(run.rounds[0].rows.some(x=>x.sources.anomaly&&x.checked>0));
 await assert.rejects(F.freeze(q.problem,q.settings,run));
});
test("two frozen rounds and post-selection assessment replay with three disjoint draws",async()=>{
 const {run}=await S.replay(q,record);
 const cases=[...run.rounds.flatMap(x=>x.validation),...record.cases];
 assert.equal(new Set(cases.map(x=>JSON.stringify(x))).size,36);
 assert.deepEqual(run.rounds.map(x=>[x.rows.length,x.rows.filter(y=>!y.cheap).length,x.rows.filter(y=>y.rank).length]),[[195,103,1],[835,164,0]]);
 const [a,b]=record.audit.map(x=>x.pass);
 assert.deepEqual([a.filter(Boolean).length,b.filter(Boolean).length,a.filter((x,i)=>x&&!b[i]).length,b.filter((x,i)=>x&&!a[i]).length],[7,6,2,1]);
 const bad=copy(record);bad.cases[0]=q.cases[0];await assert.rejects(S.replay(q,bad));
});
