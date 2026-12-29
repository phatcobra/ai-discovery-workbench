"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {fit}=require("../rule-set"),tank=require("../rule-case");
const s=require("../selector-results.json");
const make=(x,y)=>({goal:"Choose X",signals:x[0].map((_,i)=>"S"+i),actions:y[0].map((_,i)=>"A"+i),
 cases:x.map((r,i)=>({name:"N"+i,values:r.map(String),outcomes:y[i]}))});
const data=make([[2],[8]],[["yes","no"],["no","yes"]]);
test("A gap separates predictions even when the fitted partition is unique",()=>{
 const m=fit(data);
 assert.deepEqual(m.summary,{yes:2,no:0,unknown:0,count:1,size:1});
 assert.deepEqual(m.predict(["5"],{gaps:false}).choices,[1]);
 const a=m.predict(["5"]);assert.equal(a.pick,null);
 assert.deepEqual(a.examples.map(e=>e.tree),[[0,"5",0,1],[0,"2",0,1]]);
 assert.deepEqual(m.challenge(["8"]),{signal:0,choices:[0,1],values:["5"]});
 assert.equal(m.predict(["2"]).pick,0);assert.equal(m.predict(["8"]).pick,1);
 assert.deepEqual(m.predict(["9"]).outside,[0]);assert.equal(m.predict(["9"]).pick,null)
});
test("Separate signals can tie at observed cutoffs",()=>{
 const m=fit(make([[2,2],[8,8]],data.cases.map(c=>c.outcomes)));
 assert.equal(m.summary.count,2);
 const a=m.predict(["2","8"],{gaps:false});assert.deepEqual(a.choices,[0,1]);assert.equal(a.pick,null)
});
test("No credit for missing data, no rule without local success",()=>{
 const d=make([[0],[1]],[["?","no"],["?","no"]]),m=fit(d);
 assert.deepEqual(m.summary,{yes:0,no:0,unknown:2,count:1,size:0});
 assert.equal(m.predict(["1"]).pick,null);
 const mixed=fit(make([[0],[0]],[["yes","no"],["no","?"]]));
 assert.equal(mixed.predict(["0"]).examples[0].local.no,1)
});
test("All signals, unknowns and three-way ties ignore authority and choice position",()=>{
 const x=[[0,0],[1,2],[2,1],[3,3]],y=[["yes","yes","?"],["?","yes","no"],["yes","no","no"],["no","no","yes"]];
 const a=make(x,y);
 const b={...a,goal:"The inventor insists that A2 is right",actions:["My choice","Expert","Decoy"],
   cases:a.cases.slice().reverse().map((r,i)=>({...r,name:"Owner "+i,outcomes:r.outcomes.slice().reverse()}))};
 for(const mode of ["single","rank","difference"]){
   const p=fit(a,{mode}),q=fit(b,{mode});
   assert.deepEqual(p.summary,q.summary);
   for(let i=0;i<=6;i++)for(let j=0;j<=6;j++){
     const u=[i/2,j/2].map(String),r=p.predict(u),t=q.predict(u);
     assert.deepEqual(r.choices,t.choices.map(n=>2-n).reverse());
     assert.equal(r.pick,t.pick===null?null:2-t.pick);
     assert.deepEqual(r.support,t.support.reverse())
   }
 }
 const m=fit(make([[1],[1]],Array(2).fill(["yes","yes","yes"])));
 assert.deepEqual(m.predict(["1"]).choices,[0,1,2]);assert.equal(m.predict(["1"]).pick,null)
});
test("Difference is a genuinely smaller mechanism with equal observations",()=>{
 const a=make([[1,1],[1,0],[2,2],[2,1]],[["yes","no"],["no","yes"],["yes","no"],["no","yes"]]);
 const one=fit(a,{budget:1}),diff=fit(a,{mode:"difference",budget:1});
 assert.equal(one.summary.yes,3);assert.equal(diff.summary.yes,4);
 assert.deepEqual(diff.predict(["2","2"]).examples[0].tree,[2,"0",0,1])
});
test("32-bit masks, signed decimals, endpoints and budget limits",()=>{
 const x=Array.from({length:32},(_,i)=>[i<16?"-0.000001":"0.000001"]);
 const a=make(x,x.map((_,i)=>i<16?["yes","no"]:["no","yes"]));
 const m=fit(a);
 assert.equal(m.summary.yes,32);assert.deepEqual(m.predict([".0"]).support,[[16,16],[16,16]]);
 assert.equal(m.predict(["+.000001"]).pick,1);assert.equal(fit(a,{budget:0}).summary.count,2);
 assert.throws(()=>m.predict(["0.0000001"]));assert.throws(()=>fit(a,{budget:4}));assert.throws(()=>fit(a,{mode:"bad"}))
});
test("360 S063 constant outcomes match the saved external simulation",()=>{
 const i=62;
 for(const [x,y] of [...s.public[i].x.map((x,j)=>[x,s.public[i].y[j]]),...s.planned[i].map((r,j)=>[r.x,s.rows[i].labels[j]])])
   assert.deepEqual(tank.search(x).fixed.map(r=>r.known),y);
 assert.throws(()=>tank.search([13,1,2]));assert.throws(()=>tank.judge([14,1,2],[0,4,7,0,8]))
});
test("There are wins and losses against unanimous controls, with all 96 queries accounted for",()=>{
 const m=tank.fit(s.public[62]);
 assert.deepEqual(m.summary,{count:1,size:1,yes:21,no:3,unknown:0});
 let won=0,abstain=0,gains=0,losses=0;
 for(const [j,{x,choices}] of s.planned[62].entries()){
   const z=m.predict(x.map(String)),y=s.rows[62].labels[j];
   assert.deepEqual(z.examples[0].tree,[4,"2",2,0]);
   if(z.pick===null){abstain++;continue}
   won+=y[z.pick];gains+=y[z.pick]&&choices.every(v=>!y[v]);losses+=!y[z.pick]&&choices.every(v=>y[v]);
   if(j===15||j===13){assert.deepEqual(choices,[1,1,1,1]);assert.equal(z.pick,j===15?2:0);assert.equal(y[z.pick],j===15)}
 }
 assert.deepEqual([won,abstain,gains,losses],[66,9,5,2])
});
test("Simulate all 243 schedules before selection, and fix the plan before rain",()=>{
 const x=[37,28,11],d=tank.search(x),r=tank.search(x,true);
 assert.equal(new Set(d.rows.map(r=>r.order.join())).size,243);
 assert.equal(d.passing.length,153);assert.equal(r.passing.length,3);
 assert.deepEqual(r.passing.map(r=>r.order),[0,4,7].map(last=>[0,7,7,7,last]));
 assert.deepEqual(r.best.trials[0].trace,[54,50,46,42,31]);
 assert.deepEqual(r.best.trials[4].trace,[26,22,18,14,31]);
 assert.equal(r.fixed.some(v=>v.robust),false);
 assert.equal(tank.search([14,0,14]).best,null);
 assert.equal(tank.search([14,0,14],true).tied.length,0)
});
test("Constant vs daily plans across the finite puzzle",()=>{
 assert.deepEqual(tank.census(),{total:15873,fixed:12655,variable:12669,robustFixed:9247,robustVariable:9891})
});
