"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict");
const engine=require("../feedback-engine"),data=require("../feedback-results.json");
const reply=codes=>({text:JSON.stringify({codes}),done_reason:"stop"});

test("raw alternatives cannot get credit from edits or aliases",async()=>{
  const r=await engine.run("news","feedback",[reply(["BC","CB","AF","GH"]),reply(["CB","GH","HE","BE"])]);
  const [first,second]=r.history;
  assert.deepEqual(first.raw.items,["BC"]);
  assert.equal(first.kept.distinct,6);
  assert.deepEqual(second.raw.items,["BC","BE"]);
  assert.equal(second.rows[3].status,"duplicate");
  assert.ok(second.prompt.includes("GH -> G has no supporting report"));
  assert.ok(!second.prompt.includes("BE ->"));
  assert.equal(second.rows.filter(x=>x.via!=="model").length,0);
});
test("later feedback carries exact failures forward, repeat question stays unchanged",async()=>{
  const p=reply(["CFFFGG","ABCFG","BDEFG","CDEF"]);
  const a=await engine.run("stock","repeat",[p,p,p]);
  const b=await engine.run("stock","feedback",[p,p,p]);
  assert.deepEqual(a.history[0],b.history[0]);
  assert.equal(new Set(a.history.map(x=>x.prompt)).size,1);
  assert.ok(b.history[2].prompt.includes("$5 over budget"));
  assert.ok(b.history[2].prompt.includes("short 8 wraps"));
  assert.ok(b.history[2].prompt.includes("already tried"));
  assert.equal(b.history[2].raw.distinct,0);
  assert.equal(b.next,null);
  await assert.rejects(engine.run("stock","feedback",[p,p,p,p]));
});
test("saved records replay all 15 calls with correct arms and ceilings",async()=>{
  let count=0;
  for(const task of data.tasks){
    const {repeat,feedback}=task.arms;
    assert.deepEqual(repeat[0],feedback[0]);
    for(const [arm,h] of Object.entries(task.arms)){
      const replay=await engine.run(task.id,arm,h.map(r=>r.reply));
      // A zero length penalty is negative zero in memory. JSON stores it as 0.
      assert.deepEqual(JSON.parse(JSON.stringify(replay.history)),h);
      for(const [i,r] of h.entries()){
        assert.equal(r.invalid,false);
        if(arm!=="solo"&&(arm!=="feedback"||i))count++;
        assert.ok(r.rows.length<=52);
        if(i)assert.ok(r.kept.covered.length>=h[i-1].kept.covered.length);
        assert.ok(r.kept.items.length<=4);
      }
    }
  }
  assert.equal(count,15);
  assert.deepEqual(data.raw_totals,{repeat:4,feedback:3});
});
test("rejected model syntax is never executed or sent back",async()=>{
  for(const id of engine.tasks){
    for(const text of ['{"codes":["BC","BE","AB","AF"],"extra":false}','print("unsafe")','[]']){
      const result=await engine.run(id,"feedback",[{text,done_reason:"stop"}]);
      assert.equal(result.history[0].invalid,true);
      assert.equal(result.history[0].raw.distinct,0);
      assert.ok(!result.next.includes(text))
    }
  }
});
