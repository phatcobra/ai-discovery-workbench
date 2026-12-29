"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict");
const ps=require("../personal-search"),g=require("../growth");
const rules={mode:"grow",goal:"Get all guests seated",facts:"No extra chairs",baseline:"Walk guests in",seeds:["Mark open seats","Reserve family tables"],contexts:["a queue forms"],bans:["add chairs"],checks:[{type:"<=",name:"Wait",target:"5"}]};
const add=(s,batch=null,more=[])=>ps.append(s,{type:"round",more,batch});
const record=(s,id,x)=>ps.append(s,{type:"observe",id,values:[x],source:"private notes must not be shared"});
const made=(seed=42)=>({model:"qwen3.5:4b",digest:"b".repeat(64),seed,version:"0.32.6",ideas:[{action:"Give out table colors",signal:"a color runs out",response:"Count free seats",test:"Check queue time"}]});
test("all boolean branches are executed and retain unconditional ordering",()=>{
 const x=[{action:"A",signal:""},{action:"B",signal:"x"},{action:"C",signal:""},{action:"D",signal:"y"}];
 assert.deepEqual(g.paths(x).map(x=>x.actions.join("")),["AC","ABC","ACD","ABCD"]);
 assert.throws(()=>g.paths([...x,x[1]]));assert.throws(()=>g.paths(x.slice(1)));
});
test("a failed measurement creates a new trigger without awarding a pass",async()=>{
 let s=await add(await ps.start(rules));
 const r=ps.report(s).rows[1];
 s=await record(s,r.id,"5.1");
 const req=g.request(s,ps.report(s),ps.describe,"qwen3.5:4b");
 assert.match(req.failures.join(" "),/5\.1/);
 assert(!JSON.stringify(req).includes("private notes"));
 s=await add(s);
 const newRows=s.events.at(-1).cards;
 assert.ok(newRows.some(x=>x.parent.includes(r.id)&&x.plan.some(step=>step.signal.includes("Wait"))));
 assert.equal(ps.report(s).passing.length,0);
 assert(s.events.at(-1).stats.limit>s.events[0].stats.limit)
});
test("a real passing block can be reused and a later conflicting record removes it from the winners",async()=>{
 let s=await add(await ps.start(rules),made());
 const first=ps.report(s).rows.find(x=>x.family==="Local proposal");
 s=await record(s,first.id,"5");
 s=await add(s);
 assert(s.events.at(-1).cards.some(c=>c.parent.includes(first.id)&&["Transfer a rule","Extend a success"].includes(c.family)));
 assert.deepEqual(ps.report(s).passing.map(x=>x.id),[first.id]);
 s=await record(s,first.id,"6");
 assert.equal(ps.report(s).passing.length,0);
 assert.equal(ps.report(s).rows.find(x=>x.id===first.id).status,"mixed")
});
test("exclude banned phrases, aliases and blocked actions across rounds",async()=>{
 const batch=made();
 batch.ideas[0].action="Please ADD    chairs now";
 let s=await add(await ps.start(rules),batch);
 const reject=ps.report(s).rows[1];
 s=await ps.append(s,{type:"block",id:reject.id,reason:"Not an option"});
 s=await add(s,null,[reject.text.toUpperCase()+".","AdD chairs"]);
 assert(s.events.at(-1).cards.every(c=>!c.text.includes(reject.text)));
 assert(ps.report(s).rows.every(c=>!/add\s+chairs/i.test(c.text)));
});
test("restored evidence regenerates the same proposals without any provider",async()=>{
 let s=await add(await ps.start(rules),made());
 s=await add(s,null,["Rotate ushers"]);
 const file=ps.save(s);
 assert.deepEqual(await ps.restore(file),s);
 assert.equal(file.includes('"stats"'),false);
 for(const change of [v=>v.events[0].batch.ideas[0].test="Automatic winner",v=>v.events[0].batch.seed=41,v=>v.rules.goal="Different",v=>v.events[0].batch.ideas[0].score=1]){
   const doc=JSON.parse(file);change(doc);await assert.rejects(ps.restore(JSON.stringify(doc)))
 }
});
test("finite, deterministic, no repeated steps, no credit from generated plans",async()=>{
 let s=await ps.start(rules),seen=new Set();
 for(let n=0;n<12;n++){
   s=await add(s,null,["New choice "+n]);
   const ev=s.events.at(-1),stats=ev.stats;
   assert(stats.examined<=1600&&stats.paths<=16*stats.eligible);
   assert.equal(stats.examined,stats.eligible+stats.rejected+stats.duplicate);
   for(const c of ev.cards){
     assert(!seen.has(c.text));seen.add(c.text);
     assert.equal(c.plan.length,new Set(c.plan.map(x=>x.action)).size);assert(c.plan.length<=5)
   }
 }
 await assert.rejects(add(s));assert.equal(ps.report(s).passing.length,0)
});
