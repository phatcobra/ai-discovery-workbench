"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const B=require("../backup"),C=require("../backup-compare"),F=require("../flow-loop");
const data=require("../backup-study.json").experiments,problems=require("./backup_problems.json");
test("recompute all eight comparison records and all 384 precommitted decisions",async()=>{
 let gains=0,lost=0,beyond=0,unknown=0,confirmed=0,procedures=0;
 for(const [i,record] of data.entries()){
   const {p}=await C.replay({...record,problem:problems[i]});
   assert.deepEqual(p.rows,record.rows);
   procedures+=p.rows.length;
   const screen=C.screen(p);
   unknown+=screen.unresolved.length;confirmed+=screen.measurable.length;
   for(const [j,s] of record.cases.entries()){
     const r=C.inspect(p,s),o=record.outcomes[j];
     assert.deepEqual(r.choices,o);
     assert.equal(r.measuredChoice,o.fixed);
     if(o.guarded&&!o.fixed)gains++;
     if(o.fixed&&!o.guarded)lost++;
     if(o.all&&!o.short)beyond++;
     assert.equal(!!r.route,!!o.all);
     if(o.fixed)assert.equal(r.route,o.fixed);
     if(r.route)assert(r.verified[r.route].pass);
     assert.equal(r.candidates.length,r.counts.working);
     if(i===0&&j===37)assert.deepEqual(r.counts,{total:89,working:3,effects:1,short:21,shortWorking:0});
   }
 }
 assert.deepEqual([gains,lost,beyond,unknown,confirmed,procedures],[10,0,5,1,0,867]);
});
test("archive checks reject inconsistent trial, assessment, rule or hash",async()=>{
 const sample={...data[0],problem:problems[0]};
 for(const key of ["lock","policyHash","anchor"])await assert.rejects(C.replay({...sample,[key]:"x"}));
 const changed=structuredClone(sample);changed.cases[0]=changed.validation[0];await assert.rejects(C.replay(changed));
 const wrong=structuredClone(sample);wrong.outcomes[0].fixed="R1-1111";await assert.rejects(C.replay(wrong));
});
const raw={goal:"Finish two",unit:"slot",limit:8,stocks:[{name:"A",cap:5,min:2,start:0}],
 actions:[{name:"One",cost:2,take:[0],give:[[1]]},{name:"Two",cost:3,take:[0],give:[[2]]},
 {name:"Too much",cost:1,take:[0],give:[[6]]},{name:"Slow",cost:40,take:[0],give:[[3]]}]};
const settings={depth:2,threshold:.2,minimum:.5};
test("capacity and cost rejections retain null vectors, a stricter situation can defeat an earlier plan",async()=>{
 const f=await F.freeze(raw,settings),packet=B.prep({...f,...settings});
 const validation=[{start:[1],min:[4],limit:6}];
 assert.throws(()=>B.settle(packet,[packet.probes[0]]));
 const p=B.settle(packet,validation);
 assert.throws(()=>B.settle(packet,validation));
 assert.throws(()=>B.prep({...f,...settings,candidates:f.candidates.filter(x=>x.word.length!==2)}));
 for(const gate of ["cost","capacity"]){
   const x=p.rows.find(x=>x.cheap===gate);
   assert.equal(x.decision,"ineligible");
   assert.equal(x.vector,null);assert.equal(x.validation,null)
 }
 assert.equal(C.inspect(p,{start:[1],min:[5],limit:1}).route,null);
 const r=C.inspect(p,{start:[0],min:[3],limit:5});
 assert.equal(r.choices.fixed,null);assert(r.choices.short);
 assert.throws(()=>C.inspect(p,{...validation[0],preference:"blue"}));
 assert.throws(()=>C.inspect(p,{...validation[0],min:[-1]}));
 const once=await F.finish(f,validation);
 const second=await F.freeze(raw,settings,once);
 const again=await F.finish(second,[{start:[2],min:[4],limit:7}]);
 const policies=B.fromRun(again);
 assert.equal(policies[0].anchor,policies[1].anchor);
 assert.deepEqual(policies[0],p)
});
test("no reference, no endorsement. Exhaustive diagnostics still find three-step procedures",async()=>{
 const goal={...raw,stocks:[{...raw.stocks[0],min:3}],actions:raw.actions.slice(0,1)};
 const f=await F.freeze(goal,settings);
 const p=B.settle(B.prep({...f,...settings}),[{start:[1],min:[2],limit:7}]);
 assert.equal(p.anchor,null);assert.deepEqual(p.strict,[]);
 const r=C.inspect(p,p.d.base);
 assert.equal(r.choices.fixed,null);assert.equal(r.choices.guarded,null);assert(r.choices.all);
 assert.equal(r.counts.shortWorking,0);
 assert.equal(C.inspect(p,{start:[0],min:[5],limit:8}).route,null)
});
test("constant indicators remain unresolved. A varying low-correlation pair is measurable",()=>{
 const x={id:"A",vector:[0,1,0,1]},y={id:"B",vector:[1,1,0,0]},z={id:"C",vector:[0,0,0,0]};
 assert.deepEqual(C.screen({plans:[x,y,z],strict:["B","C"]}),{measurable:["B"],unresolved:["C"]});
 assert.deepEqual(C.screen({plans:[z,x,y],strict:["A","B"]}),{measurable:[],unresolved:["A","B"]})
});
