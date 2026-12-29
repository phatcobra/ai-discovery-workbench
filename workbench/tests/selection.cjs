"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict");
const study=require("../evidence-study.js");
const choose=study.selectRounds;

test("whole-list replay holds the budget constant and never mixes feedback or disputed evidence",async()=>{
  const raw={task:"Cut waste",facts:"20 units",bans:["ads"],model:"offline fixture",instructions:"",
    metrics:[{name:"waste",op:"<",target:"3"}],count:2,full:false,feedback:false};
  let s=await study.start(raw);
  const apply=async(s,tweak=()=>{})=>{
    const rows=study.entriesFor(s,{normal:["reuse","reuse"],both:["donate","ads"]});
    for(const e of rows){e.family=e.idea;e.source="observation";e.values=["1"];e.excluded=e.idea==="ads"}
    tweak(rows);return study.advance(s,rows)
  };
  for(let i=0;i<4;i++)s=await apply(s);
  const before=study.serialize(s);
  const replay=study.mixReviewed(s,4,"both");
  assert.equal(replay.slots,8);
  assert.deepEqual(replay.rows.map(x=>x.draws),[1,16,36,16,1]);
  assert.deepEqual(replay.rows.map(x=>x.hits),[8,7,6,5,4]);
  assert.deepEqual(replay.rows.map(x=>x.distinct),[1,2,2,2,1]);
  assert.deepEqual(study.mixReviewed(s,2,"both").rows.map(x=>x.draws),[1,4,1]);
  assert.equal(study.mixReviewed(s,1,"both").rows.length,0);
  assert.throws(()=>study.mixReviewed(s,4,"vs"));
  for(const tweak of [a=>a[0].source="",a=>{a[0].excluded=a[1].excluded=true},a=>a[1].family="renamed"]){
    const bad=await apply(s,tweak);
    assert.ok(study.mixReviewed(bad,5,"both").reason);
    assert.deepEqual(study.mixReviewed(bad,4,"both"),replay)
  }
  const changed=await apply(await apply(await study.start({...raw,feedback:true})));
  assert.ok(study.mixReviewed(changed,2,"both").reason);
  assert.equal(study.serialize(s),before);
  assert.deepEqual(study.mixReviewed(await study.restore(before),4,"both"),replay)
});

test("family zero, duplicates, same-round returns, missing batches and limits",()=>{
  const r=choose([[0,0,1,2],[],[1,2,1],[2,0,1]],2);
  assert.deepEqual(r.rounds[2],{plain:[1,2],fresh:[2],backfill:[1]});
  assert.deepEqual(r.rounds[3],{plain:[2,0],fresh:[],backfill:[2,0]});
  assert.equal(r.slots,6);assert.equal(r.memory,3);
  for(const k of [0,6,1.5,"2",NaN])assert.throws(()=>choose([[1]],k));
  for(const k of [undefined,false," ",-1])assert.throws(()=>choose([[k]],1));
});

test("uniform expectation matches exhaustive independent sampling",()=>{
  const a=[[0,1,2],[1,2,3],[0,3,4]];
  let sum=0,n=0;
  for(const i of a[0])for(const j of a[1])for(const k of a[2]){
    sum+=new Set([i,j,k]).size;n++;
  }
  assert.ok(Math.abs(choose(a,1).uniform-sum/n)<1e-12);
  assert.equal(choose([[],[1,1,4],[],[1]],3).uniform,2);
});

test("streaming selection has no lookahead and can lose to a shuffle",()=>{
  const x=choose([["X","Y"],["X"]],1);
  assert.equal(x.memory,1);assert.equal(x.uniform,1.5);
  assert.deepEqual(x.rounds[0],choose([["X","Y"]],1).rounds[0]);
  const y=choose([["X","Y"],["X","Y"]],1);
  assert.equal(y.memory,2);assert.equal(y.first,1);
  assert.deepEqual(y.rounds[1].fresh,["Y"])
});

test("personal three-round comparison uses reviewed passes per arm and honors the selected prefix",async()=>{
  let s=await study.start({task:"Ship parts",facts:"Two vans",bans:["hire"],model:"fixture",
    instructions:"",metrics:[{name:"minutes",op:"<",target:"9"}],full:false,feedback:false,count:3});
  for(let round=1;round<=3;round++){
    const entries=study.entriesFor(s,{normal:["bus","rail","hire"],both:["rail","bus","boat"]});
    for(const e of entries){
      e.excluded=e.idea==="hire";e.family=e.idea;
      e.source=e.idea==="boat"?"":"clock";e.values=[e.arm==="normal"&&e.idea==="rail"&&round===1?"11":"7"];
      if(round===3&&e.idea==="rail")e.excluded=null;
    }
    s=await study.advance(s,entries);
  }
  const before=study.serialize(s);
  const [a,b]=study.selectReviewed(s,2,1);
  assert.equal(a.first,1);assert.equal(b.first,1);assert.equal(a.memory,2);assert.equal(b.memory,2);
  assert.deepEqual(a.rounds[1].fresh,["rail"]);assert.deepEqual(b.rounds[1].fresh,["bus"]);
  assert.equal(study.selectReviewed(s,1,3)[0].pool,1);
  assert.deepEqual(study.selectReviewed(s,3,1)[0].rounds[2].backfill,["bus"]);
  assert.deepEqual(study.selectReviewed(await study.restore(before),2,1),[a,b]);
  assert.equal(study.serialize(s),before);
});

test("reference totals and equal budgets including incomplete lists",()=>{
  const data=require("../selection-counts.json");
  const ref=require("../published-qa.json").pairs;
  assert.equal(data.rows.length,320);
  const sums=[[0,0,0],[0,0,0]];
  data.rows.forEach((row,i)=>row.forEach((source,j)=>source.forEach(([a,b,filled,pool,u],k)=>{
    assert.equal(pool,ref[i].arms[j+1].outside);
    assert.ok(filled<=4*(k+1)&&[a,b,u].every(x=>x>=0&&x<=Math.min(filled,pool)));
    if(k===4)[a,b,filled].forEach((x,v)=>sums[j][v]+=x);
  })));
  assert.deepEqual(sums,[[2057,5792,6349],[2310,5822,6341]])
});
