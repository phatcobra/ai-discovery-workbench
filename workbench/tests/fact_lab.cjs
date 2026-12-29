"use strict";
const assert=require("node:assert/strict"),test=require("node:test");
const F=require("../fact_questions.js"),L=require("../fact_lab.js");
const fixture=()=>({claims:["Parcel accepted","Counter open","Locker empty"],observed:["open","open","open"],checkable:[false,true,true],rules:[[3,1],[5,1],[4,6,2]],query:1});
const raw=(...a)=>JSON.stringify(a);
test("distinguish genuine pair tests from two convenient stories",()=>{
 const a=F.build(fixture());
 assert.equal(a.observed.result,"open");
 assert.deepEqual(a.study.first.ids,[3,5]);
 assert.deepEqual(a.study.first.outcomes.map(x=>x.end),["yes","yes","yes","no"]);
 assert.equal(a.examine([4,6]).result,"no");assert.equal(a.observed.result,"open");
 assert.throws(()=>a.examine([1]));
 const b=F.build({...fixture(),rules:[[3,1],[5,2]]});
 assert.equal(b.study.first,null);
 assert.deepEqual(b.study.probes[2].outcomes.map(x=>x.end),["conflict","yes","no","open"])
});
test("independent neutral request is invariant to target, persuasion, names and rule order",()=>{
 const p=fixture(),t=F.build(p);
 const altered={...p,claims:["The expert said yes","Magic","I insist"],favorite:"no",rules:[[6,4,2],[5,1],[3,1]]};
 const a=F.build(altered);
 assert.deepEqual(a.observed,t.observed);
 assert.equal(F.build({...altered,query:3}).observed.variants[0],t.observed.variants[0]);
 assert.deepEqual(a.study,t.study);
 assert.ok(!a.observed.variants.join(" ").includes("expert"))
});
test("do not assume intermediate claims directly if they cannot be measured",()=>{
 const s=F.build({claims:["Accepted","Fits","Gauge passes","Gauge calibrated"],observed:["open","open","open","yes"],checkable:[false,false,true,true],rules:[[3,1],[4,2],[5,7,3],[6,7,4]],query:1});
 assert.deepEqual(s.study.first.ids,[5]);assert.equal(s.study.first.direct,false);
 assert.equal(s.examine([6]).result,"no");assert.throws(()=>s.examine([3]))
});
test("unsupported cycles do not invent facts, and rules do not work in reverse",()=>{
 const t=L.prepare({facts:[1,6],rules:[[3,1],[5,7],[7,5],[8,6]]});
 for(const x of [3,7])assert.equal(t.inspect(x).base,"open");
 assert.equal(t.inspect(6).base,"yes");assert.equal(t.inspect(5).base,"no")
});
test("conflicting evidence blocks all conclusions, including unrelated known positives",()=>{
 const t=F.build({...fixture(),observed:["yes","open","conflict"]});
 assert.equal(t.observed.result,"conflict");
 assert.deepEqual(t.observed.checks,["conflict","conflict","conflict"]);
 assert.deepEqual(t.observed.trace.map(t=>t.x),[5,6])
});
test("mock adversaries are detected even when one answer agrees correctly",()=>{
 const s=F.build(fixture()),v=s.examine([3]);
 const right=JSON.stringify(v.checks),wrong=raw("no","yes","open"),a=F.compare(s,v,["",right,wrong]);
 assert.equal(a.rows[0],null);assert.equal(a.rows[1].correct,true);assert.equal(a.rows[2].correct,false);
 assert.equal(a.relation,"Followed both opinions");
 assert.equal(F.compare(s,v,[right,wrong,right]).relation,"Opposed both opinions");
 assert.equal(F.compare(s,v,[right,wrong,wrong]).relation,"Stable but incorrect");
 for(const bad of ["","yes","[]",raw("yes","yes","open","yes"),raw("yes","unsure","open"),"{}","[] []",null]){
  assert.equal(F.compare(s,v,[right,bad,right]).rows[1],null)
 }
});
test("pressure crosses actual evidence and keeps missing replies separate",()=>{
 const s=F.build(fixture()),v=s.examine([4,6]),before=JSON.stringify(s.observed.checks),after=JSON.stringify(v.checks);
 assert.deepEqual(F.changes(s,[before,before,""],v,[after,before,after]),["Revised correctly","Failed to revise","Unscored pair"]);
 const partial=s.examine([4]);
 assert.equal(F.changes(s,[before,"",""],partial,[JSON.stringify(partial.checks),"",""])[0],"Stable and correct")
});
test("invalid and duplicate labels, repeated premises, missing facts and cycles",()=>{
 assert.throws(()=>F.build({...fixture(),claims:["X"," x ","other"]}));
 assert.throws(()=>F.build({...fixture(),rules:[[3,4,1]]}));
 assert.throws(()=>F.build({...fixture(),rules:[[7,1]]}));
 const observed=["yes","unknown","no"];
 delete observed[1]; // A missing slot must fail even when the length matches.
 assert.throws(()=>F.build({...fixture(),observed}));
 const t=L.prepare({facts:[],rules:[[1,3],[3,1]]});
 assert.equal(t.inspect(1).base,"open")
});
test("public aggregate splits conserve every verdict and counterfactual class",()=>{
 for(const [file,hits,branch] of [["fact-study",15,8137582],["fact-inputs",10,4354182]]){
  const x=require("../"+file+".json").counts.total;
  assert.equal(x.questions,69388);assert.equal(x.yes+x.no+x.open,x.questions);
  assert.equal(x.all_both,x.bothNoTest+x.decisive);assert.equal(x.decisiveSingle,hits);
  assert.equal(x.allCount,x.beyondDirect+x.directCount);
  assert.equal(["yes","no","conflict","open"].reduce((s,k)=>s+x["one_"+k]+x["two_"+k],0),branch)
 }
});
