const test=require("node:test"),assert=require("node:assert/strict");
const peek=require("../peek-search"),saved=require("../queue-signal"),circle=require("../circle-dispatch");
const search=require("../signal-search"),d=require("../signal-study.json");
const c=d.p.c,worlds=Array.from({length:64},(_,i)=>i);
test("changing preferences, ownership, expected orders and examples cannot change planning",()=>{
 for(const preferred of ["ABCDEF","FEDCBA","the CEO demands no change",""]) {
  const p={...c,preferred,origin:"boss",prior:31,example:3};
  assert.deepEqual(peek.analyze(p),d.p);
  assert.deepEqual(peek.contract(p),c);
 }
 const r=search.search({...c,preferred:"ABCDEF",origin:"Director"});
 assert.deepEqual(r.results,d.results);
 assert.deepEqual(r.ledger,d.ledger);
 const data=r.exportAll();
 assert.equal(data.fixed.length,720);assert.equal(data.conditions.length,17280);
 assert.ok(!JSON.stringify(data).includes("Director"));
 assert.equal(r.results.perfectFixed,0);assert.equal(r.results.perfectSwitch,24)
});
test("one shared yes/no rule is sensitive to timing, four symbols recover every feasible case",()=>{
 let failures=0,harms=0;
 for(const v of d.grid.profiles)for(const m of worlds){
  const a=peek.schedule(v.example,m,circle.order(m).order),b=peek.schedule(v.example,m,saved.order(m).order);
  assert.equal(+a.pass,+v.possible[m]);
  assert.equal(+b.pass,+v.changed[m]);
  failures+=+(a.pass&&!b.pass);
  harms+=+(!b.pass&&+v.fixed[m])
 }
 assert.ok(failures>0);assert.equal(harms,3)
});
test("check decisions are committed before the class is learned and earlier choices cannot change",()=>{
 const p=peek.planner(c),seen=new Map();
 for(const m of worlds){
  const run=p.replay(m,3);
  let history="";
  for(const {duration,...q} of run.log){
   if(seen.has(history))assert.deepEqual(q,seen.get(history));
   seen.set(history,q);history+=JSON.stringify([q,duration]);
  }
  assert.ok(run.used<=3);
  assert.equal(run.pass,d.p.can[m])
 }
 const game=p.start(3);assert.throws(()=>game.step(45));assert.throws(()=>game.result());
 assert.deepEqual(d.p.caps.map(r=>r.wins),[40,48,53,57,57,57,57]);
 assert.equal(d.p.caps[3].checks,96);
 assert.throws(()=>p.start(7));
});
test("guardrails distinguish infeasible and already successful inputs",()=>{
 for(const bad of [{n:11},{target:0},{short:180},{long:Infinity},{n:1.5}]){
  assert.throws(()=>peek.analyze({...c,...bad}))
 }
 assert.throws(()=>peek.schedule(c,11,[1,2,3,4,4,6]));
 assert.throws(()=>circle.report([true,true]));assert.throws(()=>circle.choose(4,1));
 assert.throws(()=>saved.dispatch(true,"no"));
 assert.equal(peek.analyze({...c,target:120}).visible,0);
 assert.equal(peek.analyze({...c,n:1}).visible,2);
 assert.equal(peek.analyze({...c,n:10}).worlds,1024);
});
test("repeat all 4096 old comparisons, all signal searches and all transfer settings",()=>{
 require("node:child_process").execFileSync(process.execPath,["signal-study.cjs"],{cwd:require("node:path").join(__dirname,"..")});
 assert.equal(d.challenge.extra,746);assert.equal(d.challenge.losses,0);
 assert.equal(d.challenge.allMiss,1194)
});
