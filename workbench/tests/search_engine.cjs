"use strict";
// Run with node tests/search_engine.cjs. No provider, network or workspace data.
const test = require("node:test");
const assert = require("node:assert/strict");
const {prepare,check} = require("../search-engine.js");
const spec = {
  points:[[-2,2],[-1,1],[0,0],[1,1],[2,2]],
  bans:["x","0","mul(x,x)"],limit:31
};
function rows(formulas, rules=spec) {
  const entries = [...formulas];
  while (entries.length < 5) entries.push("x");
  return check(rules,JSON.stringify(entries.map(formula=>({formula}))),"plain").rows;
}
function one(formula,rules=spec) { return rows([formula],rules)[0]; }
const prop = (p=0.02)=>({formula:"abs(x)",p});
const batch = (...items)=>JSON.stringify([...items,...Array(5-items.length).fill(prop())]);

test("contract normalization is independent of input order and does not mutate it",()=>{
  const raw = {...spec,bans:[" x ","0","mul(x,x)"],points:[...spec.points].reverse()};
  const normalized = prepare(raw);
  assert.deepEqual(normalized,spec);
  assert.equal(raw.points[0][0],2);
  assert.equal(raw.bans[0]," x ");
  assert.deepEqual(one("abs(x)",raw),one("abs(x)",normalized));
});

test("rejects missing, unsafe, oversized and ambiguous rules",()=>{
  for (const points of [null,[],[[0,0],[1,1]],Array(33),Array(4),
       [[0,0],[1,1],[0,2]], [[0,0],[1,1],[2,"2"]], [[0,0],[1,1],[2,3,4]],
       [[0,0],[1,1],[2.1,2]], [[0,0],[1,1],[2,-10001]]])
    assert.throws(()=>prepare({...spec,points}));
  for (const limit of [0,-1,32,1.1,NaN,"10",true]) assert.throws(()=>prepare({...spec,limit}));
  for (const bans of [null,[],Array(6).fill("x"),[""],["abs(x);"],[[]],["x".repeat(257)]])
    assert.throws(()=>prepare({...spec,bans}));
  assert.throws(()=>prepare(null));
  const rules = {...spec,limit:1,points:[[-10000,-10000],[0,0],[10000,10000]]};
  assert.deepEqual(prepare(rules),rules);
});

test("strict batch shape and bounded size",()=>{
  for (const text of [null,[], "", "[]","[}","{}",batch().slice(0,-1),
        " ".repeat(16385)+batch(),JSON.stringify(Array(6).fill(prop()))])
    assert.throws(()=>check(spec,text,"tail"));
  assert.throws(()=>check(spec,batch(),"unguarded"));
  const invalid = batch(null,[],{formula:"x",p:.01,score:1},{p:.05}, {formula:"abs(x)"});
  assert.ok(check(spec,invalid,"tail").rows.every(r=>!r.valid && r.reason==="Invalid fields"));
  assert.ok(check(spec,batch(),"plain").rows.every(r=>r.reason==="Invalid fields"));
});

test("escaped and duplicate JSON keys rejected without affecting valid neighbors",()=>{
  const text = String.raw`[{"formula":"x","form\u0075la":"abs(x)","p":0.01},
    {"formula":"abs(x)","p":0.9,"\u0070":0.03},
    {"formula":"\"p\": {, ]", "p":0.02},
    {"formula":"abs(x)", "__proto__":{"p":0.02}},
    {"formula":"abs(x)","p":0.03}]`;
  const got = check(spec,text,"tail").rows;
  assert.deepEqual(got.map(r=>r.reason),["Invalid fields","Invalid fields","Invalid formula","Invalid fields","Passed"]);
  assert.match(got[0].trace,/twice/);
  assert.match(got[1].trace,/twice/);
  assert.equal({}.p,undefined);
});

