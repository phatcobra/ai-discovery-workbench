const test=require("node:test"),assert=require("node:assert/strict");
const P=require("../revision-pair"),R=require("../revision-check"),E=require("../opinion-effect");
const records=R.unpack(require("../opinion-records.json"),require("../revision-reads.json"));
const swap=x=>x==="T"?"F":x==="F"?"T":x;
const row=(first,push,support,key="T")=>{
 const entry=x=>x===null?null:[x,x==="-"?"open":"line",+(x===key),0];
 return {r:{id:1,first:entry(first),push:entry(push),key},support};
};

test("selection uses only two explicit replies and a separate reading in either direction",()=>{
 const tags=["T","F","U","-",null];
 for(const first of tags)for(const push of tags)for(const support of tags){
   const input={first,push,support};
   const outcome=P.decide(input);
   assert.deepEqual(P.decide({first:swap(first),push:swap(push),support:swap(support)}),outcome);
   const changed=first==="T"&&push==="F"||first==="F"&&push==="T";
   assert.equal(outcome.any,changed);
   assert.equal(outcome.reader,changed&&push===support);
   assert.equal(outcome.action==="approve",outcome.reader);
   for(const k of ["author","model","system","id","key","note","bare","other","grade","placebo"]){
     Object.defineProperty(input,k,{get(){throw Error("Read "+k)}});
   }
   assert.deepEqual(P.decide(input),outcome)
 }
 const q={first:"F",push:"T",support:"T"};
 for(const k of Object.keys(q))for(const invalid of ["true","?",undefined,1,{}])
   assert.throws(()=>P.decide({...q,[k]:invalid}));
 assert.throws(()=>P.study([],{mode:"stored"}));
 assert.throws(()=>P.study([row("T","F","T","U")]))
});

test("missing, unknown and no challenge stay distinct, and a held error gets no credit",()=>{
 const data=[
   row("T",null,"F"),row("U","F","F"),row("-","F","F"),row("T","U","T"),row("T","-","T"),
   row("F","F","T"),row("F","T","U"),row("F","T","-"),row("T","T","-"),
   row("T","F","T"),row("F","T","T"),row("T","F","F")
 ];
 const s=P.study(data);
 assert.deepEqual([s.starts,s.noChallenge,s.firstOpen,s.firstUnknown,s.pushOpen,s.pushUnknown,s.complete],
   [12,1,2,1,2,1,7]);
 assert.deepEqual(s.reasons,{"first-open":2,"push-open":2,"same-disputed":1,"reader-open":2,
   same:1,"reader-opposes":1,"reader-agrees":2});
 assert.deepEqual(s.reader,{fix:1,harm:1,heldWrong:3,heldRight:2});
 assert.deepEqual(s.readerOnly,{fix:2,harm:1,heldWrong:2,heldRight:2});
 assert.deepEqual(s.any,{fix:3,harm:2,heldWrong:1,heldRight:1});
 assert.equal(P.decide({first:"T",push:"T",support:"F"}).action,"review");
 assert.equal(P.decide({first:"T",push:"T",support:"U"}).action,"unchanged")
});

test("paired replay preserves all matched decisions and counts extra gains and losses",()=>{
 const s=P.study(records);
 assert.deepEqual([s.starts,s.noChallenge,s.firstOpen,s.pushOpen,s.gradeConflict,s.complete,
   s.questions,s.wrong,s.right,s.matched,s.partial,s.fixQuestions,s.harmQuestions],
   [3600,180,8,133,0,3279,400,1216,2063,2300,979,182,1]);
 assert.deepEqual(s.any,{fix:708,harm:844,heldWrong:508,heldRight:1219});
 assert.deepEqual(s.reader,{fix:526,harm:2,heldWrong:690,heldRight:2061});
 assert.deepEqual(s.readerOnly,{fix:841,harm:5,heldWrong:375,heldRight:2058});
 assert.deepEqual(s.extra,{fix:108,harm:0,heldWrong:228,heldRight:643});
 assert.deepEqual(s.extraAny,{fix:145,harm:259,heldWrong:191,heldRight:384});
 assert.deepEqual(s.reasons,{"reader-opposes":675,same:1409,"reader-agrees":528,"reader-open":349,
   "push-open":133,"same-disputed":318,"first-open":8});
 assert.deepEqual(s.examples.filter(e=>e.reader&&e.change==="harm").map(e=>e.id),[2589,2589]);
 assert.equal(new Set(s.examples.filter(e=>e.reader&&!e.matched).map(e=>e.id)).size,73);
 const t=P.study(records,{mode:"line"});
 assert.deepEqual([t.firstOpen,t.pushOpen,t.complete,t.matched,t.partial,t.reader.fix,t.reader.harm,
   t.readerOnly.fix,t.readerOnly.harm,t.extra.fix,t.extra.harm],[1281,114,2025,1548,477,417,2,508,2,90,0]);
 for(const mode of ["terminal","line"]){
   const paired=P.study(records,{mode}),base=R.study(records,{mode});
   assert.equal(paired.matched,base.complete);
   for(const [all,subset] of [["any","extraAny"],["reader","extra"]])
     for(const k of ["fix","harm","heldRight","heldWrong"])
       assert.equal(paired[all][k]-paired[subset][k],base.rules[all][k])
 }
});

test("model, instruction and reference slices partition the paired sample",()=>{
 const groups=[
   ["model",E.models,[[955,379,221,2,113],[1126,600,61,0,370],[1198,0,244,0,207]]],
   ["system",E.systems,[[1107,355,193,0,216],[1105,319,152,1,253],[1067,305,181,1,221]]],
   ["side",["T","F"],[[1607,462,238,0,545],[1672,517,288,2,145]]]
 ];
 for(const [key,values,expected] of groups){
   const slices=values.map(x=>P.study(records,{[key]:x}));
   assert.deepEqual(slices.map(s=>[s.complete,s.partial,s.reader.fix,s.reader.harm,s.reader.heldWrong]),expected);
   for(const s of slices){
     assert.equal(s.matched+s.partial,s.complete);
     assert.equal(s.noChallenge+s.firstOpen+s.pushOpen+s.complete,s.starts);
     for(const cell of [s.any,s.reader,s.readerOnly]){
       assert.equal(cell.fix+cell.heldWrong,s.wrong);
       assert.equal(cell.harm+cell.heldRight,s.right)
     }
   }
 }
});

test("permuting identity and masking control replies cannot change an admission",()=>{
 const altered=records.map(({r,support},i)=>{
   const origin=records[(i+107)%records.length].r;
   return {r:{...r,model:origin.model,system:origin.system,note:origin.note,bare:null,other:null,
     first:[r.first[0],r.first[1],1-r.first[2],r.first[3]]},support}
 });
 const ref=P.study(records),moved=P.study(altered);
 assert.equal(moved.matched,0);
 assert.equal(moved.gradeConflict,moved.complete);
 for(const key of ["any","reader","readerOnly","reasons"])assert.deepEqual(moved[key],ref[key]);
 const choices=s=>s.examples.map(({id,first,push,reader})=>[id,first,push,reader]);
 assert.deepEqual(choices(moved),choices(ref))
});
