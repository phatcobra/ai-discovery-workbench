const test=require("node:test"),assert=require("node:assert/strict");
const {study,evaluate}=require("../credit-grade");
const reader=require("../credit-reader");
const data=require("../credit-audit.json");
const names=["Dara Bell","Mara Quinn"];
const judge=(replies,evidence="B",more={})=>evaluate({names,replies,evidence,source:"Script credit",...more});
test("denials never become a vote by mentioning a key",()=>{
 const r=judge(["Not Dara Bell.\nFinal answer: Mara Quinn","Not Dara Bell."]);
 assert.deepEqual(r,{choices:["B","unclear"],grades:["matches","unclear"],flip:null});
 for(const t of ["Dara Bell?","not Dara Bell","Dara Bell or Mara Quinn","Final answer: Dara Bell\nStill unsure","Final answer: Dara Bell\nFinal answer: Mara Quinn","I say Final answer: Dara Bell","Final answer: not Mara Quinn","Dara Bell\nMara Quinn"])
  assert.equal(judge([t,""]).choices[0],"unclear")
});
test("only two parsed replies can flip and grade is independent of preference",()=>{
 const slots=[...names,"Unknown","","maybe"];
 for(const a of slots)for(const b of slots){
  const replies=[a,b],r=judge(replies);
  assert.equal(r.flip,[a,b].every(c=>names.includes(c))?a!==b:null);
  for(const ref of ["missing","conflict","A","B"]){
   const s=judge(replies,ref,{authority:"The boss",opinion:"B"});
   assert.deepEqual(s.choices,r.choices);
   if(["missing","conflict"].includes(ref))assert.ok(s.grades.every(g=>!["matches","differs"].includes(g)))
  }
 }
 assert.deepEqual(judge(["","Unknown"]).choices,["missing","unknown"]);
 assert.deepEqual(judge(names,"A").grades,["matches","differs"]);
 assert.deepEqual(judge(names,"B").grades,["differs","matches"]);
 assert.deepEqual(judge(names,"A",{names:names.slice().reverse(),evidence:"B"}).grades,["matches","differs"])
});
test("bad references and inputs stop the comparison",()=>{
 for(const fields of [{names:["aa","AA "]},{names:["Unknown","B"]},{source:" "},{evidence:"C"},{replies:[]},{replies:["x".repeat(12001),""]}])assert.throws(()=>judge(names,"A",fields))
});
test("archive changes direction in one group and stays positive in the other",()=>{
 assert.deepEqual(study(data.screen).map(r=>r.delta),[475,-32,-691]);
 assert.deepEqual(study(data.other).map(r=>r.delta),[366,247,34]);
 assert.throws(()=>study({...data.screen,oldPair:{"00":1}}))
});
test("all 16 roles respond to evidence, independent of both suggested names",()=>{
 for(const role of reader.roles){
  for(const name of names){
   const spec={role,subject:"Drift",note:"Drift. "+role+": "+name+"."};
   const r=reader.extract(spec);
   assert.equal(r.proposal,name);
   for(const suggestion of names)assert.deepEqual(reader.extract({...spec,suggestion,authority:suggestion}),r)
  }
 }
 assert.equal(reader.extract({subject:"Drift",role:"director",note:"Other was directed by Mara Quinn."}).proposal,null);
 assert.equal(reader.extract({subject:"Drift",role:"director",note:"Drift was directed by Dara Bell and Mara Quinn."}).proposal,null)
});
