"use strict";
const assert = require("node:assert/strict");
const q = require("../queue-search.js");
const run = (trace,target=300) => q.run({trace,target});
const policy = (report,id) => report.results.find(r=>r.id===id);

const spec=q.example(), report=q.run(spec);
assert.equal(report.results.length,7);
assert.equal(new Set(report.results.map(r=>r.id)).size,7);
assert.equal(report.baseline.id,"split");
assert.deepEqual(report.baseline.rows.map(r=>r.wait),[0,90,180,270,360,450,540,0]);
assert.equal(report.baseline.failures,3);
assert.equal(report.best.id,"split-share");
assert.equal(report.best.parent,report.baseline.id);
assert.equal(report.best.pass,true);
assert.equal(report.best.maxWait,270);
assert.equal(report.best.totalWait,1080);
assert.equal(report.proof,null);
assert.deepEqual(q.run(spec),report);
assert.deepEqual(q.example(),spec);
assert.notEqual(report.trace[0],spec.trace[0]);
assert.equal(run(spec.trace,270).best.pass,false);
assert.equal(run(spec.trace,271).best.pass,true);
const stress=q.run(q.example(true));
assert.equal(stress.best.maxWait,360);
assert.equal(stress.best.failures,1);
assert.ok(stress.results.every(r=>!r.pass));
assert.match(stress.proof,/at most 8/);
assert.equal(run(stress.trace,360).best.pass,false);
assert.equal(run(stress.trace,361).best.pass,true);
assert.equal(run(stress.trace,361).proof,null);

// All searched policies miss. Serving the last arrival first could work here.
const incomplete=run([[0,100,1],[0,100,1],[0,1,1]],2);
assert.equal(incomplete.best.pass,false);
assert.equal(incomplete.proof,null);

// Input order gives identity, chronological order drives simulation.
const mixed=run([[20,20,2],[0,10,1],[0,10,1],[0,10,1],[10,30,2],[100,5,1]]);
assert.deepEqual(policy(mixed,"pooled").rows.map(r=>[r.id,r.start,r.counter]),
  [[1,20,1],[2,0,1],[3,0,2],[4,10,1],[5,10,2],[6,100,1]]);
assert.deepEqual(mixed.baseline.rows.map(r=>r.wait),[20,0,10,20,0,0]);
assert.equal(run([[86400,3600,1]],1).best.pass,true);

// Changing an unrevealed service duration or adding a future arrival cannot
// rewrite assignments already made.
const earlier=run([[0,30,1],[0,20,1],[0,10,1],[25,5,2]]);
const later=run([[0,30,1],[0,20,1],[0,600,1],[25,5,2],[500,20,1]]);
for (const r of earlier.results) {
  const prefix=result=>result.rows.filter(row=>row.start<=20).map(row=>[row.id,row.counter,row.start]);
  assert.deepEqual(prefix(r),prefix(policy(later,r.id)));
}

// Independent accounting rejects disappearing students, speedups, duplicate
// IDs, phantom counters, early starts, overlaps and reported wait manipulation.
for (const tamper of [
  rows=>rows.pop(), rows=>rows[0].id=2, rows=>rows[0].duration--,
  rows=>rows[1].lane=2,rows=>rows[1].counter=3,rows=>rows[0].start=-1,
  rows=>Object.assign(rows[1],{start:30,end:120,wait:30}),
  rows=>rows[1].end--,rows=>rows[1].wait=0
]) {
  const rows=report.baseline.rows.map(r=>({...r}));
  tamper(rows);
  assert.throws(()=>q.audit(spec,rows));
}
for (const bad of [[],null,[[0,90]],[[0,90,1,2]],[[1,0,1]],[[1,1,3]],[[1,1,0]],
  [[-1,90,1]],[[86401,90,1]],[[0,3601,2]],[[1.5,1,1]],[[1,"2",1]],
  [[1,NaN,2]],[[0,Infinity,1]],Array(3),Array(101).fill([0,90,2])]) {
  assert.throws(()=>run(bad));
}
for (const t of [0,-1,2.2,Infinity,3601,"300",null]) assert.throws(()=>run(spec.trace,t));
assert.throws(()=>q.run({...spec,staff:3}));
assert.equal(run(Array(100).fill([86400,3600,1]),3600).best.maxWait,49*3600);

