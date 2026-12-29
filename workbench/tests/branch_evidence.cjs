"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const P=require("../personal-search"),D=require("../trial-deck");
const spec={goal:"Move donations",mode:"grow",independent:true,pathEvidence:true,
  facts:"",bans:[],baseline:"Cart",seeds:["Ramp","Stairs"],checks:[{name:"time",type:"<",target:"5"}]};
const round=s=>P.append(s,{type:"round"});
const first=async(change={})=>round(await P.start({...spec,...change}));
const choice=s=>P.report(s).rows.find(x=>x.plan.some(p=>p.signal));
const observe=(s,path,values=["4"],id=choice(s).id)=>P.append(s,
  {type:"observe",id,path,values,source:"Fixture "+s.events.length});

test("a single success, repeated success and unassigned success all leave the fallback open",async()=>{
 let s=await first();
 for(const path of [undefined,"0","0"]){
   s=await observe(s,path);
   assert.equal(choice(s).status,"unknown");
   assert.deepEqual(P.report(s).passing,[])
 }
 assert.equal(choice(s).coverage.done,1);
 assert.equal(choice(s).coverage.unassigned,1);
 s=await observe(s,"1");
 assert.equal(choice(s).status,"pass");
 assert.equal(choice(s).coverage.done,2);
 assert.equal(P.report(s).passing.length,1);
 const next=await round(s);
 assert.deepEqual(await P.restore(P.save(next)),next);
 assert(!P.prompt(next).includes("Fixture"))
});

test("one cited trial cannot satisfy mutually exclusive paths",async()=>{
 const s=await observe(await first(),"0");
 const record=source=>P.append(s,{type:"observe",id:choice(s).id,path:"1",source,values:["4"]});
 await assert.rejects(record(" FIXTURE   １ "),/different path/);
 await assert.rejects(record("\u200D"),/evidence or source/);
 assert.equal(choice(await record("Fixture 2")).status,"pass")
});

test("each path needs a complete record, with exhaustive checks of all 16 two-path outcome pairs",async()=>{
 const base=await first({checks:[...spec.checks,{name:"intact",type:"review"}]});
 const states=[null,["4","yes"],["5","yes"],["","yes"]];
 for(const a of states)for(const b of states){
   let s=base;
   if(a)s=await observe(s,"0",a);
   if(b)s=await observe(s,"1",b);
   const expected=[a,b].includes(states[2])?"fail":a===states[1]&&b===states[1]?"pass":"unknown";
   assert.equal(choice(s).status,expected);
   assert.equal(choice(s).coverage.done,[a,b].filter(x=>x===states[1]).length)
 }
 let s=await observe(base,"0",["4",""]);
 s=await observe(s,"0",["","yes"]);
 s=await observe(s,"1",["4","yes"]);
 assert.equal(choice(s).status,"unknown")
});

test("counterexamples persist and only conflicting observations for the same path are mixed",async()=>{
 const s=await observe(await first(),"1",["5"]);
 const next=await observe(s,"0");
 assert.equal(choice(next).status,"fail");
 assert.equal(choice(next).items[0].status,"fail");
 assert.equal(choice(await observe(next,"1")).status,"mixed");
 const unassigned=await observe(await first(),undefined,["6"]);
 const complete=await observe(await observe(unassigned,"0"),"1");
 assert.equal(choice(complete).status,"fail");
 assert.equal(choice(await observe(complete,undefined)).status,"mixed")
});

test("trigger assignments are validated and locked, while ordinary ideas and older records replay",async()=>{
 const s=await first(),base=P.report(s).ordinary;
 for(const value of [1,0,"2","00",null,{},false])await assert.rejects(observe(s,value),/path/);
 await assert.rejects(observe(s,"1",["4"],base.id),/path/);
 assert.equal(P.report(await observe(s,undefined,["4"],base.id)).ordinary.status,"pass");
 const doc=JSON.parse(P.save(await observe(s,"0")));
 doc.events.at(-1).path="1";
 await assert.rejects(P.restore(JSON.stringify(doc)));
 const old=await observe(await first({pathEvidence:false}),undefined);
 assert.notEqual(old.lock,s.lock);
 assert.equal(choice(old).status,"pass");
 assert.equal(choice(old).coverage,undefined);
 assert.deepEqual(await P.restore(P.save(old)),old)
});

test("shuffled trials assign evidence to the correct card and path without exposing its provenance",async()=>{
 const s=await first();
 for(const source of [s,await round(s)]){
   const deck=D.deal(source,()=>0);
   const idx=deck.signals.findIndex(x=>x.length);
   assert(idx>=0);
   assert(!/R\d+\.|Fixture|Your idea|Usual method/.test(JSON.stringify(deck)));
   const record=deck.cards.map((_,i)=>idx===i?{values:["3"],path:"1",source:"Trial"}:null);
   const after=await deck.finish(record);
   const card=P.report(after).rows.find(x=>x.text===deck.cards[idx]);
   assert.equal(card.status,"unknown");
   assert.equal(card.coverage.done,1);
   assert.equal(card.history[0].path,"1");
   assert.equal(P.report(await observe(after,"0",["3"],card.id)).passing.length,1)
 }
});
