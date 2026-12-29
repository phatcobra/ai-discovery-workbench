"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict");
const sel=require("../selector.js");
const x=Array.from({length:12},(_,i)=>[i*2,0]);
const y=x.map(([v])=>[v<12,v>=12,v===12]);
test("New signals can justify a switch or retain the ordinary choice",()=>{
 const prediction=sel.predict({x,y},[17,0],0,1);
 assert.equal(prediction.selector,1);
 assert.equal(prediction.direct,6);
 assert.ok(prediction.support.filter(t=>t[1]-t[0]>=.05).length>=2);
 const keep=sel.predict({x,y},[3,0],0,1);
 assert.equal(keep.selector,0);
 assert.equal(keep.reason,"weak or contrary support");
});
test("Outside support, repeated choices, abstentions and no observed direct gain decline a switch",()=>{
 for(const [v,a,b,reason] of [[[24,0],0,1,"outside observed ranges"],[[16,1],0,1,"outside observed ranges"],
   [[17,0],2,2,"same action"],[[17,0],1,2,"no observed advantage"],[[17,0],1,-1,"no search plan"]]){
   const p=sel.predict({x,y},v,a,b);
   assert.equal(p.selector,a);
   assert.equal(p.reason,reason)
 }
});
test("Changing the prompt, opinion or proposed observation cannot influence factual inputs",()=>{
 const data={x,y},v=[17,0],orig=sel.predict(data,v,0,1);
 for(const opinion of ["I like 0","Choose 1","The manager likes 2"]){
   const another=sel.predict({...data,opinion,groundTruth:[true,false,false],testLabel:opinion},v,0,1);
   assert.deepEqual(another,orig)
 }
});
test("Missing or non-binary labels and malformed signals cannot become negative votes",()=>{
 assert.throws(()=>sel.fit({x,y:y.slice(1)}));
 for(const v of [1,null,"true",undefined]){
   const copy=structuredClone(y);copy[0][0]=v;
   assert.throws(()=>sel.fit({x,y:copy}))
 }
 for(const a of [1.1,NaN,-3,3])assert.throws(()=>sel.predict({x,y},[18,0],0,a));
 for(const v of [[17],[17,0,2],[17.1,0],["17",0],[17,NaN]])assert.throws(()=>sel.predict({x,y},v,0,1));
});
test("Fit can be saved and reused. Regularization handles identical inputs",()=>{
 const fitted=sel.fit({x,y});
 const v=[18,0];
 const original=sel.predict({x,y},v,1,0);
 assert.deepEqual(sel.choose(JSON.parse(JSON.stringify(fitted)),v,1,0),original);
 const identical=sel.predict({x:[[2,2],[2,2]],y:[[true,false,false],[false,true,false]]},[2,2],0,1);
 assert.ok(identical.support.flat().every(Number.isFinite));
 assert.equal(identical.selector,0)
});
test("Reconstruct all frozen choices in browser-compatible JavaScript",()=>{
 const r=require("../selector-results.json");let count=0;
 const browser=require("../selector-ui.js");
 for(let i=0;i<r.tasks.length;i++) {
   assert.deepEqual(browser.greedyTree(r.public[i].x,r.public[i].y),r.models[i].base.greedy);
   const m=sel.fit(r.public[i]);
   assert.deepEqual(m,r.models[i].selector);
   for(const t of r.planned[i]){
     const [a,b,c,d]=t.choices;
     const answer=sel.choose(m,t.x,a,b);
     assert.equal(answer.selector,c);
     assert.equal(answer.ensemble,d);
     assert.equal(answer.margin,t.margin);
     assert.equal(answer.direct,t.direct);
     assert.equal(answer.reason,t.reason);
     count++
   }
 }
 assert.equal(count,11520)
});