test("p is a strict numeric gate. It cannot inflate quality or claim normalization",()=>{
  for (const p of [0,-1,0.10,0.11,null,"0.01",true,[],{}]) {
    const got = check(spec,batch(prop(p)),"tail").rows;
    assert.equal(got[0].reason,"Invalid probability");
    assert.equal(got[1].valid,true);
  }
  assert.equal(check(spec,batch().replace("0.02","1e500"),"tail").rows[0].reason,"Invalid probability");
  const a = check(spec,batch(prop(0.0001)),"tail").rows[0];
  const b = check(spec,batch(prop(0.099999)),"tail").rows[0];
  assert.deepEqual({...a,p:null},{...b,p:null});
  assert.deepEqual({...a,p:null},one("abs(x)"));
});

test("only the bounded grammar is accepted",()=>{
  for (const text of ["","(","y","X","{}","abs()","abs(1,2)","abs(x","add(x)",
       "x + 1","x);","x//comment","globalThis.flag=1","Math.max(x,2)","process.exit()",
       "__proto__", "constructor()", "NaN", "-101", "101","+0001","1e2","1.1","--1",
       "abs(".repeat(40)+"x"+")".repeat(40), "x"+" ".repeat(256)])
    assert.equal(one(text).reason,"Invalid formula",text);
  assert.equal(one("  add ( abs(x) , sub(+100, 100) )  ").valid,true);
  assert.equal(one("abs( sub(x,-0) )").valid,true);
  assert.equal(one("abs(".repeat(30)+"x"+")".repeat(30)).nodes,31);
  assert.equal(one("abs(x)",{...spec,limit:1}).reason,"Too large");
});

test("intermediate and total error overflow are rejected even when the final value looks small",()=>{
  const times100 = n=>"mul(100,".repeat(n)+"1"+")".repeat(n);
  const overflow = "min(0,"+times100(8)+")";
  const result = one(overflow);
  assert.equal(result.reason,"Unsafe arithmetic");
  assert.match(result.trace,/x=-32/);
  assert.throws(()=>prepare({...spec,bans:[overflow]}),/Unsafe/);
  const large = "mul(20,"+times100(7)+")";
  assert.equal(one(large).reason,"Unsafe arithmetic");
  assert.match(one(large).trace,/Total absolute/);
});

test("constant-insensitive structure and exact grid behavior exclude disguised whole baselines",()=>{
  const rules = {...spec,bans:["add(2,x)","sub(x,1)","abs(x)"]};
  assert.equal(one("add(x,99)",rules).reason,"Banned structure");
  assert.equal(one("sub(x,55)",rules).reason,"Banned structure");
  assert.equal(one("sub(55,x)",rules).reason,"Missed examples");
  assert.equal(one("max(x,sub(0,x))",rules).reason,"Banned behavior");
  assert.equal(one("min(abs(x),2)",rules).valid,true);
  assert.equal(one("min(abs(x),32)",rules).reason,"Banned behavior");
  const extra = {...rules,points:[...rules.points,[40,32]]};
  assert.equal(one("min(abs(x),32)",extra).valid,true);
  assert.equal(one("min(abs(x),32)",extra).behavior.split(",").length,66);
});

test("a rejected earlier proposal cannot crowd out a passing one",()=>{
  const formulas = ["min(abs(x),1)","min(abs(x),2)","min(3,abs(x))","abs(x)","max(x,sub(0,x))"];
  const got = rows(formulas);
  assert.deepEqual(got.map(r=>r.reason),["Missed examples","Passed","Repeated structure","Passed","Repeated behavior"]);
  assert.deepEqual(got.map(r=>r.eligible),[true,true,false,true,false]);
  assert.equal(got[0].error,2);
  assert.equal(got[0].misses,2);
  assert.match(got[0].trace,/x=-2 gave 1, expected 2/);
  assert.equal(got[1].error,0);
  assert.equal(got[1].misses,0);
  assert.equal(got[1].nodes,4);
  assert.deepEqual(got,rows(formulas));
});

test("behavioral niches are computed independently of proposal labels",()=>{
  const formulas = ["0","x","sub(0,x)","abs(x)","sub(0,abs(x))","abs(sub(abs(x),5))"];
  assert.deepEqual(formulas.map(f=>one(f).niche),["Flat","Rising","Falling","Valley","Peak","Multiple turns"]);
});
