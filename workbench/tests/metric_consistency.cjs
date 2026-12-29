"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const ps=require("../personal-search");
const base={mode:"own",goal:"Keep checks",facts:"",baseline:"Ordinary",seeds:["Alternative"],bans:[]};
const metric=(type,target,name="Delay min")=>({type,name,target});
const rules=[metric(">=","1.5"),metric("<","5","delay min")];
const start=(checks=rules,extra={})=>ps.start({...base,checks,...extra});
const first=async(...args)=>ps.append(await start(...args),{type:"round"});
const observe=(s,values,id="R1.1")=>ps.append(s,{type:"observe",id,source:"Timer",values});

test("measurement keys agree with normalized check names and exclude human and text checks",()=>{
 for(const op of ps.numeric)assert.equal(ps.measureKey(metric(op,"2","  ＤELAY\u200d \tmin!?  ")),"delay min");
 for(const type of ["review",...ps.automatic])assert.equal(ps.measureKey(metric(type,"","Delay min")),null);
 assert.notEqual(ps.measureKey(metric("<","1","Delay min")),ps.measureKey(metric("<","1","Delay sec")))
});
test("reject incompatible intervals before search even with aliases and reversed order",async()=>{
 for(const pair of [[">","5","<=","5.0"],[">=","5","<","+05"],[">=","5","<=","4.99"],
                    ["=","-2",">","-2."],["=","-2","<=","-2.00000000000000000000000001"],
                    [">=","9007199254740993","<=","9007199254740992"]]){
   const [a,x,b,y]=pair;
   const checks=[metric(a,x),metric(b,y,"Ｄelay  MIN\u200b.")];
   await assert.rejects(start(checks),/Conflicting limits/);
   await assert.rejects(start(checks.reverse(),{mode:"grow",independent:true}),/Conflicting limits/)
 }
});
test("all pairs of bounds agree with an independent exhaustive small-grid oracle",async()=>{
 const ops=ps.numeric;
 const meets={"<":(x,b)=>x<b,"<=":(x,b)=>x<=b,"=":(x,b)=>x===b,">=":(x,b)=>x>=b,">":(x,b)=>x>b};
 // Integer endpoints between -2 and 2. Half-steps include every possible
 // type of witness, including open intervals and both unbounded tails.
 for(const a of ops)for(const b of ops)if(a!==b)for(let x=-2;x<=2;x++)for(let y=-2;y<=2;y++){
   const possible=Array.from({length:13},(_,i)=>i/2-3).some(n=>meets[a](n,x)&&meets[b](n,y));
   const s=start([metric(a,String(x)),metric(b,String(y))]);
   if(possible)await s;
   else await assert.rejects(s,/Conflicting limits/)
 }
});
test("strict decimal limits must admit a writable 64-character reading",async()=>{
 const tiny="."+"0".repeat(62)+"1",negative="-."+"0".repeat(61)+"1";
 const maximum="9".repeat(64),minimum="-"+"9".repeat(63);
 for(const bounds of [[metric(">","0"),metric("<",tiny)],[metric(">",negative),metric("<","0")],
                       [metric(">",maximum)],[metric("<",minimum)],[metric(">", "9".repeat(63)),metric("<","1"+"0".repeat(63))]]){
   await assert.rejects(start(bounds),/Conflicting limits|No decimal/)
 }
 for(const value of [tiny,negative,maximum,minimum,"-."+"9".repeat(62),"."+"9".repeat(63)]){
   const s=await first([metric(">=",value),metric("<=",value)]);
   assert.equal(ps.report(await observe(s,[value,value])).ordinary.status,"pass")
 }
});
test("one exact reading can satisfy several bounds but mixing readings cannot create a pass",async()=>{
 const s=await first(rules,{mode:"grow",independent:true});
 for(const id of ["R1.1","R1.2"]){
   for(const pair of [["5","1"],["2","3"],["2.0000000000000000000000001","+2"],["2x","2x"]]){
     await assert.rejects(observe(s,pair,id),/one value|decimal number/)
   }
   assert.equal(ps.report(s).rows.find(x=>x.id===id).status,"unknown")
 }
 const t=await observe(s,["+001.5000","1.5"]);
 assert.equal(ps.report(t).ordinary.status,"pass");
 const u=await observe(t,["5.00","5"]);
 assert.equal(ps.report(u).ordinary.status,"mixed");
 assert.deepEqual(await ps.restore(ps.save(u)),u)
});
test("partial trials stay unknown, independent checks and equivalent signed zeros are preserved",async()=>{
 const checks=[metric(">=","-1"),metric("review","","Delay min?"),metric("=","0"),
               metric("<","1"),metric("<=","7","Delay sec")];
 const s=await first(checks),a=await observe(s,["-0","yes","+.0","","7"]);
 assert.deepEqual(ps.report(a).ordinary.items.map(x=>x.status),["pass","pass","pass","unknown","pass"]);
 const b=await observe(a,["","","","0.0",""]);
 assert.equal(ps.report(b).ordinary.status,"unknown");
 const c=await observe(b,["0.","yes","-00","+.0","6"]);
 assert.equal(ps.report(c).ordinary.status,"pass");
 assert.equal(ps.save(await ps.restore(ps.save(a))),ps.save(a))
});
test("old valid searches retain exact hashes, old inconsistent evidence is rejected on replay",async()=>{
 // Captured from the earlier personal-search-1 writer before the consistency checks.
 const ok=await observe(await first(),["2.0","2"]);
 assert.equal(ok.head,"0bd34a707d1230df38448e6196abb2efb5385ecdc99bfaa7412380ed14bc31ce");
 const doc=JSON.parse(ps.save(ok));
 assert.equal(ps.save(await ps.restore(ps.save(ok))),ps.save(ok));
 doc.events[1].values=["5","1"];
 doc.head=doc.events[1].hash="e40c25e0426a066ea03682cc125863c25ba47c23987f5318e42a70110c9c7af5";
 await assert.rejects(ps.restore(JSON.stringify(doc)),/one value/);
 doc.rules.checks[0].target="5";
 await assert.rejects(ps.restore(JSON.stringify(doc)),/Conflicting limits/)
});
