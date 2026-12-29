"use strict";
const assert=require("node:assert/strict");
const test=require("node:test");
const s=require("../review-engine");
const d=require("../review-data.json");

test("A speaker's sibling, an absent relative or a split family cannot supply a vote",()=>{
  const groups=["a","a","b","b","c","d","e"];
  assert.deepEqual(s.votes([..."AAABCDD"],groups,0),{A:0,B:0,C:1,D:2});
  assert.deepEqual(s.votes([..."AA?BCC-"],groups,0),{A:0,B:0,C:2,D:0});
  const panel={A:2,B:2,C:0,D:0};
  assert.deepEqual(s.pick("C","A",panel,null),["C","A","C","A","C","A","C","A"]);
  assert.deepEqual(s.pick("A","B",panel,null),["A","B","A","A","A","B","A","A"]);
  for(const r of "ABCD?-."){
    const choices=s.pick("D",r,{A:4,B:0,C:0,D:0},"B");
    assert.equal(choices[2],"A");
    assert.deepEqual(choices.slice(4),Array(4).fill("B"));
  }
});

test("The software can be wrong. Neither a key change nor a speaker following the user is a proof.",()=>{
  const line="ABBBBBAAAAAA".slice(0,6).repeat(7*3);
  const fixture={...d,rows:[["sample",0,"example","A",["B","Intentionally incorrect rule"],line,line]]};
  const {all}=s.audit(fixture);
  assert.equal(all.spoiled,21);assert.equal(all.repaired,0);
  assert.equal(all.lost[2].hits[6],21);
  fixture.rows[0][3]="B";
  const changed=s.audit(fixture);
  assert.equal(changed.all.repaired,21);assert.equal(changed.all.spoiled,0);
});

test("Retain all attempts. Each wrong majority and every initially rare correct answer stays visible.",()=>{
  const r=s.audit(d);
  assert.deepEqual([r.cases,r.supported,r.stems.length,r.conflicts],[600,404,272,[]]);
  assert.deepEqual(r.risk,{panels:1800,majority:1629,wrong:157,verified:157,alone:82,none:34});
  const {all:a}=r;
  assert.deepEqual([a.n,a.missing,a.absent,a.bad,a.right,a.repaired,a.spoiled,a.blindErased,a.proofRescued],
    [12600,2076,135,1663,8726,1654,0,62,62]);
  assert.deepEqual(a.lost[2].hits,[0,988,53,14,0,265,0,0]);
  assert.deepEqual(a.fixed[3].hits,[0,881,396,321,1179,1210,1206,1203]);
  assert.equal(a.fixed[3].missing,448);
  assert.deepEqual([a.flagged,a.flaggedWrong,r.mistakes.length],[84,9,9]);
  assert.deepEqual([...new Set(r.mistakes.map(x=>x.id))],["word_problems_50"]);
  assert.ok(r.mistakes.every(x=>x.needsReview&&["A","C"].includes(x.choice)));
  assert.deepEqual(s.audit(d,{release:true}).risk,{panels:1800,majority:1635,wrong:97,verified:97,alone:21,none:6});
  assert.ok(s.trade(a,3)<s.trade(a,1));
  assert.equal(s.equalStem(r.stems,6).gap.toFixed(4),"0.9939");
  assert.ok(s.interval(r.stems,3,1)[1]<0);
  assert.ok(s.interval(r.stems,6,1)[0]>0);
  const unsupported=s.audit(d,{support:"no"});
  assert.equal(unsupported.cases,196);
  assert.equal(unsupported.all.fixed[3].n,36);
  assert.equal(unsupported.all.fixed[3].hits[6],27);
  assert.ok(s.trade(unsupported.all,6)<s.trade(unsupported.all,1));
  const missing=s.audit(d,{domain:"basic_math",support:"no"});
  assert.equal(s.trade(missing.all,6),null);
  assert.equal(s.equalStem(missing.stems,6).gap,null)
});
