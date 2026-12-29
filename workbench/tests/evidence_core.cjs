"use strict";
// Standalone evaluator checks. No workspace evidence, provider or remote services.
const test = require("node:test");
const assert = require("node:assert/strict");
const {prepare,assess,summarize} = require("../evidence-core.js");
const rule = (op="=",target="0",name="Errors")=>({name,op,target});
const criteria = [rule(),rule("<=","10","Seconds")];
const observed = "Recorded trial A";
const arms = ["control","alternative","combined"];
const row = (id,arm,family,excluded=false,values=["0","8"],source=observed)=>({
  id,arm,family,excluded,source,values
});

test("one to four clean named thresholds, no mutation or duplicate aliases",()=>{
  const raw = Object.freeze([Object.freeze(rule("<","  +4.9 ","  p95    ms "))]);
  assert.deepEqual(prepare(raw),[rule("<","+4.9","p95 ms")]);
  const four = [...criteria,rule(">","0","Count"),rule(">=","-1","Delta")];
  assert.equal(prepare(four).length,4);
  for (const bad of [null,[],[...four,rule()],Array(1),[null],[rule("==")],
       [rule("=",null)],[rule("=",0)],[rule("=","1"," \u200b ")],
       [rule(),rule("=","123","ｅＲＲＯＲＳ ")],[rule(),rule("=","0","err\u200bors")]])
    assert.throws(()=>prepare(bad));
});

test("strict and inclusive thresholds compare exact decimal values",()=>{
  const status = (measured,op,threshold)=>assess([rule(op,threshold)],[measured],observed).status;
  for (const [a,b] of [["1.00","+01"],["-0",".0"],["-.125","-0.1250"],["4.","004"]]) {
    for (const op of ["=","<=",">="]) assert.equal(status(a,op,b),"pass");
    for (const op of ["<",">"]) assert.equal(status(a,op,b),"fail");
  }
  for (const [a,b] of [
    ["9007199254740992","9007199254740993"],
    ["0.3","0.30000000000000000000000000000000001"],
    ["-0.00000000000000000001","-0.000000000000000000009"],
    ["9".repeat(63)+"8","9".repeat(64)],
    ["0","."+"0".repeat(62)+"1"]
  ]) {
    assert.equal(status(a,"<",b),"pass");
    assert.equal(status(a,"=",b),"fail");
    assert.equal(status(a,">=",b),"fail");
    assert.equal(status(b,">",a),"pass");
    assert.equal(status(b,"<=",a),"fail");
  }
});

test("bad numbers, implicit coercions and missing slots are rejected",()=>{
  const trap = {toString(){assert.fail("Unexpected type coercion");}};
  for (const v of [null,true,1,Infinity,NaN,[],{},trap,"Infinity","NaN","+",".","1e-4",
        "0.1ms","1,000","2+2","9".repeat(65),"1\n2","Math.random()","0x01","--2"]) {
    assert.throws(()=>prepare([rule("=",v)]),/decimal/);
    assert.throws(()=>assess([rule()],[v],observed),/decimal/);
  }
  for (const values of [[],["0","3"],Array(1),null,{}])
    assert.throws(()=>assess([rule()],values,observed));
  assert.throws(()=>assess([rule()],["0"],trap),/text source/);
});

test("source required even on a numerical failure, explicit failure outranks incomplete data",()=>{
  for (const source of ["","  ","\u200b\u2060\t"]) {
    const missing = assess(criteria,["0","22"],source);
    assert.equal(missing.status,"missing");
    assert.deepEqual(missing.checks.map(c=>c.status),["missing","missing"]);
  }
  const failed = assess(criteria,[" ","10.00000000001"],observed);
  assert.equal(failed.status,"fail");
  assert.deepEqual(failed.checks.map(c=>c.status),["missing","fail"]);
  assert.match(failed.checks[1].detail,/10\.00000000001/);
  assert.equal(assess(criteria,["1",""],observed).status,"fail");
  assert.equal(assess(criteria,["0",""],observed).status,"missing");
  assert.equal(assess(criteria,["0","10"],observed).status,"pass");
});

test("pass counts include excluded defaults. Diversity only counts named eligible families once",()=>{
  const entries = [
    row("1","control","Queue    rule"),row("2","control","ＱUEUE \n rule"),
    row("3","control","Reference",true),row("4","control"," ",false),
    row("5","control","Repeat",false,["1",""]),
    row("6","control","Switch",false,["0","3"],""),
    row("7","alternative","queue RULE"),row("8","alternative","Switch"),
    row("9","alternative","Repeat"),row("10","alternative","Timed"),
    row("11","combined","timed"),row("12","combined","Reference",true)
  ];
  const snapshot = structuredClone(entries);
  const result = summarize(criteria,entries,arms);
  assert.deepEqual(entries,snapshot);
  assert.deepEqual(result.groups,[
    {arm:"control",total:6,pass:4,fail:1,missing:1,eligiblePass:2,
     families:["queue rule"],shared:["queue rule"],novel:[]},
    {arm:"alternative",total:4,pass:4,fail:0,missing:0,eligiblePass:4,
     families:["queue rule","repeat","switch","timed"],shared:["queue rule","timed"],novel:["repeat","switch","timed"]},
    {arm:"combined",total:2,pass:2,fail:0,missing:0,eligiblePass:1,
     families:["timed"],shared:["timed"],novel:["timed"]}
  ]);
  assert.equal(result.warnings.length,1);
  assert.deepEqual(result.rows.map(r=>r.id),entries.map(r=>r.id));
  assert.deepEqual(result.rows.slice(0,6).map(r=>r.eligible),[true,true,false,false,false,false]);
  assert.deepEqual(summarize(criteria,entries.reverse(),arms).groups,result.groups);
});

test("a conflicting flag even on an incomplete observation removes all diversity credit for that label",()=>{
  const entries = [
    row("1","control","Clamp"),
    row("2","alternative","CLAMP"),
    row("3","combined"," C\u200blamp ",true,["0",""],"")
  ];
  const result = summarize(criteria,entries,arms);
  assert.equal(result.warnings.length,1);
  assert.match(result.warnings[0],/clamp/);
  assert.ok(result.rows.every(r=>!r.eligible));
  assert.ok(result.groups.every(g=>g.eligiblePass===0 && g.families.length===0));
  assert.deepEqual(result.groups.map(g=>g.pass),[1,1,0]);
  assert.deepEqual(result.rows.map(r=>r.excluded),[false,false,true]);
});

test("empty, duplicate, ambiguous or foreign entries cannot inflate a comparison",()=>{
  const a = row("id1","control","A");
  for (const entries of [[a,a],[a,{...a,arm:"combined"}],[{...a,id:""}],
       [{...a,arm:"external"}],[{...a,family:null}],[{...a,excluded:"false"}],Array(2)])
    assert.throws(()=>summarize(criteria,entries,arms));
  for (const groups of [[],[""],["control","control"],[null],Array(1)])
    assert.throws(()=>summarize(criteria,[],groups));
  const none = summarize(criteria,[],arms);
  assert.deepEqual(none.groups.map(g=>g.total),[0,0,0]);
  assert.ok(none.groups.every(g=>g.shared.length===0 && g.novel.length===0));
  const unusual = summarize(criteria,[row("__proto__","constructor","__proto__")],["constructor"]);
  assert.deepEqual(unusual.groups[0].families,["__proto__"]);
  assert.deepEqual(JSON.parse(JSON.stringify(unusual)),unusual);
});
