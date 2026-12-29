"use strict";
// Invented measurements exercise the local search and its evidence gates.
const test = require("node:test");
const assert = require("node:assert/strict");
const {start,append,analyze,restore} = require("../design-search");

function setup(){
  return {
    task:"Speed up library returns.",test:"Time a ten-book return using the same scanner.",
    metric:{name:"Seconds",op:"<=",target:"10"},scenarios:["Normal","Busy"],
    axes:[
      {name:"Process",options:["At desk","In batches","Self service"],change:true},
      {name:"Feedback",options:["Receipt","Display"],change:false}
    ],
    bans:[[[0,1],[1,0]]]
  };
}
const ids=rows=>rows.map(r=>r.id).sort();
const sample=(id,scenario,value)=>({id,scenario,value,source:"Fixture log "+scenario});
const status=(state,id)=>analyze(state).eligible.find(x=>x.id===id).status;

test("the ordinary plan stays separate and exclusions apply to combinations",async()=>{
  const state=await start(setup()), r=analyze(state);
  assert.equal(r.control.id,"0.0");
  assert.equal(r.control.status,"unknown");
  assert.deepEqual(r.control.values,["At desk","Receipt"]);
  assert.deepEqual(ids(r.eligible),["1.1","2.0","2.1"]);
  assert.deepEqual(ids(r.blocked),["0.1","1.0"]);
  assert.ok(r.blocked.every(x=>x.status==="blocked"));
  assert.equal(r.proven.length,0);
  assert.ok(r.next.length&&r.next.every(x=>ids(r.eligible).includes(x.id)));
  const checked=await append(await append(state,sample("0.0",0,"8")),sample("0.0",1,"10"));
  assert.equal(analyze(checked).control.status,"pass");
  assert.equal(analyze(checked).proven.length,0);
});

test("hard bans can block the control or leave no legal alternatives",async()=>{
  const rules=setup();
  rules.bans=[[[1,0]]];
  const r=analyze(await start(rules));
  assert.equal(r.control.status,"blocked");
  assert.deepEqual(ids(r.eligible),["1.1","2.1"]);
  rules.bans=[[[0,1]],[[0,2]]];
  const empty=analyze(await start(rules));
  assert.equal(empty.control.status,"unknown");
  assert.equal(empty.blocked.length,5);
  for(const k of ["eligible","next","proven"]) assert.deepEqual(empty[k],[]);
});

test("case, spacing and invisible characters cannot create extra choices",async()=>{
  for(const duplicate of ["at DESK"," At  desk ","At de\u200bsk"]){
    const rules=setup();
    rules.axes[0].options.push(duplicate);
    await assert.rejects(()=>start(rules));
  }
});

test("passing every scenario is required, and an inconsistent repeat withdraws credit",async()=>{
  const initial=await start(setup());
  const one=await append(initial,sample("1.1",0,"10.000"));
  assert.equal(initial.entries.length,0);
  assert.equal(status(one,"1.1"),"partial");
  assert.deepEqual(analyze(one).proven,[]);
  const both=await append(one,sample("1.1",1,"9.9"));
  assert.equal(status(both,"1.1"),"pass");
  assert.deepEqual(ids(analyze(both).proven),["1.1"]);
  const conflict=await append(both,{...sample("1.1",1,"10.00000000000000001"),source:"Repeat check"});
  assert.equal(status(conflict,"1.1"),"conflict");
  assert.deepEqual(analyze(conflict).proven,[]);
  assert.equal(conflict.entries.length,3);
  const failed=await append(one,sample("1.1",1,"11"));
  assert.equal(status(failed,"1.1"),"fail");
  for(const s of [both,failed,conflict]) assert.ok(!ids(analyze(s).next).includes("1.1"));
});

test("missing evidence, malformed values and out-of-range references are refused",async()=>{
  const s=await start(setup());
  for(const change of [{source:" \t "},{value:""},{value:"10 seconds"},{value:"NaN"},
    {scenario:2},{scenario:-1},{id:"0.7"}]){
    await assert.rejects(()=>append(s,{...sample("1.1",0,"9"),...change}));
  }
  assert.equal(s.entries.length,0);
});

test("a larger search recommends at most four unique legal plans and retires failures",async()=>{
  const rules=setup();
  rules.axes.push({name:"Sort order",options:["By shelf","By title","By author"],change:false});
  let state=await start(rules);
  const seen=new Set();
  for(let n=0;n<9;n++){
    const r=analyze(state);
    assert.equal(r.eligible.length,9);
    assert.ok(r.next.length>0&&r.next.length<=4);
    assert.equal(new Set(ids(r.next)).size,r.next.length);
    assert.ok(r.next.every(x=>ids(r.eligible).includes(x.id)&&!seen.has(x.id)));
    const id=r.next[0].id;
    seen.add(id);
    state=await append(state,sample(id,0,"10.1"));
  }
  assert.deepEqual(analyze(state).next,[]);
});

test("replay verifies the locked task and the recorded observations",async()=>{
  const state=await append(await start(setup()),sample("1.1",1,"8"));
  const copy=()=>JSON.parse(JSON.stringify(state));
  assert.deepEqual(await restore(copy()),state);
  for(const edit of [s=>s.rules.metric.target="99",s=>s.lock="changed",s=>s.entries.pop(),s=>s.entries[0].value="42"]){
    const changed=copy();
    edit(changed);
    await assert.rejects(()=>restore(changed));
  }
});
test("conditional coverage cannot promote a single failed plan or rely on an unknown or disputed observation",async()=>{
  let s=await start(setup());
  s=await append(s,sample("1.1",0,"8"));
  s=await append(s,sample("1.1",1,"12"));
  assert.equal(analyze(s).conditional,null);
  s=await append(s,sample("2.0",1,"8"));
  assert.deepEqual(ids(analyze(s).conditional.plans),["1.1","2.0"]);
  assert.equal(analyze(s).proven.length,0);
  s=await append(s,sample("2.0",1,"11"));
  assert.equal(analyze(s).conditional,null);
  for(const i of [0,1])s=await append(s,sample("0.0",i,"9"));
  assert.deepEqual(ids(analyze(s).conditional.plans),["0.0"]);
  assert.equal(analyze(s).proven.length,0)
});
test("the simulated example has no universal pass and two complementary plans",async()=>{
  const state=await require("../design-demo").run();
  assert.equal(state.entries.length,14);
  const r=analyze(await restore(JSON.parse(JSON.stringify(state))));
  assert.equal(r.blocked.length,1);
  assert.equal(r.control.status,"fail");
  assert.equal(r.proven.length,0);
  assert.equal(r.next.length,0);
  assert.deepEqual(r.conditional.byCondition.map(x=>x.id),["0.1","1.0"]);
  assert.equal(state.entries.find(x=>x.id==="0.1"&&x.scenario===0).value,"180");
  assert.equal(state.entries.find(x=>x.id==="1.0"&&x.scenario===1).value,"240")
});
test("largest allowed design visits each plan once and reports structural coverage",async()=>{
  const r=setup();
  r.axes=Array.from({length:5},(_,i)=>({name:"Decision "+i,options:["a","b","c","d","e","f"],change:false}));
  r.bans=[];
  const out=analyze(await start(r));
  assert.equal(out.eligible.length,7775);
  assert.equal(new Set(out.eligible.map(x=>x.id)).size,7775);
  assert.equal(out.gain,60);
  assert.equal(out.firstGain,20);
  assert.equal(out.proven.length,0)
});
