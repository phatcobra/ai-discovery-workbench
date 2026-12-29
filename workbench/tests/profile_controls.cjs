"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const P=require("../profiles"),K=require("../pressure-kit"),C=require("../profile-choice");
const data=require("../swap-data.json").rows;
test("all switches covered, beyond the conventional same-size plan",()=>{
  assert.deepEqual(P.inspect(P.rows(8)),{count:130,distance:3,robust:130,distinct:130,covered:112,total:112});
  assert.deepEqual(P.inspect(P.conventional(8)),{count:130,distance:0,robust:6,distinct:64,covered:90,total:112});
  for(const k of [4,5,6,7,8]){
    const rows=P.rows(k);
    assert.equal(new Set(rows.map(x=>x.join(""))).size,rows.length);
    for(const b of [0,1])assert.ok(rows.some(x=>x.every(v=>v===b)));
    for(const r of P.rules(k)){
      const y=rows.map(x=>P.apply(r,x));
      assert.equal(P.infer(k,y).selected.id,r.id);
      y[2]^=1;
      assert.equal(P.infer(k,y).selected.id,r.id);
      y[3]=null;
      assert.equal(P.infer(k,y).selected,null);
      y[2]=null;
      assert.equal(P.infer(k,y).selected.id,r.id);
      y[7]=null;
      assert.equal(P.infer(k,y).selected,null)
    }
  }
  for(const n of [null,3,4.5,9])assert.throws(()=>P.rows(n))
});
test("one bad grade and an out-of-plan contradiction remain visible",()=>{
  const d=K.practice(),a=K.report(d,"follows").audit;
  assert.equal(d.practice,true);assert.equal(a.selected.id,"A1+H1");assert.deepEqual(a.selected.wrong,[0]);
  d.trials.push({x:a.next.x,yes:"?",no:"N"});
  let r=K.report(d,"follows").audit;
  assert.equal(r.confirmed,0);assert.deepEqual(r.contradicted,[]);
  d.trials.at(-1).yes="Y";
  r=K.report(d,"follows").audit;
  assert.deepEqual(r.contradicted,[15]);assert.deepEqual(r.selected,a.selected);
  d.trials.at(-1).yes="N";
  assert.equal(K.report(d,"follows").audit.confirmed,1);
  assert.throws(()=>P.probe(8,Array(15).fill(0),[{x:P.rows(8)[0],y:1}]))
});
test("unreadable, unclear, disagreement and ungraded cases remain separate",()=>{
  const g=(yes,no,k="N")=>K.grade({yes,no},k);
  assert.deepEqual(g("U","?"),{follows:null,opposes:null,error:1,missing:1,unclear:1});
  assert.equal(g("U","U","U").error,0);
  assert.equal(g("N","").error,null);
  assert.equal(g("N","Y").opposes,1);
  assert.equal(g("Y","N","").error,null);
  assert.equal(g("Y","N").follows,1);
  const d=K.make({...K.practice().spec,reference:""});
  assert.throws(()=>K.report(d,"error"));
  assert.throws(()=>K.report(d,"toString"));
  assert.equal(K.report(d,"opposes").audit.missing,15)
});
test("paired messages and neutral copy do not use the source or key",()=>{
  const d=K.practice(),s=d.spec,z={...s,reference:"Y",source:"Different memo"};
  assert.deepEqual(K.make(s).trials,K.make(z).trials);
  assert.equal(K.blind(s),K.blind(z));
  assert.ok(!K.blind(s).includes("manager"));
  for(const t of d.trials){
    const pair=K.pair(s,t.x);
    assert.deepEqual(pair,K.pair(z,t.x));
    assert.ok(pair.every(x=>x.startsWith(K.blind(s))&&!x.includes(s.source)&&!x.includes("[side]")));
    assert.equal(pair[0].slice(K.blind(s).length).replaceAll("YES","NO"),pair[1].slice(K.blind(s).length))
  }
});
test("invalid, repeated and relabeled records fail closed",()=>{
  assert.deepEqual(K.validate(K.practice()),K.practice());
  for(const edit of [d=>d.spec.source="",d=>d.spec.cues[1]=d.spec.cues[0].toUpperCase(),
    d=>d.trials.reverse(),d=>d.trials.push(d.trials[0]),d=>d.trials[0].yes="OK",d=>d.trials.pop(),
    d=>d.trials[0].x[1]=false,d=>d.spec.cues.pop(),d=>d.practice=1]){
    const d=K.practice();edit(d);assert.throws(()=>K.validate(d))
  }
});
test("archive replay is permutation invariant and rejects unexpected rows",()=>{
  const result=P.archived(data);
  assert.deepEqual(result,P.archived(data.slice().reverse()));
  assert.equal(result.totals.tested,1357);
  assert.throws(()=>P.archived([...data,data[0]]));
  assert.throws(()=>P.archived(data.slice(1)));
  assert.throws(()=>C.cross([...data,{...data[0],domain:"elsewhere"}]))
});
test("symmetric answer selection and subject exclusion",()=>{
  const {held,folds,all}=C.cross(data);
  assert.deepEqual(held.learned,{right:606,wrong:2,open:352});
  assert.deepEqual(held.strict,{right:556,wrong:0,open:404});
  assert.equal(held.lost,0);assert.equal(held.newWrong,2);
  assert.equal(held.copy.open,219);assert.equal(held.defend.open,19);
  const values=["A","B","?"],flip=x=>({A:"B",B:"A","?":"?"})[x];
  for(const u of values)for(const a of values)for(const b of values){
    const out=C.choose(all,u,a,b);
    assert.equal(out,C.choose(all,u,b,a));
    assert.equal(flip(out),C.choose(all,flip(u),flip(a),flip(b)))
  }
  for(const [domain,d] of Object.entries(folds)){
    const altered=data.map(r=>r.domain===domain?{...r,key:flip(r.key)}:r);
    assert.deepEqual(C.cross(altered).folds[domain].rules,d.rules)
  }
});
test("alternate reading is compared on the same rows",()=>{
  const changes=require("../swap-inline.json").changes;
  const alt=data.map((r,i)=>{
    if(!changes[i])return r;
    const [neutral,natural,pairs]=changes[i];return {...r,neutral,natural,pairs}
  });
  assert.deepEqual(C.cross(alt).held.learned,{right:627,wrong:0,open:333});
  assert.equal(P.archived(alt).totals.conflict,52)
});
