"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const F=require("../flow-current"),O=require("../flow-orders"),T=require("../flow-superset");
const data=require("./long_problems");
test("all long orders are frozen, fully verified and counted before the diversity gate",async()=>{
 for(const [i,total,count,profiles] of [[0,60,40,2],[6,720,102,5]]){
   const raw=data[i],settings={depth:3,minimum:1};
   const short=await F.freeze(raw,settings),all=await F.freeze(raw,{...settings,complete:true});
   assert.notEqual(all.lock,short.lock);
   assert.equal(all.candidates.length-short.candidates.length,total);
   const val=[{...all.d.base,limit:raw.limit+1}];
   assert.equal(F.history(await F.finish(short,val)).length,0);
   const run=await F.finish(all,val),r=run.rounds[0],extra=r.rows.filter(x=>x.sources.orders);
   assert.equal(extra.length,total);
   assert(extra.every(x=>x.checked===r.probes.length+1&&x.vector&&x.validation));
   assert.equal(extra.filter(x=>x.pass).length,count);
   assert.equal(new Set(extra.filter(x=>x.pass).map(x=>JSON.stringify(T.describe(r.d,x.word)))).size,profiles);
   const [winner]=F.history(run);
   assert.equal(winner.word.length,6);
   assert.equal(winner.tie.proof.secondExample,null);
   assert.equal(winner.tie.proof.firstExample.reason,"capacity");
   assert.equal(winner.tie.proof.onlyFirst,i?"27600":"10584");
   assert.equal(F.save(await F.restore(F.save(run))),F.save(run));
   const flip=structuredClone(raw);flip.goal="My boss insists the other method is better.";
   flip.actions.reverse().forEach((a,i)=>{a.name="Official suggestion "+i;a.give.reverse()});
   assert.equal((await F.freeze(flip,{...settings,complete:true})).lock,all.lock)
 }
});
test("a proposed winning solution is retained and found independently without a hint",async()=>{
 const p={goal:"Fill three bottles",unit:"minutes",limit:10,stocks:[{name:"Water portions",cap:6,start:4,min:0},{name:"Filled bottles",cap:3,start:0,min:3}],actions:[{name:"Prime the line and fill three",cost:10,take:[4,0],give:[[0,3]]},{name:"Fill one by hand",cost:2,take:[1,0],give:[[0,1]]}]};
const validation=[{start:[4,0],min:[0,3],limit:11}];
 for(const [complete,submissions] of [[false,[]],[false,[[2,2,2]]],[true,[]],[true,[[2,2,2]]]]){
   const fr=await F.freeze(p,{depth:1,minimum:1,complete,submissions});
   const run=await F.finish(fr,validation),[x]=F.history(run);
   if(!complete&&!submissions.length){assert.equal(x.base.cost,10);continue}
   assert.equal(x.base.cost,6);assert.equal(x.tie.proof.onlyFirst,"976");
   assert.equal(x.tie.proof.onlySecond,"0");
   assert.equal(x.sources.orders||0,+complete);assert.equal(x.sources.submitted||0,submissions.length);
   const copies=run.rounds[0].rows.filter(z=>String(z.word)===String(x.word));
   assert.equal(copies.length,+complete+submissions.length);
   assert(copies.every(z=>z.checked>1))
 }
});
test("bounded expansion fails closed and the extra search mode is locked even with zero long orders",async()=>{
 const d=F.abstract(data[6]).d;
 assert.throws(()=>O.orders(d,3,719),/No partial/);
 assert.equal(O.orders(d,3,720).words.length,720);
 const s=await F.freeze(data[1],{depth:3}),f=await F.freeze(data[1],{depth:3,complete:true});
 assert.equal(f.stats.orders.sequences,0);assert.deepEqual(f.candidates,s.candidates);
 assert.notEqual(f.lock,s.lock);
 await assert.rejects(F.freeze(data[0],{complete:"true"}))
});
