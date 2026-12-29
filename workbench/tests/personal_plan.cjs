"use strict";
const assert=require("node:assert/strict");
const engine=require("../personal-plan.js");
const {solve,verify,restore,version}=engine;
const rule=(name,op="",target="")=>({name,op,target});
const item=(name,min,max,...values)=>({name,min:String(min),max:String(max),values});
const base={
  title:"Small packs",metrics:[rule("Cost","=",".30"),rule("Count",">=","2")],
  items:[item("A",0,3,"0.1","1"),item("B",0,2,"+.2","1")],
  goal:0,direction:"min",blocks:[]
};
const first=solve(base);
assert.deepEqual(first.best.map(w=>w.counts),[[1,1],[3,0]]);
assert.equal(first.tied,2);
assert.deepEqual(first.best[0].totals,["0.3","2"]);
const refined={...base,blocks:[[1,1]]};
const next=solve(refined);
assert.equal(next.passed,1);
assert.deepEqual(next.best[0].counts,[3,0]);
assert.deepEqual(verify(refined,[1,1]),{counts:[1,1],totals:["0.3","2"],failed:[],blocked:true,ok:false});
assert.deepEqual(verify(base,[0,0]).failed,[0,1]);
for(const q of [[1],[-1,1],[4,0],[2,0.5],["1",0]])assert.throws(()=>verify(base,q));
const impossible=solve({...base,blocks:[[1,1],[3,0]]});
assert.equal(impossible.passed,0);
assert.equal(impossible.tied,0);
assert.deepEqual(impossible.best,[]);
assert.deepEqual(impossible.misses[0].totals,["0.2","1"]);
const excluded=solve({...base,items:[item("Only",3,3,".1","1")],blocks:[[3]]});
assert.equal(excluded.blocked,excluded.tested);
assert.equal(excluded.passed,0);
assert.deepEqual(excluded.misses,[null,null]);

// Independent integer oracle. Direct substitution tests mixed signs, offsets,
// ties, exclusions, unbounded measurements and all supported comparisons.
for(const cap of [0,5,14])for(const demand of [1,5,15])for(const direction of ["min","max"])for(const goal of [0,2]){
  const plan={...base,direction,goal,blocks:[[1,1,2],[2,0,2]],
    metrics:[rule("Expense","<=",String(cap)),rule("Units",">=",String(demand)),rule("Score"),rule("Fixed","=","2")],
    items:[item("X",1,5,"3","1","-1","0"),item("Y",0,6,"-1","2","1","0"),item("Z",2,2,"1","1","0","1")]};
  const rows=[],failures=[0,0,0,0];
  for(let x=1;x<=5;x++)for(let y=0;y<=6;y++){
    if(x+y===2)continue;
    const cost=3*x-y+2,units=x+2*y+2;
    if(cost>cap)failures[0]++;
    if(units<demand)failures[1]++;
    if(cost<=cap&&units>=demand)rows.push({counts:[x,y,2],totals:[cost,units,y-x,2].map(String),ok:true,blocked:false,failed:[]});
  }
  rows.sort((a,b)=>(a.totals[goal]-b.totals[goal])*(direction==="min"?1:-1));
  const r=solve(plan);
  assert.equal(r.tested,35);
  assert.equal(r.blocked,2);
  assert.deepEqual(r.failures,failures);
  assert.equal(r.passed,rows.length);
  assert.equal(r.tied,rows.filter(row=>row.totals[goal]===rows[0].totals[goal]).length);
  assert.deepEqual(r.best,rows.slice(0,6));
}

const large={...base,metrics:[rule("Net")],items:[item("Big",9999,9999,"999999999999.999999999"),item("Small",0,1,"-.000000001")]};
assert.deepEqual(solve(large).best[0].totals,["9998999999999999.99999"]);
const boundary={...base,metrics:[rule("Net")],items:[item("A",0,9999,"0"),item("B",0,4,"0")]};
const all=solve(boundary);
assert.equal(all.tested,50000);
assert.equal(all.tied,50000);
assert.equal(all.best.length,6);
assert.throws(()=>solve({...boundary,items:[boundary.items[0],item("B",0,5,"0")]}),/50,000/);
for(const invalid of [
  {goal:2},{direction:"up"},{metrics:[]},{items:[]},{blocks:[[1,1],[1,1]]},{blocks:[[0]]},{blocks:[[0,"1"]]},
  {extra:1},{items:[base.items[0],item("Ａ",0,1,"1","1")]},{items:[item("A",2,1,"1","1")]},
  {items:[item("A",0,10000,"1","1")]},{items:[item("A",0,1,"1")]},
  {metrics:[rule("M",">","1"),rule("N")]},{metrics:[rule("M","","1"),rule("N")]},
  ...["1e2","NaN","",0.2,".1234567891","1234567890123","1,000"].map(v=>({items:[item("A",0,1,v,"1")]}))
])assert.throws(()=>solve({...base,...invalid}));

const saved={version,runs:[first,next,impossible]};
assert.deepEqual(restore(JSON.parse(JSON.stringify(saved))),saved.runs);
for(const edit of [
  f=>f.version="future", f=>f.runs=Array(13).fill(first),
  f=>f.runs[0].best[0].totals[0]="0", f=>f.runs[1].plan.blocks=[],
  f=>f.runs[1].best[0].counts[0]=99, f=>f.runs[2].misses[0].ok=true,
  f=>f.runs[0].plan.__extra="unexpected",f=>f.runs[0].passed++
]){
  const file=structuredClone(saved);
  edit(file);
  assert.throws(()=>restore(file));
}
console.log("Personal plan checks passed, including 36 independent integer searches and the 50,000-mix boundary.");
