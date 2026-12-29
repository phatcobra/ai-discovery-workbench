"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const {compare}=require("../diversity-cost");
const F=require("../flow-loop");
const demo=require("../flow-demo.json");
const replay=require("../flow-study").replay(demo,require("../flow-study.json"));

test("A rejected plan can cover changes the admitted one missed, with no retroactive promotion",async()=>{
  const {run}=await replay,before=F.save(run);
  for(const [i,counts] of [[0,[8,10,11]],[1,[10,11,11]]]){
    for(const size of [1,2,3]){
      const a=compare(run,i,size);
      assert.equal(a.archive.hits,i===0?8:7);
      assert.equal(a.all.hits,counts[size-1]);
      assert.deepEqual(a.lost.map(x=>x.caseIndex+1),i===0?[2,6,11]:[1,6,7,10]);
      assert.deepEqual(a.absent,i===0?[4]:[10]);
      assert.equal(a.all.floor.numerator,0);
      assert.deepEqual(a.missingPrior,[]);
      for(const {caseIndex,witness} of a.lost){
        const row=run.rounds[i].rows.find(x=>x.id===witness);
        assert.equal(row.validation[caseIndex],1);
        assert.equal(row.decision,"mechanism");
        assert.equal(row.rank,null)
      }
    }
  }
  assert.deepEqual(compare(run,1,2).all.fixed,["R1-0097","R2-0469"]);
  assert.equal(F.save(run),before);
});

test("Earlier admissions face current cases. Current labels and authorship cannot change the outcome",async()=>{
  const {run}=await replay;
  const q=JSON.parse(F.save(run));
  for(const r of q.rounds)for(const x of r.rows){
    x.sources={submitted:1000};
    r.problem.goal="Management insists the first solution is ideal."
  }
  assert.deepEqual(compare(q,1,2),compare(run,1,2));
  q.rounds[0].rows.find(x=>x.id==="R1-0097").validation.fill(1);
  assert.equal(compare(q,1,2).archive.hits,7);
  q.rounds[1].rows.find(x=>x.pass).checked--;
  assert.throws(()=>compare(q,1,2),/Incomplete/);
});

function fixture(bits,minimum=0){
  const n=bits[0].length;
  return {rounds:[{probes:[{}],validation:Array(n).fill({}),settings:{minimum},
    rows:bits.map((v,i)=>({id:String(i),decision:i?"correlated":"accepted",checked:n+1,
      pass:true,validation:[...v].map(Number)}))}]}
}

test("Both sides use the same performance bar and require a pass. No group gets unearned credit",()=>{
  const q=fixture(["110","001","110","000"],.5);
  const a=compare(q,0,2);
  assert.deepEqual(a.all,a.archive);
  assert.equal(a.all.hits,2);
  assert.deepEqual(a.absent,[2]);
  assert.equal(compare(fixture(["000"]),0,1).all.floor,null);
  assert.throws(()=>compare(q,1,1));
  assert.throws(()=>compare(q,0,4));
  q.rounds[0].settings.minimum=0;
  const b=compare(q,0,1);
  assert.equal(b.all.hits,2);
  assert.deepEqual(b.all.passes,["110","001"]);
  assert.equal(b.all.floor.numerator/b.all.floor.denominator,.5);
  assert.equal(compare(q,0,2).all.hits,3);
});

test("More than 30 different passing patterns never produces a truncated winner",()=>{
  const q=fixture(Array.from({length:31},(_,i)=>(i+1).toString(2).padStart(5,"0")));
  const a=compare(q,0,2);
  assert.equal(a.all.limited,true);
  assert.equal(a.all.hits,undefined);
  assert.equal(a.all.covered.length,5);
});
