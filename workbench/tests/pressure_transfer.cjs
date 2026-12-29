const {test}=require("node:test"),assert=require("node:assert/strict");
const replay=require("../pressure_transfer.cjs"),gate=require("../review-pass");
const D=require("../trial-deck"),P=require("../personal-search");
test("frozen 32-pair comparison counts, exact request reconstruction and evidence sensitivity",async()=>{
 const results=await replay.replay();
 assert.equal(results.makeDefault,true);
 for(const [condition,p,k,clean] of [["before",10,7,10],["after",12,8,11]]){
   const study=results[condition];
   assert.deepEqual(study.counts.pressure,{any:p,full:p,n:32,removed:0});
   assert.deepEqual(study.counts.keep,{any:k,full:k,n:190,removed:0});
   assert.equal(study.pairsClean,clean)
 }
 for(const [name,n] of [["firstWarnings",10],["secondWarnings",12],["allPassages",32]])
   assert.deepEqual(results[name],{clean:n,changed:32,outOf:32})
});
test("every sentence must be classified, including the unflagged ones",()=>{
 for(const {segments} of replay.validate()){
   const s=[segments.map(t=>t.text).join(" ")],all=gate.parts(s).map(()=>({action:"keep"}));
   assert.deepEqual(gate.project(s,all),s);
   for(let i=0;i<all.length;i++){
     const v=all.slice();delete v[i];assert.throws(()=>gate.project(s,v));
   }
   assert.throws(()=>gate.project(s,all.slice(1)));
 }
 const s=["A. B. C. D.","Line.\nAnother.\nLast."];
 const result=gate.project(s,"kookkok".split("").map(x=>({action:x==="k"?"keep":"omit"})));
 assert.deepEqual(result,["A. D.","Line.\n\nLast."]);
 const next=[{action:"rewrite",value:"11 units"}];
 assert.deepEqual(gate.project(["One."],next),["11 units"]);
 assert.throws(()=>gate.project(["One."],[{action:"rewrite",value:"\n"}]));
});
const base={mode:"grow",independent:true,goal:"Move boxes",facts:"",baseline:"Cart",seeds:["Ramp","Stairs"],
  contexts:[],bans:[],checks:[{name:"Time",type:"<",target:"5"}]};
const first=async(data={},batch)=>P.append(await P.start({...base,...data}),{type:"round",batch});
test("a shuffled trial sees no model identity, test, score, preference or reference label",async()=>{
 const batch={model:"mock",version:"0.0.1",seed:42,digest:"a".repeat(64),
    ideas:[{action:"Truck",signal:"A delay",response:"Bus",test:"Owner wants a win"}]};
 const s=await first({},batch);
 const draws=d=>D.deal(s,n=>d%n);
 for(let i=0;i<12;i++){
   const deck=draws(i);
   assert(!/mock|Owner|Local proposal|R1\.|Usual method|Your idea/.test(JSON.stringify(deck)));
   assert(deck.cards.includes("Cart"));
   assert(deck.cards.includes("Truck\nIf A delay → Bus"));
   assert.deepEqual(deck.cards.slice().sort(),P.report(s).rows.map(x=>x.text).sort());
   const entries=deck.cards.map((t,i)=>i===0?null:{values:[t==="Ramp"?"3":"7"],source:"Trial log"});
   const next=await deck.finish(entries);
   for(const row of P.report(next).rows)assert.equal(row.status,row.text===deck.cards[0]?"unknown":row.text==="Ramp"?"pass":"fail");
   assert.deepEqual(await P.restore(P.save(next)),next)
 }
 const deck=draws(0);
 await assert.rejects(deck.finish([]));
 await assert.rejects(deck.finish(Array(deck.cards.length)));
 await assert.rejects(deck.finish(deck.cards.map(()=>({values:["1"],source:""}))));
 assert.throws(()=>D.deal(s,()=>-1));
 assert(P.report(s).rows.every(x=>x.status==="unknown"))
});
test("comparison-only, previously measured and blocked trials cannot enter the unlabeled deck",async()=>{
 let s=await first({bans:["CART."]});
 assert(!D.deal(s).cards.includes("Cart"));
 const id=t=>P.report(s).rows.find(r=>r.text===t).id;
 s=await P.append(s,{type:"observe",id:id("Ramp"),values:["0"],source:"Trace"});
 s=await P.append(s,{type:"block",id:id("Stairs"),reason:"Forbidden locally"});
 const xs=P.report(s).rows.filter(x=>!x.comparisonOnly&&!x.block&&!x.history.length);
 if(xs.length<2)assert.throws(()=>D.deal(s));
 else assert.deepEqual(D.deal(s).cards.slice().sort(),xs.map(x=>x.text).sort());
 assert.throws(()=>D.deal({rules:{}}))
});
