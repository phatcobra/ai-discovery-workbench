"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const W=require("../word-pool");
const rules={baseline:"",bans:[],checks:[]};
const result=(...statuses)=>({
 status:statuses.includes("fail")?"fail":statuses.includes("unknown")?"unknown":"pass",
 items:statuses.map(status=>({status}))
});
const pass=()=>result("pass");
const space=xs=>xs.map(x=>x.text);
const get=(ledger,text)=>ledger.find(e=>e.text===text);

test("a passing phrase can be hidden beyond the four supplied fragments",()=>{
 const words=["Call","before","noon","at","nine"];
 const check=t=>result(t.toLowerCase().includes("call before")?"pass":"fail",t.split(" ").length<=2?"pass":"fail");
 const a=W.generate(rules,[],words,check);
 assert.equal(a.ledger.length,5+20+60+120);
 assert.equal(a.cards.length,4);
 assert.equal(a.cards[0].text,"Call before");
 assert.equal(a.cards[0],get(a.ledger,"Call before"));
 assert.equal(a.ledger.filter(e=>e.vector.every(v=>v==="pass")).length,1);
 assert.deepEqual(W.generate(rules,[],words.reverse(),check),a)
});

test("verify occurrences before suppressing duplicates or reusing earlier text",()=>{
 const calls=[];
 const inputs=["Left now","Left","now","Right"];
 const rows=[{id:"R1.1",text:"Ｒight",status:"pass"}];
 const {ledger,cards}=W.generate(rules,rows,inputs,t=>{calls.push(t);return pass()});
 assert.equal(calls.length,64);
 assert.equal(calls.filter(x=>x==="Left now").length,2);
 assert.equal(ledger.filter(e=>e.text==="Left now"&&e.gate==="duplicate").length,1);
 assert.equal(get(ledger,"Right").gate,"duplicate");
 assert.ok(ledger.every(e=>e.vector[0]==="pass"));
 assert.ok(cards.every(x=>x.gate==="eligible"))
});

test("literal punctuation can change the result even when the exclusion key is identical",()=>{
 const check=t=>result(t==="Call!"?"pass":"fail");
 const a=W.generate(rules,[],["Call","Call!"],check);
 assert.deepEqual(a,W.generate(rules,[],["Call!","Call"],check));
 assert.equal(a.cards[0].text,"Call!");
 assert.equal(get(a.ledger,"Call").gate,"eligible");
 assert.equal(get(a.ledger,"Call!").gate,"eligible");
 const b=W.generate({...rules,bans:["CALL?"]},[],["Call","Call!"],()=>assert.fail("Excluded phrase reached verifier"));
 assert.equal(b.cards.length,0);
 assert.ok(b.ledger.every(e=>e.gate==="excluded"&&e.vector===null))
});

test("hard exclusions survive reassembly, aliases and longer permutations",()=>{
 const r={...rules,bans:["Blue bus!","train"]};
 const rows=[{id:"R1.2",text:"bus stop.",block:{reason:"Closed"}}];
 const calls=[];
 const {ledger}=W.generate(r,rows,["Ｂlue","b\u200bus","stop","ride","TRAIN!"],t=>{calls.push(t);return pass()});
 for(const t of ["TRAIN!","Ｂlue b\u200bus","Ｂlue b\u200bus ride","ride Ｂlue b\u200bus stop","ride b\u200bus stop Ｂlue"]){
   const e=get(ledger,t);
   assert.equal(e.gate,"excluded");
   assert.equal(e.vector,null);
   assert.ok(!calls.includes(t))
 }
 assert.ok(calls.includes("b\u200bus Ｂlue"));
 assert.ok(ledger.every(e=>e.gate==="excluded"||!e.text.includes("TRAIN!")))
});

test("reserved ordinary answer can contribute to a join but cannot multiply by duplication",()=>{
 const r={...rules,baseline:"Post"};
 const a=W.generate(r,[],["post","more"],pass);
 assert.deepEqual(space(a.cards),["more","more Post","Post more"]);
 assert.equal(get(a.ledger,"post").gate,"duplicate");
 assert.equal(a.ledger.length,4);
 const b=W.generate({...r,bans:["Post"]},[],["more"],pass);
 assert.deepEqual(space(b.cards),["more"])
});

test("rank complete passes before missing evidence, then use fewest failures and content ties",()=>{
 const statuses={A:["fail","fail"],B:["pass","fail"],C:["pass","unknown"],D:["pass","pass"],E:["fail","pass"]};
 const check=t=>result(...(statuses[t]||["fail","fail"]));
 const a=W.generate(rules,[],["E","D","C","B","A"],check);
 assert.deepEqual(space(a.cards),["D","C","B","E"]);
 assert.deepEqual(a.cards[1].vector,["pass","unknown"]);
 assert.deepEqual(a,W.generate(rules,[],["A","B","C","D","E"],check))
});

test("a literal repair is reverified, gated, and never inherits an outcome",()=>{
 const r={...rules,checks:[{type:"avoids",name:"[a+b]"},{type:"contains",name:"stage"},{type:"words",name:"2"}]};
 const bad={text:"[A+B] aaaab",id:"R1.1",status:"fail",items:result("fail","fail","pass").items};
 const rows=[bad,{...bad,text:"other",status:"unknown"},{...bad,text:"sample",status:"pass"}];
 const a=W.generate(r,rows,[],t=>result(t==="aaaab stage"?"pass":"fail","unknown"));
 assert.equal(a.ledger.length,1);assert.equal(a.cards[0].text,"aaaab stage");
 assert.deepEqual(a.cards[0].vector,["pass","unknown"]);assert.equal(a.cards[0].parent,"R1.1");
 assert.equal(bad.text,"[A+B] aaaab");
 const b=W.generate({...r,bans:["aaaab stage"]},rows,[],()=>assert.fail("Banned edit sent to verifier"));
 assert.equal(b.ledger[0].gate,"excluded");assert.equal(b.cards.length,0)
});

test("bounded depth covers every ordering within each cap and logs overlength text separately",()=>{
 for(const [n,depth,size] of [[9,4,3609],[10,3,820],[16,3,3616],[17,2,289],[65,2,4225]]){
   const inputs=Array.from({length:n},(_,i)=>String(i));
   const {depth:got,ledger}=W.generate(rules,[],inputs,pass);
   assert.equal(got,depth);assert.equal(ledger.length,size);
   assert.equal(new Set(space(ledger)).size,size);
   assert.ok(ledger.every(e=>e.text.split(" ").length<=depth))
 }
 assert.throws(()=>W.generate(rules,[],Array.from({length:66},(_,i)=>String(i)),pass),/65/);
 const a=W.generate(rules,[],["a".repeat(600),"b".repeat(600),"c".repeat(598),"d".repeat(599)],t=>{
   assert.ok(t.length<=1800);return pass()
 });
 assert.ok(a.ledger.some(e=>e.text.length===1800&&e.gate==="eligible"));
 assert.ok(a.ledger.some(e=>e.text.length===1801&&e.gate==="length"&&e.vector===null))
});
