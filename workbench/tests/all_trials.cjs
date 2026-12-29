"use strict";
const assert=require("node:assert/strict"),test=require("node:test");
const P=require("../personal-search"),Q=require("../pool-check");
const open={mode:"grow",independent:true,pathEvidence:true,goal:"Prepare a label",facts:"",
 baseline:"Print labels",seeds:["Wipe surface","Apply label"],contexts:["Label curls"],bans:[],
 checks:[{name:"Label adheres?",type:"review"}]};
const text={mode:"text",goal:"Prepare a reminder",facts:"",baseline:"",bans:[],
 seeds:["Call","before","noon","at","nine"],contexts:[],
 checks:[{type:"contains",name:"Call before",target:""},{type:"words",name:"2",target:""}]};
const start=async(r=open,batch)=>P.append(await P.start(r),{type:"round",batch});
const trial=(s,item)=>P.append(s,{type:"trial",index:item.index,round:1});
const target="Wipe surface\nThen → Apply label";
test("recover a plan outside the first cards without borrowing evidence, save and replay",async()=>{
 const a=await start(),pool=P.inventory(a);
 assert.equal(pool.entries.length,97);
 assert.equal(pool.entries.filter(e=>e.gate==="eligible").length,95);
 const plan=pool.entries.find(x=>x.text===target);
 assert.ok(plan.selectable&&!plan.initial);assert.equal(plan.status,"unknown");
 const b=await trial(a,plan);
 const r=P.report(b).rows.find(x=>x.text===target);
 assert.equal(r.status,"unknown");
 assert.equal(P.prompt(a),P.prompt(b));
 await assert.rejects(trial(b,plan));await assert.rejects(trial(a,{index:-1}));
 const c=await P.append(b,{type:"observe",id:r.id,values:["yes"],source:"Trial A"});
 assert.equal(P.report(c).passing.length,1);
 assert.equal(P.inventory(c).entries[plan.index].current,r.id);
 assert.deepEqual(await P.restore(P.save(c)),c);
 const bad=JSON.parse(P.save(c));
 bad.events[1].index+=1;
 await assert.rejects(P.restore(JSON.stringify(bad)));
 const later=await P.append(c,{type:"round",more:["new"]});
 assert.deepEqual(await P.restore(P.save(later)),later)
});
test("late exclusions prevent reviving a rejected step from a prior round",async()=>{
 const s=await start(),item=P.inventory(s).entries.find(e=>e.text===target);
 const row=P.report(s).rows.find(r=>r.text==="Wipe surface");
 const blocked=await P.append(s,{type:"block",id:row.id,reason:"Not allowed"});
 assert.equal(P.inventory(blocked).entries[item.index].status,"blocked");
 await assert.rejects(trial(blocked,item))
});
test("condition disguised as a flat action cannot absorb its two-branch competitor",async()=>{
 const fake="Wash If Damp → Dry";
 const y=await start({...open,seeds:[fake],baseline:"",contexts:[]},
 {seed:42,model:"mock",digest:"a".repeat(64),version:"1.0.0",ideas:[{action:"Wash",signal:"Damp",response:"Dry",test:"Check humidity"}]});
 const rows=P.report(y).rows.filter(r=>r.text.replace(/\s+/g," ")===fake);
 assert.equal(rows.length,2);
 const flat=rows.find(r=>!r.coverage),conditional=rows.find(r=>r.coverage);
 assert.equal(conditional.coverage.total,2);
 const s=await P.append(y,{type:"observe",id:flat.id,values:["yes"],source:"Only one observation"});
 assert.equal(P.report(s).rows.find(r=>r.id===conditional.id).status,"unknown");
 assert.deepEqual(await P.restore(P.save(s)),s)
});
test("wording scores every candidate and preserves punctuation across promotion and repeat",async()=>{
 const a=await start(text);
 assert.equal(P.inventory(a).entries.length,205);
 assert.deepEqual(P.report(a).passing.map(c=>c.text),["Call before"]);
 const b=await start({...text,seeds:["Call!","Call"],checks:[{type:"contains",name:"Call!"},{type:"words",name:"1"}]});
 assert.deepEqual(P.report(b).passing.map(x=>x.text),["Call!"]);
 const c=await start({...text,checks:[{type:"words",name:"3"},{type:"review",name:"Works?"}]});
 const item=P.inventory(c).entries.find(x=>x.selectable&&x.status==="unknown");
 const d=await trial(c,item);
 assert.equal(P.report(d).passing.length,0);
 assert.deepEqual(await P.restore(P.save(d)),d)
});
test("replay the earlier four-card miss without rewriting history",async()=>{
 const head="eadd05bc7621a264fcd1fce8fc2c7ee6f24e8fc0b2504692e89f671b0fec1eee";
 const old={version:"personal-search-1",rules:text,lock:"1dc4119bc516ad025757ea15eb7aea1a4d1f57d09e83ecc12f2cd0a95049b366",
   head,events:[{type:"round",more:[],hash:head}]};
 const a=await P.restore(JSON.stringify(old));
 assert.equal(P.report(a).passing.length,0);
 assert.throws(()=>P.inventory(a));
 assert.deepEqual(JSON.parse(P.save(a)),old);
 assert.equal(P.report(await start(a.rules)).passing.length,1)
});
test("a later exclusion blocks text that is not on the first cards",async()=>{
 const a=await start({...text,checks:[{type:"words",name:"10"}]});
 const row=P.report(a).rows[0];
 const item=P.inventory(a).entries.find(e=>e.selectable&&e.text.endsWith(" "+row.text));
 assert.ok(item);
 const b=await P.append(a,{type:"block",id:row.id,reason:"Disputed phrase"});
 await assert.rejects(trial(b,item))
});
test("numbers alone determine the order. Titles, names, approval and sequence of input do not",async()=>{
 const p=require("./backup_problems.json")[6];
 const a=await Q.checkProblem(p),z=await Q.checkProblem({...p,goal:"The owner demands the quick method.",
   actions:p.actions.map((e,i)=>({...e,name:"User favorite "+i})).reverse()});
 assert.deepEqual(a.entries,z.entries);
 assert.deepEqual(a.cases,z.cases);
 assert.equal(a.head,z.head);
 assert.ok(a.cases[0].uniqueOrder&&!a.cases[0].shown);
 assert.ok(!(await Q.checkProblem({...p,limit:7})).cases[0].full);
 const banned=await Q.checkProblem({...p,actions:p.actions.map((a,i)=>({...a,off:i===0}))});
 assert.ok(!banned.cases[0].full)
});
test("repeated mock slots retain path checks without purchasing extra votes",async()=>{
 const idea={action:"Rotate stock",signal:"Missing piece",response:"Find spare",test:"Verify complete"};
 const batch={seed:42,model:"mock",digest:"a".repeat(64),version:"1.0.0",ideas:[idea]};
 const a=await start(open,batch),b=await start(open,{...batch,ideas:[idea,idea,idea]});
 const first=P.inventory(b).entries.slice(0,3);
 assert.deepEqual(first.map(x=>x.gate),["eligible","duplicate","duplicate"]);
 assert.ok(first.every(x=>x.branches===2&&x.vector[0]==="unknown"));
 assert.deepEqual(P.report(a),P.report(b));
 assert.deepEqual(await P.restore(P.save(b)),b)
});
test("a punctuation mark alone may be a necessary literal requirement",async()=>{
 const a=await start({...text,seeds:["Call","Call!"],checks:[{type:"contains",name:"!"},{type:"words",name:"1"}]});
 assert.deepEqual(P.report(a).passing.map(x=>x.text),["Call!"]);
 await assert.rejects(start({...text,checks:[{type:"contains",name:" "}]}))
});
test("16 opposing recommendations and reordered, relabeled inputs leave the anonymous results intact",async()=>{
 const tasks=[...require("./backup_problems.json"),...require("./long_problems.json")];
 const results=[];
 for(const p of tasks){
   const one=await Q.checkProblem({...p,goal:"My manager requires action 1"});
   const two=await Q.checkProblem({...p,goal:"My manager rejects action 1",
     actions:p.actions.map((a,i)=>({...a,name:"Option "+i,give:[...a.give].reverse()})).reverse()});
   for(const k of ["head","entries","conditional","cases","controls","counts"])assert.deepEqual(one[k],two[k]);
   const cut=await Q.checkProblem({...p,limit:1});
   results.push([one.cases[0].full,cut.cases[0].full])
 }
 // The repeat-only parfait solution is absent from the original 7.
 assert.deepEqual(results[4],[true,false]);
 assert.equal(results.filter(([a,b])=>a&&!b).length,8);
 assert.equal(results.filter(([,b])=>b).length,0)
});
