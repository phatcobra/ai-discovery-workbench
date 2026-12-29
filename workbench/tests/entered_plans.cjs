"use strict";
const test=require("node:test"),A=require("node:assert/strict"),fs=require("node:fs"),crypto=require("node:crypto");
const P=require("../personal-search"),G=require("../growth"),D=require("../trial-deck");
const one=["Use a cart","Is the ramp blocked?","Take the lift","Time delivery"];
const spec={mode:"grow",independent:true,pathEvidence:true,goal:"Move parcels",checks:[{type:"<=",name:"Minutes",target:"5"}],seeds:[],facts:"Two floors",baseline:"",bans:[]};
const start=async (submitted=[one],extra={})=>P.append(await P.start({...spec,...extra}),{type:"round",submitted});
const entered=s=>P.report(s).rows.find(x=>x.family==="Entered plan");
const read=(s,path,source,value="4",id=entered(s).id,note)=>P.append(s,{type:"observe",values:[value],id,source,path,note});
test("typed inputs reject absence, malformed data, injected grades and duplicate actions",async()=>{
 for(const t of ["[]","null","[[]]","bad","[[1,2,3,4]]",'[["X","Y","x.","Z"]]','[["a","b","c","d",true]]','{"action":"yes"}'])
   A.throws(()=>G.parsePlans(t));
 for(const text of ["", "x\ny","a".repeat(501),"x\u200dy"])A.throws(()=>G.submissions([[...one.slice(0,3),text]]));
 A.throws(()=>G.submissions([one,one,one,one]));
 A.deepEqual(G.parsePlans(JSON.stringify([one])),[one]);
 await A.rejects(start([one],{pathEvidence:false}),/independent/);
 await A.rejects(start([one],{mode:"process"}),/independent/);
 await A.rejects(start([one],{independent:false}),/independent/)
});
test("one observation is insufficient, failed branches matter and notes stay private",async()=>{
 let s=await start();const p=P.prompt(s);
 A.equal(entered(s).coverage.total,2);A.equal(entered(s).status,"unknown");
 s=await read(s,"0","Study 1","4",entered(s).id,"private statement");
 A.equal(entered(s).coverage.done,1);A.equal(entered(s).status,"unknown");
 A.equal(P.report(s).passing.length,0);
 s=await read(s,"1","Study 2");A.equal(entered(s).status,"pass");
 s=await read(s,"1","Study 3","7");A.equal(entered(s).status,"mixed");
 A.equal(P.prompt(s),p);A.ok(!/Study|private statement|ramp/.test(p));
 const copy=await P.restore(P.save(s));A.deepEqual(copy,s);
 const doc=JSON.parse(P.save(s));doc.events[0].submitted[0][2]="New step";
 await A.rejects(P.restore(JSON.stringify(doc)))
});
test("distinct IDs must really differ on another path, plan or round",async()=>{
 let s=await start([one,["Pack a bin","Is it full?","Pack a bag","Weigh it"]]);
 s=await read(s,"0","Run 1");
 for(const t of ["Run 1.","RUN   １ !","Run 1\uFE0F","Run 1。","Run 1 ?!…","Run 1\u200d."])
   await A.rejects(read(s,"1",t),/different path/);
 const other=P.report(s).rows.filter(x=>x.family==="Entered plan")[1];
 await A.rejects(read(s,"0","Run 1","4",other.id),/different path/);
 s=await P.append(s,{type:"round",submitted:[["Pack a bin","Does the lid fit?","Secure the lid","Measure it"]]});
 const second=P.report(s).rows.find(x=>x.round===2&&x.family==="Entered plan");
 await A.rejects(read(s,"1","Run 1","4",second.id),/different path/);
 A.equal(entered(await read(s,"1","Run 2")).status,"pass")
});
test("archived one-ID pass is withdrawn without editing the history or breaking a later hash",async()=>{
 const doc=require("./prior_id_alias.json"),s=await P.restore(JSON.stringify(doc));
 A.deepEqual(JSON.parse(P.save(s)),doc);
 A.equal(P.report(s).passing.length,0);
 const row=P.report(s).rows.find(r=>r.history.length);
 A.equal(row.coverage.disputed,2);A.equal(row.coverage.done,0);A.equal(row.status,"unknown");
 const next=await read(await read(s,"0","R-2","4",row.id),"1","R-3","4",row.id);
 A.equal(P.report(next).passing.length,1);A.deepEqual(await P.restore(P.save(next)),next)
});
test("one program cannot gain votes by repeating the plan or bypass an exclusion",async()=>{
 const s=await start([one,one,["Use a cart","Is the ramp blocked?","Call staff","Log it"]],{bans:["staff"]});
 const pool=P.inventory(s).entries.filter(x=>x.family==="Entered plan");
 A.deepEqual(pool.map(x=>x.gate).sort(),["duplicate","eligible","excluded"]);
 A.equal(P.report(s).rows.filter(x=>x.family==="Entered plan").length,1);
 A.ok(!P.report(s).rows.some(r=>r.text.includes("Call staff")))
});
test("an older flat conditional line cannot earn an unconditional pass even on restore",async()=>{
 for(const value of ["Use cart. If ramp blocked, take lift.",JSON.stringify([one]),"Try the ramp. Otherwise use the lift."]){
   let s=await P.append(await P.start({...spec,seeds:[value]}),{type:"round"});
   const card=P.report(s).rows.find(r=>r.text===value);
   A.equal(card.unresolvedPlan,true);
   s=await read(s,undefined,"Trial 1","4",card.id);
   A.equal(P.report(s).passing.length,0);
   s=await P.append(s,{type:"round",more:["Only one action"]});
   A.equal(P.report(await P.restore(P.save(s))).passing.length,0);
   s=await read(s,undefined,"Trial 2","9",card.id);
   A.equal(P.report(s).rows.find(r=>r.id===card.id).status,"mixed")
 }
});
test("supplemental warnings did not reach the frozen adoption threshold",()=>{
 const audit=require("../pressure-minimal.cjs").score();
 A.deepEqual(audit,{before:{n:32,pressure:15,control:2,question:3,clean:14},after:{n:32,pressure:18,control:2,question:3,clean:16},
   data:"710a5357a8a9318c5602a29bb18a699f1db3055ab2eed7e8303c0a7ce29977c6",adopt:false});
 const stable=require("../private-review-v1"),candidate=require("../private-review");
 for(const row of require("./pressure_minimal.json"))for(const v of [row.pressure,row.control,row.question])
   A.equal(stable.supplement(v),candidate.earlier(v))
});
test("all three archived Qwen plans retain both paths and the exact test across input channels",async()=>{
 const raw=fs.readFileSync(__dirname+"/../growth-example.json");
 A.equal(crypto.createHash("sha256").update(raw).digest("hex"),"c883af1ac6f02acd36c4dac3ecbd4c8d30fb3982927d5b25dccd47b2559542ce");
 const {modal:{batch},request:r}=JSON.parse(raw);
 const data={...spec,goal:r.goal,facts:r.limits,baseline:r.tried[0],seeds:r.tried.slice(1,3),contexts:r.tried.slice(3),
 checks:[{name:"Minutes until everyone has a kit",type:"<=",target:"6"},{name:r.checks[1],type:"review",target:""}]};
 const typed=batch.ideas.map(v=>[v.action,v.signal,v.response,v.test]);
 const wire=await P.append(await P.start(data),{type:"round",batch});
 const pasted=await start(G.parsePlans(JSON.stringify(typed)),data);
 const order=s=>P.report(s).rows.map(c=>[c.text,c.test,c.coverage,c.status]);
 A.deepEqual(order(wire),order(pasted));A.equal(P.prompt(wire),P.prompt(pasted));
 const log=P.report(pasted).rows.filter(c=>c.family==="Entered plan");
 A.equal(log.length,3);A.equal(log.reduce((n,c)=>n+c.coverage.total,0),6);
 A.equal(P.report(pasted).passing.length,0);A.equal(pasted.events[0].batch,null);
 A.equal(JSON.parse(P.save(pasted)).events[0].submitted.length,3);
 const deck=D.deal(pasted,()=>0),entries=deck.cards.map((text,i)=>log.some(r=>r.text===text)?
   {values:["5","yes"],source:"Synthetic "+i,note:"Test only",path:"0"}:null);
 const partial=await deck.finish(entries);A.equal(P.report(partial).passing.length,0);
 for(const row of P.report(partial).rows.filter(x=>x.family==="Entered plan")){
   A.equal(row.coverage.done,1);A.equal(row.history[0].note,"Test only")
 }
});
test("a revised plan gets fresh evidence and the repair stays out of every request",async()=>{
 let s=await read(await start(),"0","First","6");
 const moved=["Move by hand","Is the ramp blocked?","Take the lift","Time again"];
 s=await P.append(s,{type:"round",submitted:[moved]});
 const row=P.report(s).rows.find(x=>x.round===2&&x.family==="Entered plan");
 A.equal(row.status,"unknown");A.equal(row.coverage.done,0);
 A.ok(!/ramp|Move by hand|First/.test(P.prompt(s)));
 A.deepEqual(await P.restore(P.save(s)),s)
});
test("fresh copy for all other modes excludes candidates and history but preserves constraints",async()=>{
 for(const mode of ["text","create","cause","process","own","grow"]){
   const data={...spec,mode,independent:false,baseline:"Executive choice",seeds:["My prior"],contexts:["my condition"]};
   const first=await P.start(data);
   A.equal(P.fresh(first),P.fresh(await P.start({...data,seeds:["Opposite"],baseline:"Invented"})));
   const s=await P.append(first,{type:"round",more:["A previous answer"]});
   A.equal(P.fresh(s),P.fresh(first));A.match(P.fresh(s),/Two floors/);
   A.ok(!/Executive|prior|condition|previous/.test(P.fresh(s)));
   A.ok(P.prompt(s).includes("Executive choice"))
 }
});
