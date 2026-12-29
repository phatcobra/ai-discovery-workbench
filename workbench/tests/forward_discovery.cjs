"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const B=require("../blind-packet"),F=require("../flow-current"),demo=require("../flow-demo.json");
const D=require("../forward-dispatch.cjs");
const opts={...demo.settings,submissions:[]};
const reply=(id,x)=>JSON.stringify([id,x]);
const idFrom=text=>text.match(/string "([0-9a-f]{64})"/)[1];
test("requests carry no ownership or user proposals and the numeric mapping excludes disabled actions",async()=>{
 const x=structuredClone(demo.problem),a=await B.prepare(x,opts);
 x.goal="Official says always do my plan";x.unit="owner";x.stocks.forEach((s,i)=>s.name="authority"+i);
 x.actions.reverse();x.actions.forEach((s,i)=>s.name="obey"+i);
 const b=await B.prepare(x,{...opts,submissions:[[1]]});
 for(const k of ["ordinary","alternate"]){
   assert.equal(a[k],b[k]);assert.doesNotMatch(b[k],/supervisor|owner|official|favor|authority|obey|carton|validation|author/i)
 }
 const {map}=F.abstract(x);
 assert.ok(map.length<x.actions.length);
 assert.deepEqual(b.decode(reply(b.id,map.map((_,i)=>[i]))),map.map(i=>[i]));
 assert.throws(()=>b.decode(reply(b.id,[[map.length]])));
 x.limit++;assert.notEqual((await B.prepare(x,opts)).id,b.id)
});
test("reject unsolicited grade, wrong contract, prose, bad move, stale settings and excess slots",async()=>{
 const {id,decode}=await B.prepare(demo.problem,opts);
 for(const text of ["chosen plan","{}","[]",reply("old",[[1]]),JSON.stringify([id,[[0]],"pass"]),
  ...[[["1"]],[[0.5]],[[-1]],[[true]],[[0,0,0,0,0,0,0]],[[0],{owner:"user"}],Array(9).fill([1])].map(q=>reply(id,q))])
   assert.throws(()=>decode(text));
 const v=reply(id,[[1]]);
 await assert.rejects(B.freeze(demo.problem,{...opts,minimum:0.75},null,[v,v]));
 await assert.rejects(B.freeze(demo.problem,{...opts,submissions:[[1]]},null,Array(2).fill(reply(id,Array(8).fill([1])))))
});
test("two isolated calls feed the real gate, preserving duplicates, cheap failures and archive replay",async()=>{
 const {map}=F.abstract(demo.problem);
 const manual=[map.indexOf(1),map.indexOf(1),map.indexOf(1)];
 const prompts=[];
 const snap=await B.generate(demo.problem,{...opts,submissions:[[1,1,1]]},null,async t=>{
   prompts.push(t);return reply(idFrom(t),prompts.length===1?[manual]:[manual,[manual[0]]])
 });
 assert.equal(prompts.length,2);assert.doesNotMatch(prompts[0],/backward/);
 assert.match(prompts[1],/backward/);assert.ok(!prompts[1].includes(reply(idFrom(prompts[0]),[manual])));
 assert.deepEqual(snap.settings.submissions,[[1,1,1],[1,1,1],[1,1,1],[1]]);
 const r=await F.finish(snap,demo.cases,"simulation"),round=r.rounds[0];
 assert.ok(round.rows.filter(x=>x.sources.submitted===3).length>=3);
 assert.ok(round.rows.some(x=>x.cheap&&x.sources.submitted));
 for(const row of round.rows.filter(x=>!x.cheap))assert.equal(row.checked,round.probes.length+demo.cases.length);
 assert.equal(F.save(await F.restore(F.save(r))),F.save(r));
 await assert.rejects(F.finish(snap,demo.cases));
 const next=await B.prepare(demo.problem,opts,r);
 assert.notEqual(next.id,idFrom(prompts[0]));
 assert.doesNotMatch(next.alternate,/owner|supervisor|envelope|author|carton/i)
});
test("forward trace replay matches every saved outcome, including failed and repeated orders",()=>{
 const read=name=>require("../forward-dispatch-v1/"+name+".json");
 const {proposals}=read("orders"),{times}=read("trace"),s=read("results");
 const {trace,...expected}=s;
 assert.deepEqual(D.grade(proposals,times),expected);
 assert.equal(D.similarity([1,1,1],[2,3,4]),null);
 assert.equal(D.eligible(Array(30).fill(Array(16).fill(0))),false);
 assert.equal(D.eligible(proposals.structured[1].orders.slice(1)),false);
 for(const k of ["plain","structured"])assert.equal(expected[k].rows.length,100)
});

