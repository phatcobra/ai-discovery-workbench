"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict");
const replay=require("../transfer-check.js");
const record=require("../transfer-results.json");
test("Independent integer replay of all five strategies, workshop separate",()=>{
  assert.equal(replay(record),11616);
  assert.equal(record.remote.summary.total,11520);
  assert.equal(record.remote.summary.verdict,"inconclusive");
});
test("Refuse changed actions, labels, duplicates, training contamination and edited totals",()=>{
  for(const mutate of [
    p=>{p.rows[0][2][0]=9},
    p=>{p.rows[0][1][0]=!p.rows[0][1][0]},
    p=>{p.rows[0]=p.rows[1]},
    p=>{p.rows[0][0]=p.x[0]},
    p=>{p.scores[2]++},
    p=>{p.rows.pop()}
  ]){
    const p=structuredClone(record.remote.results[1]);
    mutate(p);
    assert.throws(()=>replay({...record,remote:{...record.remote,results:[record.remote.results[0],p,...record.remote.results.slice(2)]}}));
  }
});
test("The two kitchen examples show the exact same disagreement with opposite outcomes",()=>{
 const p=record.remote.results.find(r=>r.id==="P024");
 for(const i of [0,9]){
   const [x,y,a]=p.rows[i];
   assert.deepEqual(a,[2,0,0,0,0]);
   assert.equal(y[2],!i); assert.equal(y[0],!!i);
   assert.equal(x[0]>=35,!!i);assert.equal(x[2]>=25,!i);
 }
});
