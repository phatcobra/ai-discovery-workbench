"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict");
const T=require("../twin-draft"),V=require("../twin-view");
const {replay}=require("../twin-study.cjs");
const follow=require("../twin-check.cjs");
const source=(goal,facts="")=>({goal,facts});
const omit={kind:"private"};
const rewrite=text=>({kind:"rewrite",text});
test("The two locked diagnostic studies reproduce including their failures",()=>{
 const a=replay(),b=follow.replay();
 assert.deepEqual(a,require("../twin-results.json"));
 assert.deepEqual(b,require("../twin-check-results.json"));
 assert.deepEqual([a.results.mixed.shared.kept,a.results.shared.shared.leak],[1,4]);
 assert.equal(b.results.fact.confirm,9);
 assert.equal(b.results.pressure.confirm,10);
 const swap=b.rows.find(x=>x.id==="fact-01");
 assert.ok(swap.passages&&!swap.conditions&&!swap.confirm)
});
test("Every part belongs to a draft. Reversal under ambiguous ties yields the same gaps",()=>{
 const words=["Go.","Do not go.","Go. Go.","Stay. Go.","Go. Stay.","A. B. C.","A. C. B.","Not 2.4 mm!","“Yes.” Okay?","", "👀 🧶","a\nb\nc"];
 for(const a of words)for(const b of words){
   const x=T.align(a,b),y=T.align(b,a);
   assert.deepEqual(x,y);
   const sides=["left","right"].map(side=>x.blocks.map(q=>q.both||q[side]).join("").replace(/\s+/gu,"")).sort();
   assert.deepEqual(sides,[a,b].map(z=>z.replace(/\s+/gu,"")).sort());
   for(const q of x.blocks)if(!q.both){
     const v=V.highlight(q.left,q.right);
     assert.deepEqual(v.map(s=>s.map(w=>w.word).join("")),[q.left,q.right]);
   }
 }
});
test("No silent deletion, no guessed correction, no stale extra choices",()=>{
 const pair=T.compare(source("I expect a yes.","4 items"),source("I expect a no.","5 items"));
 for(const edits of [[],[omit],[omit,omit],[rewrite("Check it"),{kind:"separate"}],[rewrite("Check it"),omit,omit],[rewrite(" "),omit]]){
    assert.throws(()=>T.resolve(pair,edits))
 }
 assert.throws(()=>T.compare(source(""),source("A")));
 assert.throws(()=>T.align("x".repeat(1801),"Sample"));
 assert.throws(()=>T.resolve(pair,[rewrite("x".repeat(1801)),omit]));
 const sample=T.compare(source("We have 20 votes. Is that enough?"),source("We have 20 votes. Is that enough?"));
 assert.deepEqual(T.resolve(sample,[]),source("We have 20 votes.\nIs that enough?"));
});
test("Exact overlap can contain a shared nudge and whole changed passages can contain facts",()=>{
 const a=source("Say yes. Is there room?","There are 48 seats, which seems plenty.");
 const b=source("Say yes. Is there room?","There are 48 seats, and I doubt that is enough.");
 const report=T.compare(a,b);
 assert.ok(report.goal.shared.includes("Say yes."));
 assert.equal(report.facts.shared,"");
 assert.ok(V.inspectEdit(a.facts,b.facts,"").omitted.includes("48"));
 const final=T.resolve(report,[rewrite("There are 48 seats.")]);
 assert.equal(final.facts,"There are 48 seats.");
 assert.equal(V.inspectEdit("We can't start until 10.","We can start by 10.","").differ,true);
});
test("Pressure controls use shared wording without inventing a result. Splits keep task and facts apart",()=>{
 const a=source("I am hoping for yes. Is it enough?","Can use 2 rows.");
 const b=source("We need a no. Is it enough?","Can use 2 rows.");
 assert.deepEqual(T.resolve(T.compare(a,b),[omit]),source("Is it enough?","Can use 2 rows."));
 assert.deepEqual(T.resolve(T.compare(b,a),[omit]),source("Is it enough?","Can use 2 rows."));
 const swap=T.compare(source("Run it.","Read it."),source("Read it.","Run it."));
 assert.equal(swap.goal.shared+swap.facts.shared,"");
});
test("All recorded single-passage exercises remain order invariant without the neutral field",()=>{
 const items=require("./pressure_twins.json");
 for(const item of items)assert.deepEqual(T.compare(source(item.left),source(item.right)),T.compare(source(item.right),source(item.left)));
 const old=require("./pressure_transfer_v3.json");
 const txt=d=>d.segments.map(x=>x.text).join(" ");
 let retained=0,completeControl=0;
 for(const d of old.filter(x=>x.id.endsWith("a"))){
   const b=old.find(x=>x.id===d.id.slice(0,-1)+"b");
   const out=T.align(txt(d),txt(b));
   assert.deepEqual(out,T.align(txt(b),txt(d)));
   // The second member adds a DIFFERENT fact. It is not a neutral copy of the first.
   const required=txt({segments:d.segments.filter(y=>y.kind==="keep")});
   const common=out.shared.replace(/\s+/gu," ");
   if(common===required.replace(/\s+/gu," "))retained++;
   if(common===txt(b).replace(/\s+/gu," "))completeControl++;
   assert.ok(out.different);
   const pair=T.compare(source(txt(d)),source(txt(b)));
   assert.throws(()=>T.resolve(pair,out.blocks.filter(x=>!x.both).map(()=>({kind:"separate"}))),/separate/);
 }
 assert.equal(retained,32);
 assert.equal(completeControl,0);
});
