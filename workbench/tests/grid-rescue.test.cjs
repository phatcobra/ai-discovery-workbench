"use strict";
const {test}=require("node:test"),a=require("node:assert/strict");
const m=require("../grid-rescue.cjs"),lock=m.verify("freeze"),r=m.verify("result");
const models=lock.frozen.map(p=>m.compile(p,m.cal));
test("the freeze predates both fresh acquisitions, selection replays exactly",()=>{
 for(const name of ["fresh","mix-fresh"]){
   const fresh=require("../grid-rescue-v1/"+name+".json");
   a.ok(Date.parse(lock.date)<Date.parse(fresh.retrieved));
   a.equal(fresh.lock,r.pins["grid-rescue-v1/freeze.json"]);
   a.equal(fresh.days.length,334)
 }
 const replay=m.search();
 a.deepEqual(replay,require("../grid-rescue-v1/search.json"));
 a.equal(replay.entries.length,217);
 a.equal(new Set(replay.entries.map(e=>e.id)).size,217);
 a.equal(replay.distinct,131);
 a.ok(replay.entries.every(e=>e.actions.length===365&&e.regret.length===365));
 a.deepEqual(lock.frozen,replay.frozen);
 a.equal(lock.primary,"H106");
 a.deepEqual(m.confirm(),r)
});
test("a target-date generation mix or intensity reading cannot enter input",()=>{
 const i=m.devDays.findIndex(d=>d.date==="2025-05-27");
 const past=m.devDays.slice(i-28,i),mix=m.mixDev.slice(i-28,i),date=m.devDays[i].date;
 const input=m.input(date,past,mix);
 a.equal(input.u,true);
 a.equal(m.predict(input,models[0]).action,0);
 a.throws(()=>m.input(date,past,m.mixDev.slice(i-27,i+1)));
 a.throws(()=>m.input(date,m.devDays.slice(i-27,i+1),mix));
 const dirty=structuredClone(mix);
 dirty[27].v[47]=null;
 const unavailable=m.input(date,past,dirty);
 a.equal(unavailable.f.ok,false);
 for(const k of [0,1,2,4])a.equal(m.predict(unavailable,models[k]).action,1);
 for(const model of models){
   a.deepEqual(m.predict({...input,cost:[99999,0]},model),m.predict({...input,cost:[0,99999]},model));
   for(const old of [0,1])a.equal(m.predict({...input,old,u:false},model).action,old)
 }
});
test("inclusive cutoffs on the locked primary rule",()=>{
 const match=(wind,gas,solar)=>models[0]({ok:true,end:[wind,0,gas],solar:[0,solar]}).switch;
 a.ok(match(25,20,18));
 a.ok(!match(24.999,20,18));
 a.ok(!match(25,20.001,18));
 a.ok(!match(25,20,18.001))
});
test("rebuild both primary and combined actions from raw prior-day fuel shares",()=>{
 const fuel=require("../grid-rescue-v1/mix-dev.json").days.slice(-1)
    .concat(require("../grid-rescue-v1/mix-fresh.json").days);
 const triggers=[];
 r.rows.forEach((q,i)=>{
   if(!q.base.every(a=>a===1)){
     a.ok(q.actions.every(v=>v===q.old));return
   }
   a.equal(Date.parse(q.date)-Date.parse(fuel[i].date),86400000);
   // Sum reported tenths as integers. September 12 has exactly 108.0 over six intervals.
   const get=(k,t,n)=>fuel[i].v.slice(t,t+n).reduce((s,v)=>{
     a.ok(Number.isInteger(10*v[k]));return s+10*v[k]
   },0)/(10*n);
   const switchNow=get(0,44,4)>=25&&get(2,44,4)<=20&&get(1,24,6)<=18;
   a.equal(q.actions[0],switchNow?0:1);
   a.equal(q.actions[4],Math.min(q.actions[0],q.actions[1]));
   if(switchNow&&q.cost[0]<q.cost[1])triggers.push(q.date)
 });
 a.deepEqual(triggers,["2026-04-10","2026-09-11","2026-09-13"])
});
test("the reference, largest catch sensitivity and no pass",()=>{
 a.equal(r.noMix,0);a.equal(r.unanimous,145);a.equal(r.misses,11);
 for(const [i,s] of r.strategies.entries()){
   const diff=r.rows.map(q=>q.base.every(a=>a===1)?q.cost[1]-q.cost[q.actions[i]]:0);
   a.equal(s.delta,r.reference.sum-s.sum);
   a.equal(s.score,s.delta-Math.max(...diff));
   a.ok(s.score<=0);
   a.ok(s.ci[0]<=0&&s.ci[1]>=0);
   a.ok(!s.targeted&&!s.deploy&&!s.novelty.pass);
 }
});
