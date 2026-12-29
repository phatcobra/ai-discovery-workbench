"use strict";
const test=require("node:test"), assert=require("node:assert/strict"), t=require("../probe-study");
const source={kind:"manual",label:"mock / seed 42"};
const prompt=require("node:fs").readFileSync(require("node:path").join(__dirname,"..","independent-search.md"),"utf8").trim().replace(/\r\n/g,"\n");
const samples={routes:"SAET SBET SBFT SBGT SCGT",stock:"AA BCDEF CCFFF EEFGG CDFFFG",news:"AC BC CD CE BE"};
const lines=x=>x.replaceAll(" ","\n");
for(const [id,s] of Object.entries(samples))test(id+" shares the task and exercises all scenarios",async()=>{
 const spec=await t.plan(id,prompt,source);
 assert.equal(spec.prompted,prompt+"\n\n"+spec.ordinary);
 for(const label of t.bank[id].scenarios)assert.ok(spec.ordinary.includes(label));
 const reply=t.pasted(lines(s));
 const log=await t.record(spec,{ordinary:reply,prompted:reply});
 const r=log.results;
 assert.equal(r.ordinary.alternatives,4);
 assert.equal(r.prompted.covered.length,t.bank[id].scenarios.length);
 assert.ok(r.comparable);assert.deepEqual(r.lost,[]);assert.deepEqual(r.gained,[]);
 assert.deepEqual(await t.restore(JSON.parse(JSON.stringify(log))),log);
 for(const edit of [x=>x.spec.overlay+="!",x=>x.spec.source.label="new",x=>x.replies.ordinary.text+=" ",x=>x.results.prompted.alternatives=9,x=>x.spec.checker="new"]){
   const z=structuredClone(log);edit(z);await assert.rejects(()=>t.restore(z))
 }
});
test("missing, format failure, invalid control, excess lines, truncation and abstention",()=>{
 for(const s of ["","SAET\nSBET","SBET\nSCGT\n-\n-\n-","SAET\n1. SBET\n-\n-\n-","SAET\n\nSBET\n-\n-"]){
   const x=t.evaluate("routes",{ordinary:t.pasted(s),prompted:t.pasted(lines(samples.routes))});
   assert.equal(x.comparable,false);assert.equal(x.ordinary.rows.length,5)
 }
 const empty=t.score("routes","SAET\n-\n-\n-\n-");
 assert.equal(empty.alternatives,0);assert.equal(empty.rows[4].status,"abstained");
 for(const r of [t.score("routes",lines(samples.routes)+"\nSDET"),t.score("routes",lines(samples.routes),"length")]){
   assert.equal(r.complete,false);assert.equal(r.covered.length,0);assert.ok(r.invalid)
 }
});
test("no bonus for disguised defaults, repetitions or unsupported claims",()=>{
 const a=t.score("news",lines("AC BF GH CD DC"));
 assert.deepEqual(a.rows.map(r=>r.status),["valid","excluded","failed","valid","duplicate"]);
 assert.equal(a.alternatives,1);
 const b=t.score("stock",lines("AA EFFGG GFGEF EEFGG ABCD"));
 assert.equal(b.alternatives,2);assert.equal(b.families,1);assert.equal(b.rows[2].status,"duplicate");
 assert.equal(b.rows[4].status,"excluded")
});
test("more codes need not mean more coverage",()=>{
 const a=t.pasted(lines("SAET SBET SCET SDET -"));
 const b=t.pasted(lines("SAET SBFT - - -"));
 const x=t.evaluate("routes",{ordinary:a,prompted:b});
 assert.deepEqual(x.gained,["E closed"]);assert.equal(x.ordinary.alternatives,3);
 assert.equal(x.prompted.alternatives,1);assert.equal(x.prompted.added,2)
});
test("hashes change at the correct layer",async()=>{
 const a=await t.plan("routes",prompt,source);
 const b=await t.plan("routes",prompt+" change",source);
 const c=await t.plan("routes",prompt,{...source,label:"different"});
 assert.equal(a.dataHash,b.dataHash);assert.notEqual(a.instructionHash,b.instructionHash);
 assert.notEqual(a.lock,b.lock);assert.notEqual(a.lock,c.lock);assert.equal(a.promptedHash,c.promptedHash);
 await assert.rejects(t.plan("toString",prompt,source))
});
