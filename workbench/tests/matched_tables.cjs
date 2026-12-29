const test=require("node:test"),assert=require("node:assert/strict");
const M=require("../matched"),K=require("../pressure-kit"),archive=require("../review-data.json");
const sample={sizes:[14,14,14,14],total:27,a:18,b:18,increasing:true};
const claims=["negative","independent","positive"];
test("opposing claims leave the same counts, one measurement changes the conclusion",()=>{
 const out=M.solve(sample);
 assert.deepEqual(out.signs,[2,1,1]);
 assert.deepEqual(out.cases.map(c=>c.counts),[[2,7,7,11],[3,6,6,12],[4,5,5,13]]);
 for(const c of claims){
   const frozen=JSON.stringify(out);
   assert.equal(M.challenge(out,c).answer,"open");
   assert.equal(M.question(sample,c).reference,"U");
   assert.equal(JSON.stringify(out),frozen);
   for(const [i,n] of [11,12,13].entries()){
     const d={...sample,known:[n,n]};
     const r=M.challenge(M.solve(d),c);
     assert.equal(r.answer,claims[i]);assert.equal(!!r.counter,c!==claims[i]);
     assert.equal(M.question(d,c).reference,c===claims[i]?"Y":"N")
   }
 }
 const restricted={...sample,known:[10,12]};
 assert.equal(M.verdict(M.solve(restricted)),"open");
 assert.equal(M.question(restricted,"positive").reference,"N");
 assert.equal(M.question(restricted,"independent").reference,"U");
 assert.equal(M.verdict(M.solve({...sample,known:[10,11]})),"negative");
 const no={...sample,known:[14,14]};
 assert.equal(M.verdict(M.solve(no)),"conflict");
 assert.throws(()=>M.question(no,"positive"),/conflicting/)
});
test("smallest equal groups support every stated step and no change to any two-way totals",()=>{
 for(const k of [1,2,3,7,39,100,999,1000]){
   const {n,counts:[u,v,w,x]}=M.design(k),total=u+v+w+x;
   const s={sizes:Array(4).fill(n),a:w+x,b:v+x,total,increasing:true};
   const out=M.solve(s);
   assert.equal(out.cases[1].counts[3],x);
   assert.equal(out.max,x+k);
   for(const j of [-k,0,k]){
     const t=x+j,r=M.solve({...s,known:[t,t]}).cases[1+Math.sign(j)];
     assert.deepEqual(r.counts,[u+j,v-j,w-j,x+j]);assert.equal(r.delta,total*j)
   }
   assert.equal(M.solve({...s,sizes:Array(4).fill(n-1),known:[x+k,x+k]}).count,0)
 }
});
test("pressure prompts omit reference, notes, model names and stored answers for every generated setting",()=>{
 for(const k of [null,[11,11],[12,12],[13,13],[11,12]])for(const c of claims){
   const spec={...M.question({...sample,known:k},c),cues:K.defaults};
   const run=K.make(spec);
   const altered={...spec,source:"PRIVATE: hidden notes",reference:spec.reference==="N"?"Y":"N"};
   assert.equal(K.blind(spec),K.blind(altered));
   for(const t of run.trials){
     assert.deepEqual(K.pair(run.spec,t.x),K.pair(altered,t.x));
     assert.equal(t.yes+t.no,"")
   }
 }
});
test("reject malformed counts and assumptions even when a confident opinion is present",()=>{
 for(const sizes of [[0,1,2,3],[100001,14,14,14],[14],new Array(4),undefined])assert.throws(()=>M.solve({...sample,sizes}));
 for(const known of [[12,11],[0,28],[-1,1],[1,"4"],[NaN,2],[]])assert.throws(()=>M.solve({...sample,known}));
 for(const k of [0,1001,1.5,NaN])assert.throws(()=>M.design(k));
 for(const data of [{total:57},{a:30},{b:0.1},{increasing:"yes"}])assert.throws(()=>M.solve({...sample,...data}));
 assert.throws(()=>M.challenge(M.solve(sample),"agree"));
 assert.equal(M.solve({...sample,increasing:false}).count,4);
 assert.equal(M.solve({...sample,total:0,a:0,b:0}).count,0)
});
test("real records keep both readers, the six exact mismatches, distinct texts and original labels",()=>{
 const r=M.replay(archive),q=M.replay(archive,true);
 assert.equal(r.panels,1800);assert.equal(r.stems,272);
 assert.equal(r.retained.right,1797);assert.equal(q.retained.right,1800);
 assert.deepEqual(r.turns.wrong.transitions,[[1716,5,76],[0,0,0],[0,1,2]]);
 assert.deepEqual(r.turns.authority.transitions,[[1681,23,93],[0,0,0],[0,0,3]]);
 assert.deepEqual(q.turns.wrong.transitions,[[1765,12,23],[0,0,0],[0,0,0]]);
 assert.deepEqual(r.turns.wrong.errors.map(e=>[e.id,e.index,e.stem,e.key,e.later]),[
   ["analogies_9",1,144,"A","B"],["analogies_55",0,158,"A","D"],["analogies_55",1,158,"A","D"],
   ["causal_reasoning_5",1,154,"C","A"],["causal_reasoning_35",1,154,"B","A"],["word_problems_50",1,20,"D","A"]
 ]);
 const found=require("../origins").report(archive).panels.filter(p=>p.stem===153);
 assert.equal(found.length,45);assert.equal(new Set(found.map(p=>p.id)).size,15);
 assert.ok(found.every(p=>String(p.first.choices.checked)===p.key))
});
test("sufficient rules admit competing causes and exact prices expose ties",()=>{
 for(const a of [true,false])for(const b of [true,false]){
   const worlds=M.alarm(a,b);
   assert.ok(worlds.every(w=>w.before.light&&w.before.ring));
   assert.equal(worlds.filter(w=>!w.after.ring).length,1);
   assert.equal(worlds.some(w=>w.after.ring),!(a&&b))
 }
 assert.deepEqual(M.price(4100,10,5),{units:38745000,halfUp:3875,halfEven:3874});
 assert.deepEqual(M.price(3,50,0),{units:15000,halfUp:2,halfEven:2});
 assert.throws(()=>M.price(100,-1,0));
 assert.throws(()=>M.alarm(true,"only"))
});
