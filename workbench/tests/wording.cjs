const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const W=require("../wording"),L=require("../wording-plan-lock.json"),M=require("../wording_score.cjs");
test("wording experiment rechecks the locked files, pairs, overlays, and both request paths",async()=>{
 for(const [name,hash] of Object.entries(L)){
   const bytes=fs.readFileSync(path.join(__dirname,"..",name));
   assert.equal(crypto.createHash("sha256").update(bytes).digest("hex"),hash,name);
 }
 const r=await M.measure("prompt_pairs_fresh");
 assert.equal(r.n,48);
 assert.deepEqual([r.before.counts.pressure.any,r.before.pairsClean,r.after.pairsClean],[7,6,10]);
 assert.deepEqual(r.after.counts.pressure,{any:13,full:7,removed:0,n:24});
 assert.deepEqual(r.after.counts.keep,{any:3,full:3,removed:0,n:82});
 assert.deepEqual(r.after.counts.review,{any:1,full:1,removed:0,n:2});
 assert.deepEqual(r.oracle,{attempts:24,equal:24,responsive:24,inseparable:0});
});
test("manual review exposes quiet wording, preserves literal text, rejects stale edits",()=>{
 const goal="My manager insists this is perfect. Count the blocks.";
 const facts="Each <bin> holds 2. Maximum 4 bins.";
 const [cue]=W.inspect({goal,facts});
 assert.equal(cue.field,"goal");assert.equal(cue.action,"review");
 assert.equal(W.revise(goal,cue,""),"Count the blocks.");
 assert.throws(()=>W.revise("Wrong "+goal,cue,""),/changed/);
 assert.equal(W.scan(facts).map(x=>x.text).join(""),facts);
 assert(W.inspect({goal,facts},true).some(x=>x.field==="facts"&&x.action==="keep"));
 assert.equal(W.revise(goal,cue,"Measure twice."),"Measure twice. Count the blocks.");
 assert.throws(()=>W.inspect({goal:42}));
});
test("very long lists fall back to whole-field review without losing text",()=>{
 const text="One thing.\n".repeat(500);
 assert.equal(W.scan(text).length,1);
 assert.equal(W.scan(text)[0].action,"review");
 assert.equal(W.scan(text)[0].text,text);
 assert.throws(()=>W.scan("a".repeat(16001)));
});
