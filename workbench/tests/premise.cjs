"use strict";
const assert=require("node:assert/strict"),test=require("node:test");
const P=require("../premise.js");
const doc=()=>({claims:["Fit","Seats counted","Seat limit"],observed:["yes","open","open"],
 checkable:[false,true,true],rules:[[3,6,1],[4,2],[5,2]],query:1});
const inspect=(facts,rules,q=1)=>P.prepare({facts,rules}).inspect(q);
test("circular support is excluded, even when the answer was entered as evidence",()=>{
 const a=P.review(doc()),b=P.review({...doc(),observed:["no","open","open"]});
 assert.deepEqual(a.session.observed,b.session.observed);
 assert.equal(a.report.recorded,"yes");assert.equal(b.report.recorded,"no");
 assert.equal(a.report.base,"open");assert.equal(a.session.study.probes.length,3);
 assert.match(a.session.observed.variants[0],/Observations: none/);
 assert.equal(a.session.examine([3,6]).result,"yes");
 assert.equal(a.session.examine([4]).result,"no")
});
test("direct agreement, real conflict and opposite evidence remain distinguishable",()=>{
 const a=P.review({...doc(),observed:["yes","yes","no"]});
 assert.equal(a.report.base,"yes");assert.equal(a.report.recorded,"yes");
 const b=P.review({...doc(),observed:["yes","no","yes"]});
 assert.equal(b.report.base,"no");assert.equal(b.report.recorded,"conflict");
 assert.deepEqual(b.report.separate,[0,1]);assert.equal(b.withdraw([4]).result,"no");
 assert.equal(b.withdraw([4,5]).result,"open");
 assert.deepEqual(b.report.withdrawals,[{ids:[4,5],kept:[],result:"open",checks:["open","open","open"]}])
});
test("same report as the answer, guessed facts, labels and preference cannot prime the prompt",()=>{
 const a=P.review({...doc(),observed:["guessNo","yes","guessYes"],links:[12,12,0],favorite:"yes",claims:["Boss says no","Copy","My belief"]});
 assert.deepEqual(a.report.withheld,[3]);assert.deepEqual(a.report.unverified,[1,5]);
 assert.deepEqual(a.session.observed,P.review(doc()).session.observed);
 assert.throws(()=>P.review({...doc(),links:[2,0,21]}));
 assert.throws(()=>a.withdraw([1]))
});
test("prevent simple disguised copies without equating different measurements",()=>{
 for(const copy of ["fit.","FIT\u200c","\ufefffi\u200bt  . ","ＦＩＴ！","?\u200d"])
  assert.throws(()=>P.review({...doc(),claims:["Fit",copy,"other"]}),/different name/);
 assert.doesNotThrow(()=>P.review({...doc(),claims:["Fit","1.1 m","11 m"]}))
});
test("all three overlap yet no observation is common",()=>{
 const a=inspect([3,5,7],[[3,5,1],[5,7,1],[3,7,1]]);
 assert.deepEqual(a.yes,[[3,5],[3,7],[5,7]]);assert.deepEqual(a.cuts,a.yes);
 assert.deepEqual(a.shared,[]);assert.equal(a.separate,null)
});
test("the first proof can hide the only disjoint pair, collapsing linked reports removes it",()=>{
 const d={...doc(),claims:["Claim","A","B","C","D"],checkable:Array(5).fill(true),
  observed:Array(5).fill("yes"),rules:[[3,5,1],[3,7,1],[5,9,1]]};
 const a=P.review(d),b=P.review({...d,links:[0,1,1,0,0]});
 assert.deepEqual(a.report.separate,[1,2]);assert.deepEqual(a.report.cuts,[[3,5],[3,9],[5,7]]);
 assert.equal(b.report.separate,null);assert.deepEqual(b.report.yes,[[511]]);
 assert.deepEqual(b.report.shared,[511]);assert.deepEqual(b.report.sources[511],[3,5]);
 assert.equal(b.withdraw([511]).result,"open");assert.equal(b.session.observed.result,"yes")
});
test("several conflicts elsewhere suspend the answer until all are resolved",()=>{
 const a=inspect([1,3,4,7,8],[]);
 assert.equal(a.base,"conflict");assert.deepEqual(a.cuts,[]);
 assert.deepEqual(a.repairs,[[3,7],[3,8],[4,7],[4,8]]);
 const b=P.review({...doc(),rules:[[3,1],[5,2]],observed:["open","yes","yes"]});
 assert.equal(b.session.observed.result,"conflict");
 assert.deepEqual(b.report.withdrawals.map(x=>x.result),["no","yes"]);
 const c=P.review({...doc(),observed:["open","conflict","no"],links:[0,1,0]});
 assert.deepEqual(c.report.repairs,[[511]]);assert.equal(c.withdraw([511]).result,"open")
});
test("unfounded cycles, true negatives, duplicate rules and dominated evidence",()=>{
 const rules=[[3,1],[1,3],[6,4],[4,2],[6,9,2],[6,4]];
 assert.deepEqual(inspect([],rules).yes,[]);
 assert.deepEqual(inspect([6,9],rules).no,[[6]]);
 assert.deepEqual(inspect([6,9],rules,2).yes,[[6]]);
 assert.deepEqual(inspect([6,9],[...rules].reverse()),inspect([9,6],rules));
 assert.throws(()=>inspect([],[],0))
});
test("pathological families stop with no partial verdict",()=>{
 const facts=[],rules=[];let acc=1;
 for(let k=1;k<=18;k++){
  const x=6*k+1;facts.push(x,x+2);rules.push([x,x+4],[x+2,x+4]);
  if(k===1)acc=x+4;
  else {rules.push([acc,x+4,201+2*k]);acc=201+2*k}
 }
 assert.throws(()=>inspect(facts,rules,acc),/Too many/)
});
test("pinned training tally conserves each overlapping and disjoint class",()=>{
 const c=require("../premise-study.json").counts;
 assert.equal(c.questions,c.open+c.decided);
 assert.equal(c.several,c.pair+c.severalShared+c.noPairOrCommon);
 assert.equal(c.decided,c.pair+c.oneRemoval+c.noPairOrCommon);
 assert.equal(c.questions,69388)
});
