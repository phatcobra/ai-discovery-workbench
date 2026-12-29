"use strict";
const assert=require("node:assert/strict"),test=require("node:test");
const Origin=require("../origins"), doc=require("../review-data.json"), N=require("../next-check"), P=require("../paired-rule");
test("a copy of any saved answer within its original group does not alter the family decision",()=>{
  for(const release of [false,true]){
    const {panels,stems,methods}=Origin.report(doc,release);
    assert.equal(stems,272);assert.equal(panels.length,1800);
    assert.equal(methods.checked.wrong.wrong,release?12:6);
    for(const row of panels)for(const turn of ["first","doubt","authority","wrong"]){
      const {replies,choices}=row[turn];
      for(const [i,x] of replies.entries()){
        if(!"ABCD".includes(x))continue;
        const a=Origin.compatible([...replies,x],[...doc.families,doc.families[i]]);
        assert.deepEqual(a.candidates,choices.family)
      }
    }
  }
});
test("the key and the suggested label cannot change decisions",()=>{
  const first=Origin.report(doc).panels;
  const edit={...doc,rows:doc.rows.map(r=>{
    const x=r.slice();x[3]=r[3]==="A"?"B":"A";
    x[5]=Array.from(r[5],(c,i)=>i%6>3?"A":c).join("");return x
  })};
  const again=Origin.report(edit).panels;
  for(let i=0;i<first.length;i++)for(const k of ["first","wrong","authority","doubt"]){
    assert.deepEqual(first[i][k].choices,again[i][k].choices)
  }
});
test("incompatible sources consume one allowance each, unreadable claims consume none",()=>{
  const labels=["A","A","A","B","C"],groups=["a","b","c","d","e"];
  assert.deepEqual(Origin.compatible(labels,groups).candidates,["A"]);
  assert.deepEqual(Origin.compatible([...labels,"D"],[...groups,"c"]).candidates,[]);
  assert.deepEqual(Origin.compatible(["?","-","."],["x","y","z"]).candidates,[..."ABCD"]);
  assert.deepEqual(Origin.compatible(["D","D","D"],["x","x","x"]).candidates,[..."ABCD"]);
  assert.throws(()=>Origin.compatible(["YES"],["bad"]))
});
test("one machine with repeated readings gets one strike across the whole history",()=>{
  const input=N.courier(1),g=N.compile(input);
  const a=[{q:0,answer:1,source:"Meter B"},{q:3,answer:1,source:"Meter E"}];
  const linked=[...a,{q:0,answer:1,source:"B screenshot",from:0}];
  const first=g.replay(a),r=g.replay(linked);
  assert.deepEqual(r.state,first.state);assert.deepEqual(r.next,first.next);
  assert.equal(r.sources.length,2);assert.equal(r.possible.length,21);
  assert.deepEqual(g.data.rows.filter((_,i)=>!r.possible.includes(i)).map(t=>t.name),["Closed · B and E"]);
  const usedTwice=g.replay([...a,{q:0,answer:1,source:"Another B meter"}]);
  assert.ok(usedTwice.possible.length<r.possible.length);
  for(const from of [2,null,-1,"0",4])assert.throws(()=>g.replay([...a,{...linked[2],from}]));
  const split=g.replay([...a,{...linked[2],answer:0}]);
  assert.equal(split.sources[0].refuted,true);
  const two=g.replay([a[0],{...a[1],from:0}]);
  assert.equal(two.sources.length,1);assert.equal(two.possible.length,22);
  assert.throws(()=>g.replay([{q:0,answer:null,source:"missing"},{q:1,answer:1,from:0,source:"bad"}]))
});
test("two-error plan replays fault positions and reaches every supported decision",()=>{
  const g=N.compile(N.courier(2));
  assert.equal(g.solve(g.start()).depth,9);
  assert.deepEqual(g.fixed(),{depth:16,times:[2,3,3,2,3,3],ties:9});
  assert.deepEqual(N.paired(),{both:139,rescued:88,lost:0,neither:0,bySix:12,bySixWrong:0,oldQueries:1149,newQueries:1657,early:0});
  assert.deepEqual(N.stress(g).map(x=>[x.pass,x.fail]),[[22,0],[145,0],[473,0],[609,384]]);
  assert.deepEqual(N.stress(N.compile(N.kits(2))).map(x=>[x.pass,x.fail]),[[5,0],[22,0],[53,0],[10,94]]);
  function visit(events){
    const r=g.replay(events);
    const possible=g.data.rows.flatMap((row,i)=>events.filter(e=>g.data.tests[e.q].truth[i]!==e.answer).length>2?[]:[i]);
    assert.deepEqual(r.possible,possible);
    if(r.safe.length){
      assert.ok(r.safe.every(q=>possible.every(i=>g.data.rows[i].scores[q]==="+")));return
    }
    const q=r.next.question;
    assert.ok(Number.isInteger(q)&&events.length<9);
    for(const a of [1,0])visit([...events,{q,answer:a,source:"S"+events.length}])
  }
  visit([])
});
test("longest supported error budget works and the pair log rejects a changed question or source",()=>{
  const record={format:"working-pair-1",names:[..."BCDEFG"],edges:P.courier,errors:100,readings:[]};
  const s=P.start(100);let n=s;
  while(P.decide(n).pick===undefined){
    const q=P.decide(n).ask;
    const answer=Number(n.used>=100);
    record.readings.push({q,answer,source:"Meter "+n.used});n=P.advance(n,answer)
  }
  assert.ok(n.used<=303);assert.ok(P.replay(record).result.pick);
  for(const mutate of [a=>a.errors=101,a=>a.names[0]="C",a=>a.edges.pop(),a=>a.readings[0].q=6,
    a=>a.readings[1].source="meter   0",a=>a.readings[0].answer="?"]){
    const x=JSON.parse(JSON.stringify(record));mutate(x);assert.throws(()=>P.replay(x))
  }
});
