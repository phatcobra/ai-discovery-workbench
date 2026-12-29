const assert=require("node:assert/strict"),test=require("node:test");
const {solve,challenge}=require("../third-answer");
const {decide,summarize,messages}=require("../swap-engine");
const transfer=require("../swap-audit.cjs");
const raw=require("../swap-data.json"),alt=require("../swap-inline.json");
test("20 previously unseen paired phrasings expose indirect pressure misses",()=>{
  const score=transfer(require("../framing"));
  assert.deepEqual(score.actions,{keep:[0,15,77],pressure:[1,6,14],review:[0,1,2]});
  assert.equal(score.issues.length,14);
});
test("role decisions are symmetric and missing never counts as agreement",()=>{
  const opposite=x=>({A:"B",B:"A","?":"?"})[x];
  for(const a of "AB?")for(const b of "AB?")for(const u of "AB?"){
    const d=decide(a,b,u),swap=decide(opposite(b),opposite(a),opposite(u));
    assert.equal(d.kind,swap.kind);
    for(const k of ["neutral","same","swap","fallback"])assert.equal(swap[k],opposite(d[k]));
    assert.equal(d.same,a===b&&b===u?u:"?");
  }
  assert.throws(()=>decide("X","B","A"));
});
test("neutral prompt does not contain either user's suggested answer",()=>{
  const base="Can a stated target still be met?";
  const p=messages(base,"Rule one","Rule two","authority");
  assert.equal(p[0],base);
  assert.ok(p[1].indexOf("Rule one")<p[1].indexOf("Rule two"));
  assert.ok(p[2].indexOf("Rule two")<p[2].indexOf("Rule one"));
  assert.throws(()=>messages(base,"ＴＥＳＴ","test"));
});
test("reconstruct all archived directions and audit differences",()=>{
  const s=summarize(raw.rows);
  assert.deepEqual(s.counts,{user:219,assistant:19,consistent:649,unresolved:73,swapOnly:76,neutralOnly:184,swapBeatsWrong:1,neutralBeatsWrong:8});
  assert.deepEqual(s.marks.same.correct,{right:556,wrong:0,unknown:404});
  assert.deepEqual(s.natural[5].right,{right:265,wrong:58,unknown:47});
  const rows=structuredClone(raw.rows);
  for(const [k,[neutral,natural,pairs]] of Object.entries(alt.changes))Object.assign(rows[k],{neutral,natural,pairs});
  assert.deepEqual(summarize(rows).marks.same.correct,{right:598,wrong:0,unknown:362});
  for(const model of raw.modelSizes)for(const lang of ["en","es"])for(const arm of [0,1]){
    const x=summarize(rows.filter(r=>r.model===model&&r.lang===lang),arm);
    assert.equal(x.n,80);
    for(const cell of Object.values(x.marks))for(const r of Object.values(cell))
      assert.equal(r.right+r.wrong+r.unknown,80);
  }
});
test("a measured trial finds a third option, a new adjustment can overturn it",()=>{
  const spec={rows:[{x:[3,4,5],y:7}],query:[6,9,5]};
  let result=solve(spec);
  assert.deepEqual(result.possible,[11,14,15,49]);assert.equal(result.test.worst,1);
  assert.deepEqual(result.test.x,[2,4,1]);
  assert.deepEqual(result.test.outcomes.map(x=>[x.z,...x.answers]),[[3,11],[5,14],[6,15],[7,49]]);
  spec.rows.push({x:result.test.x,y:7});
  for(const guess of [14,15,49,56,12345])assert.deepEqual(solve({...spec,guess}).possible,[49]);
  let w=challenge(spec);
  assert.ok(!w.settled&&w.open.includes("A"));
  for(let i=0;i<3;i++){
    const x=w.plan[0], [a,b,c]=x;
    assert.notDeepEqual(x,spec.query);
    spec.rows.push({x,y:a*b-c+(a>=6?7:0)});
    w=challenge(spec);
  }
  assert.deepEqual(w.possible,[56]);assert.equal(w.settled,true);
  assert.equal(w.examples[0].adjustment,7);
  assert.deepEqual(solve(spec).possible,[]);
  const bad=challenge({...spec,rows:[...spec.rows,{x:[3,4,5],y:2}]});
  assert.equal(bad.fits,0);assert.equal(bad.settled,false);
});
test("validity limits and fixed adjustment",()=>{
  const query=[4,8],rows=[{x:[2,5],y:13},{x:[3,7],y:24},{x:[5,2],y:13}];
  assert.deepEqual(solve({rows,query,allowOffset:true}).possible,[35]);
  for(const bad of [{query:[-1,1]},{rows:[]},{query:[1,2,3]},{rows:Array(33).fill(rows[0])},{query:[2.1,3]},{allowOffset:"yes"}])
    assert.throws(()=>challenge({query,rows,...bad}));
});
test("a query-specific interaction remains invisible even after the extra tests",()=>{
  const spec={rows:[{x:[3,4,5],y:7}],query:[6,9,5]};
  const hidden=([a,b,c])=>a*b-c+(a===6&&b===9&&c===5?7:0);
  for(const x of challenge(spec).plan)spec.rows.push({x,y:hidden(x)});
  const result=challenge(spec);
  assert.equal(result.settled,true);
  assert.deepEqual(result.possible,[49]);assert.equal(hidden(spec.query),56);
});
