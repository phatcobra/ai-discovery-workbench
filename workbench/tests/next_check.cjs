"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const N=require("../next-check");
test("independent exact rational reference for random adaptive plans",()=>{
  assert.ok(Math.abs(N.randomCourier(1)-27949862402327865251152643/173524707213926400000000000000000)<1e-20);
  assert.ok(Math.abs(N.randomCourier(0)-11/150)<1e-14)
});
test("adaptive and fixed minima match the independent courier proof",()=>{
  for(const [e,d,f] of [[0,3,4],[1,6,10]]){
    const g=N.compile(N.courier(e)),a=g.fixed();
    assert.equal(g.solve(g.start()).depth,d);
    assert.equal(a.depth,f);
    assert.equal(a.ties,9);
    assert.deepEqual(a.times.sort(),e?[1,1,2,2,2,2]:[0,0,1,1,1,1])
  }
});
test("all possible histories, every proposed favorite and every eligible choice",()=>{
  for(const make of [N.courier,N.kits])for(const e of [0,1]){
    const g=N.compile(make(e)),{rows,tests,options}=g.data;
    let covered=0,rejected=0;
    function visit(log){
      const r=g.replay(log),expected=rows.flatMap((_,j)=>
        log.filter(({q,answer})=>tests[q].truth[j]!==answer).length<=e?[j]:[]);
      assert.deepEqual(r.possible,expected);
      const answers=options.flatMap((_,i)=>expected.every(j=>rows[j].scores[i]==="+")?[i]:[]);
      assert.deepEqual(r.safe,answers);
      const before=JSON.stringify(r);
      for(let i=0;i<options.length;i++){
        const h=g.challenge(r.state,i);
        assert.deepEqual(h["-"],expected.filter(j=>rows[j].scores[i]==="-"));
        if(h["-"].length)rejected++;else covered++;
        assert.equal(h["-"].length===0,answers.includes(i))
      }
      assert.equal(JSON.stringify(g.replay(log)),before);
      if(answers.length){assert.equal(r.next.depth,0);return}
      const q=r.next.question;
      assert.ok(Number.isInteger(q));
      for(const answer of [0,1])visit([...log,{q,answer,source:"meter "+log.length}])
    }
    visit([]);
    assert.ok(covered&&rejected)
  }
});
test("beginning with an open hub requires testing a compatible second hub",()=>{
  const g=N.compile(N.courier());
  for(let i=0;i<6;i++){
    const a=g.step(g.start(),i,1);
    const works=g.choices(a).filter(j=>[0,1].every(v=>g.solve(g.step(a,j,v)).depth<=4));
    assert.deepEqual(works,g.data.tests.flatMap((_,j)=>i!==j&&g.data.options.some(x=>
      x.includes("BCDEFG"[i])&&x.includes("BCDEFG"[j]))?[j]:[]))
  }
});
test("two false reports falsify the robust plan's guarantee outside its limits",()=>{
  const a=N.stress(N.compile(N.courier()));
  assert.deepEqual(a.map(r=>[r.pass,r.fail,r.unused]),[[22,0,0],[99,0,33],[139,88,103]]);
  assert.deepEqual(a[2].example.path.map(t=>t.answer),[1,1,1,1]);
  const b=N.stress(N.compile(N.courier(0)));
  assert.equal(b[1].fail,22);
  assert.equal(N.stress(N.compile(N.kits()))[2].fail,23)
});
test("a rare substitution covers both cases the popular three miss",()=>{
  const doc=require("../family-corrected.json"),r=N.roster(doc);
  assert.deepEqual(r.order.slice(0,3),[["SDFT",5],["SBFT",4],["SCGT",4]]);
  assert.deepEqual(r.order.at(-1),["SDET",2]);
  assert.deepEqual(r.lost,["Closed · C and F","Closed · F and G"]);
  assert.equal(r.trios.length,3);
  assert.ok(r.trios.some(t=>t.join()==="SBFT,SCGT,SDET"));
  assert.deepEqual(r.teams.filter(t=>t.depth).map(t=>[t.key,t.depth]),[["gemma",6],["glimmer",6],["mistral",7]]);
  assert.equal(r.teams.length,9)
});
test("only sourced measurements count, keep conflicts and unknowns apart",()=>{
  const d={goal:"serve",focus:0,limit:2,options:["Alpha","Beta","Banned"],situations:[
    {name:"rain",source:"A",scores:["?","+","+"]},{name:"dry",source:"B",scores:["+","!","+"]}]};
  assert.throws(()=>N.fromComparison(d,[0,1,2]));
  const data=N.fromComparison(d,[0,1]);assert.deepEqual(data.options,["Alpha","Beta"]);
  data.tests=[{name:"Rain?",truth:[1,0]}];
  const g=N.compile(data),event={q:0,answer:1,source:"Record 1"};
  assert.equal(g.solve(g.start()).depth,3);
  assert.deepEqual(g.challenge(g.start(),0)["?"],[0]);assert.deepEqual(g.challenge(g.start(),1)["!"],[1]);
  assert.throws(()=>g.replay([{...event,source:" "}]));
  assert.throws(()=>g.replay([event,{...event,source:"record  1"}]));
  assert.throws(()=>g.replay([{...event,q:1}]));
  assert.throws(()=>g.replay([{...event,answer:true}]));
  const r=g.replay([{...event,answer:null}]);
  assert.deepEqual(r.obstacle,[0,1]);assert.equal(r.next.depth,null);
  assert.deepEqual(g.replay([event,{...event,source:"second"}]).safe,[1]);
  assert.throws(()=>N.prepare({...data,errors:"1"}));
  assert.throws(()=>N.prepare({...data,tests:[{name:"Rain?",truth:[null,0]}]}));
});
test("no compatible rows cannot certify a plan",()=>{
  const g=N.compile(N.courier(0));
  const s=g.step(g.step(g.start(),0,0),0,1);
  assert.equal(g.solve(s).reason,"contradiction");assert.deepEqual(g.safe(s),[])
});
