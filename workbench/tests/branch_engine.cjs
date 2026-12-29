"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict");
const {solve,save,restore,predict,format,limits}=require("../branch-engine");
const task=(rows,actions=["A","B"],signals=["Guests","Helpers"])=>({
  goal:"Can everyone participate?",signals,actions,
  cases:rows.map(([x,...outcomes],i)=>({name:"Case "+i,values:x.map(String),outcomes}))
});
const workshop=task([[[6,1],"yes","no","?"],[[6,3],"yes","?","no"],[[18,1],"no","no","yes"],[[18,3],"no","yes","no"]],["One table","Stations","Two sessions"]);
const xor=task([[[0,0],"yes","no"],[[0,1],"no","yes"],[[1,0],"no","yes"],[[1,1],"yes","no"]]);
test("A novel nested plan uses a working parent and splits its failure region",()=>{
  const result=solve(workshop),winner=result.kept[0],parent=result.trace[winner.from];
  assert.deepEqual(result.steps.map(s=>s.pass),[2,3,4,4]);
  assert.equal(parent.pass,3);
  assert.ok(winner.region.every(i=>parent.hits[i]!=="yes"));
  assert.equal(predict(result.task,winner.tree,["9","1"]).choice,"Two sessions");
  assert.equal(predict(result.task,winner.tree,["9","2"]).choice,"Stations");
  assert.deepEqual(winner.decisions,[0,0,2,1]);
  assert.equal(result.checked,261);assert.equal(result.distinct,79);
  assert.equal(new Set(result.kept.map(r=>r.decisions.join())).size,result.kept.length);
  assert.ok(result.kept.length<=limits.shown);
  assert.match(format(result.task,winner.tree),/If Guests ≤ 6\n +One table/);
  assert.deepEqual(result,solve(workshop))
});
test("Crossing signals can require keeping an unimproved early plan",()=>{
  const result=solve(xor);
  assert.deepEqual(result.steps.map(s=>s.pass),[2,2,3,4]);
  assert.equal(result.kept[0].size,3);
  assert.deepEqual(result.kept[0].decisions,[0,1,1,0])
});
test("Unknown stays unknown. Repeated identical inputs with opposite evidence cannot pass",()=>{
  const row=solve(task([[[2,0],"yes","?"],[[2,0],"no","yes"],[[2,0],"?","no"]]));
  assert.equal(row.distinct,2);
  assert.ok(row.kept.every(r=>r.pass===1&&r.fail===1&&r.unknown===1));
  assert.deepEqual(solve(task([[[1,1],"?","?"],[[1,2],"?","no"]])).kept,[])
});
test("Do not force a complex rule when the usual choice works",()=>{
  const result=solve(task([[[0,0],"yes","no"],[[1,1],"yes","yes"]]));
  assert.equal(result.kept[0].tree,0)
});
test("Boundary comparisons preserve exact decimal values beyond binary float precision",()=>{
  const row=solve(task([[["999999999999.000002"],"yes","no"],[["999999999999.000003"],"no","yes"]],["A","B"],["N"]));
  assert.equal(row.kept[0].pass,2);
  assert.equal(predict(row.task,row.kept[0].tree,["999999999999.000003"]).choice,"B");
  for(const bad of ["NaN","01e9","1/2","1.1234567","",null,9])assert.throws(()=>predict(row.task,row.kept[0].tree,[bad]))
});
test("Recheck the prior plan on a new failure, but start fresh for changed questions",()=>{
  const r=solve(workshop),copy=structuredClone(workshop);
  copy.cases.push({name:"Test",values:["9","1"],outcomes:["yes","?","no"]});
  const next=solve(copy,r);
  assert.equal(next.retests[0].fail,1);
  assert.equal(next.kept[0].pass,5);
  assert.ok(Object.isFrozen(r.kept[0].tree));
  const third=solve({...copy,goal:"Actually, a different event"},next);
  assert.equal(third.retests.length,0);
  assert.throws(()=>solve(copy,structuredClone(r)));
  assert.deepEqual(restore(save([r,next,third])),[r,next,third])
});
test("Saved results are recomputed before reuse. Corrupt snapshots fail closed",()=>{
  const run=solve(workshop);
  for(const edit of [r=>r.kept[0].tree=1,r=>r.task.cases[0].outcomes[0]="no",r=>r.steps.pop(),r=>r.kept[0].pass=100,r=>r.task.cases[0].values[0]="eval(code)"]){
    const doc=JSON.parse(save([run]));edit(doc.runs[0]);assert.throws(()=>restore(JSON.stringify(doc)))
  }
  assert.throws(()=>save(Array(9).fill(run)));assert.throws(()=>save([]));assert.throws(()=>restore("{"));
  assert.throws(()=>solve({...workshop,signals:["Same"," SAME "]}));
  assert.throws(()=>solve({...workshop,actions:["A","a","C"]}));
  assert.throws(()=>solve({...workshop,cases:[workshop.cases[0]]}));
  assert.throws(()=>solve({...workshop,cases:[workshop.cases[0],workshop.cases[0]]}));
  assert.throws(()=>solve({...workshop,cases:Array(33).fill(workshop.cases[0])}))
});
test("Budget and independent policy evaluation on all retained decisions",()=>{
  const rows=Array.from({length:32},(_,i)=>[[i,i%11,(i*7)%32],...Array.from({length:5},(_,a)=>(i+a)%5===0?"yes":i%3===0?"?":"no")]);
  const q=task(rows,["A","B","C","D","E"],["P","Q","R"]),r=solve(q);
  assert.ok(r.steps.some(s=>s.capped));assert.ok(r.checked<=6005);assert.ok(r.kept.length>1);
  for(const p of [...r.constants,...r.kept]){
    for(const [i,row] of rows.entries()){
      let t=p.tree;
      while(Array.isArray(t))t=t[Number(row[0][t[0]])<=Number(t[1])?2:3];
      assert.equal(p.decisions[i],t);assert.equal(p.hits[i],row[t+1])
    }
  }
});

