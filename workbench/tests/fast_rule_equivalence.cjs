"use strict";
// Synthetic development fixtures only. Use the original optimizer as the
// reference for tie counts, witness order and the first diagnostic challenge.
const test=require("node:test"),assert=require("node:assert/strict");
const original=require("../rule-set"),fast=require("../rule-fast");
const make=(rows)=>({
  goal:"Choose a layout", signals:rows[0][0].map((_,i)=>"Signal "+i),
  actions:rows[0][1].map((_,i)=>"Layout "+i),
  cases:rows.map(([values,outcomes],i)=>({name:"Trial "+i,values:values.map(String),outcomes}))
});
const signed=make(Array.from({length:32},(_,i)=>{
  const n=i%4;
  return [[2*n,2*n,2*n], n%2?["no","?","yes"]:["yes","yes","no"]];
}));
const mixed=make([
  [[0,0,1],["yes","no","?","yes","no"]],
  [[0,0,1],["no","?","yes","no","?"]],
  [[1,2,4],["yes","no","no","?","no"]],
  [[2,1,2],["?","yes","no","?","yes"]],
  [[4,4,0],["no","?","yes","no","yes"]],
  [[4,1,2],["no","?","no","yes","no"]],
  [[5,0,1],["yes","yes","no","?","no"]]
]);
const options=[{}, {gaps:false}, {gaps:true,witness:false}, {gaps:false,witness:false}];
function compare(d,queries){
  for(const mode of ["single","difference","rank"])for(const budget of [0,1,2,3]){
    const ref=original.fit(d,{mode,budget}),actual=fast.fit(d,{mode,budget});
    const where=mode+" budget "+budget;
    for(const key of ["summary","features","mode","budget"])
      assert.deepStrictEqual(actual[key],ref[key],where+" "+key);
    for(const q of queries){
      const label=where+" query "+JSON.stringify(q);
      for(const opt of options){
        // Compare entire trees and their leaf indices, even if choices agree.
        assert.deepStrictEqual(actual.predict(q,opt),ref.predict(q,opt),label+" "+JSON.stringify(opt));
      }
      assert.deepStrictEqual(actual.challenge(q),ref.challenge(q),label+" challenge");
    }
  }
}
test("signed bit 31, duplicate partitions and tied actions retain all optimal trees",()=>{
  const m=fast.fit(signed);
  // Five binary shapes, three interchangeable features at each split,
  // two possible actions in each of the two even leaves.
  assert.equal(m.summary.count,5*3**3*2**2);
  assert.deepStrictEqual(m.predict(["6","6","6"]).examples[0].indices,[3,7,11,15,19,23,27,31]);
  compare(signed,[["0","0","0"],["6","6","6"],["1","3","5"],["-1","6","7"]]);
});
test("conflicts, unknown outcomes, derived feature ties and unequal gap routes",()=>{
  compare(mixed,[["0","0","1"],["2","1","2"],["1.5","1.5","3"],["6","-1","4"]]);
  compare(make([[[0],["?","?"]],[[0],["?","?"]]]),[["0"],[".000001"]]);
});
test("sub-micro rounding must not merge distinct large gap boundaries",()=>{
  const lo="999999999999.999995",mid="999999999999.999997",hi="999999999999.999999";
  const d=make([[[lo,"-0.000001"],["yes","no"]],[[hi,"+.000001"],["no","yes"]]]);
  compare(d,[[lo,"-.000001"],[mid,"0"],[hi,"+.000001"],["-"+hi,".000002"]]);
  assert.deepStrictEqual(fast.fit(d).challenge([hi,"+.000001"]),
    {signal:0,values:[mid,"+.000001"],choices:[0,1]});
});
test("editing a returned witness, support or challenge cannot affect later lookups",()=>{
  const m=fast.fit(signed),ref=original.fit(signed),q=["1","1","1"];
  const r=m.predict(q),first=r.examples[0],c=m.challenge(q);
  r.choices[0]=99;r.outside.push(2);r.support[0][0]=-1;
  first.indices.length=0;first.tree[1]="999";first.local.yes=1000;
  c.values[0]="7";c.choices.length=0;
  assert.deepStrictEqual(q,["1","1","1"]);
  for(const opt of options)assert.deepStrictEqual(m.predict(q,opt),ref.predict(q,opt));
  assert.deepStrictEqual(m.challenge(q),ref.challenge(q));
  assert.deepStrictEqual(fast.fit(signed).predict(q),ref.predict(q));
});
test("validation errors match on fit, prediction and challenge",()=>{
  const invalid=fn=>{
    let err;
    try{fn()}catch(e){err=e}
    assert.ok(err instanceof Error,"unexpected acceptance");
    return [err.name,err.message];
  };
  const check=fn=>assert.deepStrictEqual(invalid(()=>fn(fast)),invalid(()=>fn(original)));
  for(const opt of [{budget:4},{budget:-1},{budget:1.5},{mode:"raw"}])
    check(m=>m.fit(mixed,opt));
  check(m=>m.fit({...mixed,signals:["S","s","T"]}));
  check(m=>m.fit({...mixed,cases:[...signed.cases,signed.cases[0]]}));
  for(const q of [["1","1"],["1","1","1e6"],["1","1",".0000001"],["1",2,"3"]]){
    check(m=>m.fit(mixed).predict(q));
    check(m=>m.fit(mixed).challenge(q));
  }
  for(const opt of [{witness:0},{gaps:null}])
    check(m=>m.fit(mixed).predict(["1","2","3"],opt));
});