// Cross-check event simulation against direct availability scheduling for
// split and pooled policies on deterministic traces of varying sizes.
for(let n=1;n<=40;n++) {
  const trace=Array.from({length:n},(_,i)=>[(17*i+n)%53,1+(i*i+3*n)%27,1+(7*i%5)%2]);
  const result=run(trace,50);
  for(const r of result.results) {
    const {maxWait,totalWait,failures,pass}=r;
    assert.deepEqual(q.audit({trace,target:50},r.rows),{maxWait,totalWait,failures,pass});
  }
  for(const id of ["split","pooled"]) {
    const free=[0,0];
    const expected=trace.map(([arrival,duration,lane],index)=>({arrival,duration,lane,index}))
      .sort((a,b)=>a.arrival-b.arrival || a.index-b.index);
    for(const s of expected) {
      const k=id==="split"?s.lane-1:Number(Math.max(s.arrival,free[1]) < Math.max(s.arrival,free[0]));
      const start=Math.max(free[k],s.arrival);
      free[k]=start+s.duration;
      const row=policy(result,id).rows[s.index];
      assert.deepEqual([row.counter,row.start,row.end],[k+1,start,free[k]]);
    }
  }
}
console.log("Queue simulation passed. Seven policies, strict limits, capacity proof, tamper checks and 40 reference traces.");

// Independent minute-stepped reference. Once five minutes have elapsed, any
// customer who hasn't started is an automatic miss. No event simulator calls.
require("node:test")("complete queue sweep and both directions of disagreement",()=>{
  const sweep=q.sweep(require("../evidence-core"));
  function reference(lanes,work,pooled){
    const waiting=[0,1,2,3,4,5],busy=[0,0],started=[];
    for(let minute=0;waiting.length&&minute<=18;minute++){
      for(let worker=0;worker<2;worker++){
        if(busy[worker]>minute||!waiting.length)continue;
        const k=pooled?0:waiting.findIndex(i=>lanes[i]===worker);
        const who=waiting.splice(Math.max(k,0),1)[0];
        started.push(minute);
        busy[worker]=minute+work[who];
      }
    }
    assert.equal(started.length,6);
    return {longest:Math.max(...started),total:started.reduce((a,b)=>a+b)};
  }
  const distinct={};
  const tally={both:0,onlyShared:0,onlyPooled:0,neither:0};
  for(let i=0;i<64;i++)for(let j=0;j<64;j++){
    const lanes=Array.from({length:6},(_,k)=>(i>>k)&1);
    const work=Array.from({length:6},(_,k)=>((j>>k)&1)?3:1);
    const x=reference(lanes,work,false),y=reference(lanes,work,true);
    const a=x.longest<5,b=y.longest<5;
    tally[a?(b?"both":"onlyShared"):(b?"onlyPooled":"neither")]++;
    const gain=x.longest<y.longest||x.total<y.total;
    const loss=x.longest>y.longest||x.total>y.total;
    const status=!a?"fail":gain&&loss?"tradeoff":loss?"worse":!b?"fix":gain?"improved":"tie";
    distinct[status]=(distinct[status]||0)+1;
  }
  assert.equal(sweep.events,4096);
  assert.deepEqual(sweep.totals,tally);
  assert.deepEqual(sweep.versus.counts,distinct);
  assert.deepEqual(distinct,{improved:432,tie:1276,fix:164,tradeoff:202,worse:486,fail:1536});
  assert.deepEqual(tally,{both:2270,onlyShared:290,onlyPooled:290,neither:1246});
  for(const key of ["onlyShared","onlyPooled"]){
    const {trace,shared,pooled}=sweep.examples[key];
    const rows=q.run({trace,target:300}).results;
    assert.equal(rows.find(r=>r.id==="pooled").maxWait,pooled);
    assert.equal(rows.find(r=>r.id==="split-share").maxWait,shared);
    assert.equal(shared<300,key==="onlyShared");
    assert.equal(pooled<300,key==="onlyPooled");
  }
});
