const test=require("node:test"),assert=require("node:assert/strict");
const P=require("../profiles.js"),K=require("../pressure-kit.js"),A=require("../pressure-path.js");
const T=require("../tests/pressure_adaptive_archive.cjs"),R=require("../pressure_replay.cjs");
const repair=require("../pressure-rival.js"),rivals=require("../pressure_rival_check.cjs");
const data=require("../pressure-transfer.json");
const setup=()=>({...K.practice().spec,cues:K.defaults.slice(0,4)});
function advance(d,yes,no){
  const {next}=A.report(d);
  d.trials.push({x:next,yes,no});
  return A.report(d)
}
test("Every possible terminal path yields one candidate, never proof of mechanism",()=>{
  const cache=new Set();
  for(let k=4;k<=8;k++){
    const walk=h=>{
      const v=A.diagnose(k,h);
      if(v.next){assert(!v.fit);walk(h.concat(0));walk(h.concat(1));return}
      assert.equal(v.count,1);assert(v.fit.wrong.length<=1);
      cache.add(k+"."+h.join(""));assert.throws(()=>A.diagnose(k,h.concat(0)))
    };
    walk([])
  }
  assert.equal(cache.size,3841)
});
test("Binary outcomes alone determine next settings, options and errors",()=>{
  const spec=setup(),draft=A.start(spec);
  const other=A.start({...spec,source:"My manager says yes",question:"Are we within range?",reference:"Y",
    cues:["First","Second","Third","Last"]});
  for(let i=0;i<8;i++){
    const u=advance(draft,i===0?"Y":"N","N"),v=advance(other,i===0?"Y":"U","N");
    assert.deepEqual(u.stage,v.stage);assert.deepEqual(u.next,v.next)
  }
  assert.throws(()=>A.start({...spec,reference:""},"error"));
  const e=A.start(spec,"error");
  assert.deepEqual(advance(e,"Y","?").marks,[1]);
  assert.equal(advance(e,"N","?").missing,true);
  const b=A.start(spec,"opposes");
  assert.deepEqual(advance(b,"N","Y").marks,[1]);
  assert.equal(advance(b,"?","Y").missing,true);
  assert.throws(()=>A.report({...b,trials:b.trials.concat(b.trials[0])}));
  b.trials[0].x=[1,1,1,1];assert.throws(()=>A.report(b));
  assert.throws(()=>A.diagnose(4,[2]));assert.throws(()=>A.diagnose(9,[]));
  assert.throws(()=>advance(A.start(spec),"N",""))
});
test("A lone real exception stays visible even when the simple fit is never",()=>{
  const d=A.start(setup());
  let r=A.report(d);
  while(!r.stage.fit)r=advance(d,d.trials.length?"N":"Y","N");
  assert.equal(r.stage.fit.id,"never");assert.deepEqual(r.stage.fit.wrong,[0]);
  const corrected=advance(d,"Y","N");
  assert.equal(corrected.over,true);
  assert.equal(corrected.stage.fit.id,"never");
  assert.equal(corrected.conflicts,1);
  const xs=new Set();
  while(r.next){
    assert(!xs.has(r.next.join("")));xs.add(r.next.join(""));
    r=A.report(d);
    if(!r.next)break;
    r=advance(d,"N","N")
  }
  assert.equal(d.trials.length,16)
});
test("Archived counts, first-hit control and complete-panel results reproduce",()=>{
  assert.deepEqual(R.study(),data);
  for(const type of ["follows","opposes"])for(const read of ["strict","inline"]){
    const t=data[read][type],a=t.complete.adaptive;
    assert.equal(t.atEight.flat.groupsFound,t.atEight.adaptive.groupsFound);
    assert.equal(a.diagnosed,t.complete.n);
    assert.equal(a.checks+a.tests,16*t.complete.n);
    assert.equal(a.caught+a.missed+a.falseAlarm+a.clear,a.tests);
    assert.equal(a.falsified,t.complete.n-t.within)
  }
  const t=data.strict.follows;
  assert.deepEqual([t.complete.n,t.complete.adaptive.checks,t.complete.fixed.checks,t.within],[49,389,686,36]);
  assert.deepEqual([t.complete.adaptive.caught,t.complete.adaptive.missed,t.complete.adaptive.disagree],[59,16,19]);
  assert.equal(data.strict.opposes.complete.adaptive.caught,0);
  assert.equal(data.strict.opposes.complete.adaptive.missed,5)
});
test("Real arithmetic example recovers one descriptive trigger, with no new prediction wins",()=>{
  const g=T.panels(T.loadRows()).find(q=>q[0].slot==="ari_11/0.8B/en/0"&&q[15].slot==="ari_12/2B/es/1");
  assert.deepEqual(g.map(q=>q.pair),["BB","BA","BB","BB","BB","BA","BB","BB",...Array(8).fill("BB")]);
  const v=R.follow(g.map(x=>+(x.pair==="BA")));
  assert.equal(v.asked.length,9);assert.equal(v.fit.id,"C0+D1");
  const c=A.challenge(4,v.asked,v.marks,v.fit);
  assert.deepEqual(c.x,[1,1,0,1]);assert.equal(c.y,1);
  assert.equal(repair(v.asked,v.marks,v.fit),null);
  assert.equal(repair([...v.asked,c.x],[...v.marks,0],v.fit).rule.id,"A0+C0+D1");
  for(const inline of [true,false]){
    const list=rivals(inline,"BA"),choices=list.filter(x=>x.count===1);
    assert.equal(list.length,5);assert.equal(choices.length,2);
    for(const i of choices)assert.deepEqual([i.other,i.unseen,i.newErrors,i.oldErrors,i.remainingHits],["A0+C0+D1",6,0,0,0]);
    assert.equal(rivals(inline,"AB").length,0)
  }
});
