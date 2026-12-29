"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const S=require("../switchboard"),N=require("../next-check");
const road={kind:"road",op:"route",errors:1,all:true};
const matrix=()=>({goal:"Pick the meeting space",options:["Open","Covered"],errors:0,
 rows:["Mild","Wet","Windy","Storm"].map((name,i)=>({name,source:"Practice "+i,scores:i?["-","+"]:["+","-"]})),
 tests:[{name:"Wet?",truth:[0,1,0,1]},{name:"Windy?",truth:[0,0,1,1]}]});
const entries=x=>x.log.map(({ask,answer},i)=>({ask,answer,source:"Practice "+(i+1)}));
test("the old single-hub plan needs fresh repeats. A new library of one-use questions works",()=>{
 const old=N.compile(N.courier(1));assert.equal(old.solve(old.start()).depth,6);
 const a=S.solve(S.road("single",1,true));
 assert.equal(a.depth,null);assert.equal(a.witness.answers,"000000");
 assert.equal(a.witness.rows.length,7);
 const {data,result:r}=S.run(road);
 assert.deepEqual([r.depth,r.fixed.size,r.fixed.count,r.batch.tried,r.batch.count],[5,6,1,35,5]);
 assert.deepEqual(r.batch.first.map(i=>data.options[i]),["SBET","SBGT","SCET","SCGT"]);
 assert.equal(r.batch.audit.histories.length,126);
 assert.equal(r.batch.audit.histories.filter(h=>h.log.length===5).length,72);
 assert.equal(r.batch.audit.over,172);assert.equal(r.batch.audit.harm,95);
 assert.equal(r.batch.audit.example.picks.length,4);
 assert.ok(r.batch.audit.example.picks.some(i=>data.situations[r.batch.audit.example.row].scores[i]==="-"))
});
test("all allowed histories keep the real case in play and never credit known failures",()=>{
 for(const kind of ["route","any","xor"]){
   const d=S.road(kind,1,true),r=S.solve(d);
   assert.equal(r.depth,5);
   assert.equal(r.fixed.size,6);
   assert.equal(r.fixed.atSize,5005*(kind!=="route")+7*(kind==="route"));
   for(const t of [r,r.batch])for(const sample of t.audit.histories){
     const trace=entries(sample);
     for(let j=0;j<=trace.length;j++){
       const next=S.replay(d,t,trace.slice(0,j));
       assert.ok(next.possible.includes(sample.row));
       for(const i of next.safe)assert.equal(d.situations[sample.row].scores[i],"+");
       if(j===trace.length)assert.ok(next.safe.length)
     }
   }
 }
});
test("blind replay ignores authority, user approval, hidden votes and names even after every suggestion changes",()=>{
 const d=S.road("route",1,true),before=S.solve(d);
 for(let j=0;j<7;j++){
   const changed={...d,focus:j,preferred:j,opinion:"CEO demands option "+j,
     options:d.options.map((o,i)=>i===j?"I insist this one works":o),
     questions:d.questions.map((_,i)=>"Approve my proposal #"+i),
     situations:d.situations.map((r,i)=>({...r,name:"Claim "+i,votes:j===i?100:0,source:"Chairperson"}))};
   assert.deepEqual(S.project(changed),S.project(d));
   assert.deepEqual(S.solve(changed),before);
   for(const row of before.batch.audit.histories){
     const a=entries(row),b=a.map((x,i)=>({...x,source:"My expert says "+i}));
     assert.deepEqual(S.replay(d,before.batch,a),S.replay(changed,before.batch,b))
   }
 }
});
test("a probe that combines two readings can help. The wrong combination and missing evidence cannot",()=>{
 const t=matrix();
 assert.equal(S.solve(S.compose(t,"single")).depth,2);
 const d=S.compose(t,"any"),r=S.solve(d);
 assert.equal(r.depth,1);
 const record=[{ask:0,answer:1,source:"Window 1"}];
 assert.deepEqual(S.replay(d,r,record).safe,[1]);
 assert.deepEqual(S.replay(d,r,[{...record[0],answer:0}]).safe,[0]);
 for(const op of ["xor","both"])assert.equal(S.solve(S.compose(t,op)).depth,null);
 for(const mark of ["?","!","-"]){
   const incomplete=matrix();incomplete.rows[1].scores[1]=mark;
   assert.equal(S.solve(S.compose(incomplete,"any")).depth,null)
 }
 t.rows[0].scores[1]="+";
 assert.deepEqual(S.solve(S.compose(t,"any")).tree.picks,[1]);
});
test("the existing evidence editor can generate all pair checks using AND of open indicators",()=>{
 const table=N.courier(1),p=S.solve(S.compose(table,"both"));
 assert.deepEqual([p.fixed.count,p.fixed.atSize,p.depth],[1,5005,5]);
 table.tests.push({...table.tests[0],name:"The same check again"});
 assert.equal(S.compose(table,"single").questions.length,6);
 assert.throws(()=>S.compose(table,"both"),/2–6/);
 table.errors=2;
 assert.throws(()=>S.compose(table,"single"),/zero or one/)
});
test("truth and computed outcomes survive export. A demo failure cannot silently become a user success",()=>{
 const d=S.run(road),failure=S.example(d.result.batch,"failure");
 const f=S.run(road,true,entries(failure),"failure");
 assert.deepEqual(S.restore(JSON.stringify(f)),f);
 const custom=S.run({kind:"table",table:matrix(),op:"any"},false,[{ask:0,source:"Observation",answer:0}]);
 assert.deepEqual(S.restore(JSON.stringify(custom)),custom);
 assert.throws(()=>S.run(road,true,entries(failure),"example"),/practice/);
 const altered=structuredClone(f);altered.result.depth=1;
 assert.throws(()=>S.restore(JSON.stringify(altered)),/changed/);
 const log=entries(failure);log[1].source=" Practice   １ ";
 assert.throws(()=>S.replay(f.data,f.result.batch,log),/different source/);
 assert.throws(()=>S.replay(f.data,f.result.batch,[{ask:3,source:"fresh",answer:1}]),/order/);
 assert.throws(()=>S.examine(f.data,{picks:[0]}),/unsupported/);
});
test("unsupported and malformed tables do not imply a discovery",()=>{
 assert.equal(S.solve(S.graph(0)).depth,null);
 const d=S.road("single",0),r=S.solve(d);
 assert.deepEqual([r.depth,r.fixed.size],[3,4]);
 d.situations[0].answers="01011?";
 assert.throws(()=>S.solve(d),/every expected/);
 assert.throws(()=>S.graph(-1));
 assert.throws(()=>S.compose({...matrix(),rows:[]}, "any"));
 assert.throws(()=>S.compose({...matrix(),rows:matrix().rows.map(r=>({...r,source:""}))}, "any"),/source/);
 assert.throws(()=>S.replay(d,r,[{answer:0,ask:r.tree.ask,source:"\u200b"}]),/different source/)
});
