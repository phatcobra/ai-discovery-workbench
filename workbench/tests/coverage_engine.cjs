"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {solve,fromModels}=require("../coverage-engine");
const archive=require("../family-corrected.json");

function fixture(...rows){
  const options=["Courier","Locker","Pickup","Bus"].slice(0,rows[0].length);
  return {goal:"Deliver parcels in all listed situations",focus:0,limit:Math.min(2,options.length),options,
    situations:rows.map((r,i)=>({name:"Shift "+(i+1),source:"Dispatch log "+i,scores:[...r]}))}
}
test("Saved raw patterns need Gemma, but the limit of three permits a team without Glimmer",()=>{
  const data=fromModels(archive);
  assert.equal(data.options.length,9);
  assert.equal(data.situations.length,13);
  assert.equal(data.options[data.focus],"Muse Glimmer 30B");
  assert.ok(data.situations.every(s=>!s.name.includes("_")&&s.scores.length===9));
  assert.deepEqual(solve(data),{verdict:"optional",best:[0,1,2],without:[0,1,4],maybe:[0,1,4],
    minimum:3,allCount:3,withoutCount:1,gaps:[]});
  assert.deepEqual(solve({...data,focus:1}),{verdict:"required",best:[0,1,2],without:null,
    maybe:null,minimum:3,allCount:3,withoutCount:0,gaps:[]});
  assert.equal(solve({...data,limit:2}).verdict,"impossible");
  const row=data.situations.find(s=>s.scores.filter(v=>v==="+").length===1);
  assert.deepEqual(row.scores,["-","+","-","-","-","-","-","-","-"]);
});
test("Opposite opinions have no vote. A new result or changed limit can settle necessity.",()=>{
  const record=fixture("++-","+--");
  const original=structuredClone(record);
  const result=solve(record);
  assert.deepEqual(record,original);
  assert.equal(result.verdict,"required");
  for(const stance of ["Courier is essential","The chair says Courier is useless","My earlier answer was unknown"]){
    const edit=structuredClone(record);
    edit.goal=stance;
    edit.options[0]=stance;
    edit.situations[0].name=stance;
    edit.situations[1].source=stance;
    assert.deepEqual(solve(edit),result)
  }
  record.situations[1].scores[2]="!";
  assert.equal(solve(record).verdict,"unknown");
  assert.deepEqual(solve(record).gaps,[{s:1,i:2,score:"!"}]);
  record.situations[1].scores[2]="+";
  const counter=solve(record);
  assert.deepEqual(counter,{verdict:"optional",best:[0],without:[1,2],maybe:[1,2],gaps:[],
    minimum:1,allCount:1,withoutCount:1});
  assert.equal(solve({...record,limit:1}).verdict,"required");
});
test("Missing evidence is distinct from impossibility and verified coverage",()=>{
  const unresolved=fixture("?-","+-");
  assert.deepEqual(solve(unresolved),{verdict:"unknown",minimum:null,best:null,maybe:null,
    without:null,withoutCount:0,allCount:0,gaps:[]});
  unresolved.situations[0].scores[0]="-";
  assert.equal(solve(unresolved).verdict,"impossible");
  const absent=fixture("??");absent.situations[0].source="";
  assert.equal(solve(absent).verdict,"unknown");
  assert.deepEqual(solve(absent).gaps,[{s:0,i:1,score:"?"}]);
  // Covering the first situation forces option 1, covering the second forces
  // option 2. In the last row option 2 can be tested without resolving a conflict.
  const x=solve(fixture("++-","+-+","+!?"));
  assert.deepEqual(x.maybe,[1,2]);assert.deepEqual(x.gaps,[{s:2,i:2,score:"?"}]);
  const y=solve(fixture("++?","+?+","-??"));
  assert.deepEqual(y.maybe,[1,2]);assert.deepEqual(y.gaps,[{s:2,i:1,score:"?"}]);
  assert.deepEqual(solve(fixture("+??","+??")).maybe,[1]);
});
test("Reject empty or repeated normalized labels, malformed cells and observations without sources",()=>{
  const row=fixture("+++","---");
  for(const invalid of [null,{},[],{goal:"   "},{focus:-1},{focus:3},{focus:"2"},
    {limit:0},{limit:4},{limit:1.5},{options:["X"]},{options:["A","B","Ａ"]},
    {options:[" X  Y","x\u200b y","Z"]},{options:Array(3)},{situations:[]},{situations:Array(1)},
    {situations:[row.situations[0],{...row.situations[1],name:" SHIFT  1 "}]},
    {situations:Array.from({length:25},(_,i)=>({...row.situations[0],name:String(i)}))}]){
    assert.throws(()=>solve(!invalid||Array.isArray(invalid)||!Object.keys(invalid).length?invalid:{...row,...invalid}))
  }
  for(const scores of [["+"],["+","?","!","-"],["x","?","?"],["?","?",null],Array(3),"+++"]){
    assert.throws(()=>solve({...row,situations:[{name:"Day",source:"Check",scores}]}))
  }
  for(const v of ["+","-","!"])for(const source of ["","\u200b",0,undefined]){
    assert.throws(()=>solve({...row,situations:[{name:"Day",source,scores:[v,"?","?"]}]}))
  }
});
test("Counts only smallest teams, even with ten options and 24 situations",()=>{
  const data={options:Array.from({length:10},(_,i)=>"Option "+i),focus:0,goal:"All patterns",limit:10,
    situations:Array.from({length:24},(_,k)=>({name:String(k),source:"Log",
      scores:Array.from({length:10},(_,i)=>i%5===k%5?"+":"-")}))};
  const r=solve(data);
  assert.equal(r.minimum,5);assert.equal(r.allCount,32);assert.equal(r.withoutCount,16);
  assert.deepEqual(r.best,[0,1,2,3,4]);assert.deepEqual(r.without,[1,2,3,4,5]);
  assert.equal(solve({...data,limit:4}).verdict,"impossible");
});
test("Every two-row, three-option result matrix matches an independent set-cover calculation",()=>{
  // Ordered by cardinality then lexicographically. Fixing focus at 0 already
  // covers every column permutation of the signed score matrix.
  const teams=[[0],[1],[2],[0,1],[0,2],[1,2],[0,1,2]];
  for(let bits=0;bits<4096;bits++){
    const scores=Array.from({length:6},(_,i)=>"+-?!"[(bits>>(2*i))&3]);
    const data=fixture(scores.slice(0,3).join(""),scores.slice(3).join(""));
    const needs=t=>[0,3].map(k=>t.map(i=>scores[k+i])).filter(r=>!r.includes("+"));
    const cost=t=>needs(t).some(r=>r.every(v=>v==="-"))?Infinity:needs(t).length;
    for(const limit of [1,2,3]){
      const eligible=teams.filter(t=>t.length<=limit&&isFinite(cost(t)));
      const certain=eligible.filter(t=>!cost(t));
      const without=certain.filter(t=>!t.includes(0));
      const maybe=eligible.filter(t=>!t.includes(0)).sort((a,b)=>cost(a)-cost(b))[0]??null;
      const verdict=!eligible.length?"impossible":without.length?"optional":!certain.length||maybe?"unknown":"required";
      const r=solve({...data,limit});
      assert.equal(r.verdict,verdict);
      assert.deepEqual(r.best,certain[0]??null);
      assert.deepEqual(r.without,without[0]??null);
      assert.deepEqual(r.maybe,maybe);
      assert.equal(r.gaps.length,maybe?cost(maybe):0);
      for(const {s,i,score} of r.gaps){
        assert.ok(maybe.includes(i));assert.equal(data.situations[s].scores[i],score)
      }
      const ties=arr=>arr.filter(t=>t.length===arr[0].length).length;
      assert.equal(r.allCount,ties(certain));assert.equal(r.withoutCount,ties(without))
    }
  }
});
