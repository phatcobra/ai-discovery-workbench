"use strict";
const assert = require("node:assert/strict");
const trial = require("../probe-routes.js");
const {brief,check,scenarios} = trial;
assert.ok(brief.length<1400);
assert.match(brief,/Synthetic development/);
assert.deepEqual(scenarios,[..."ABCDEFG"].map(h=>h+" closed"));

// An independent matrix of total minutes for each pair of hubs. Null means
// that the pair is disconnected. All other two-hub pairings are illegal.
const times = [[8,14,null],[11,11,12],[11,15,10],[12,12,13]];
const valid=[], alternatives=[];
let tested=0;
for (const start of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
  for (const end of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
    const value="S"+start+end+"T";
    const verdict=check(value);
    const minutes=times["ABCD".indexOf(start)]?.["EFG".indexOf(end)];
    const feasible=Number.isInteger(minutes)&&minutes<=12;
    tested++;
    assert.equal(verdict.ok,feasible,value);
    assert.match(verdict.reason,/\d/);
    assert.deepEqual(verdict,check(value));
    if (Number.isInteger(minutes)) {
      assert.ok(verdict.reason.includes("= "+minutes+" min"),value);
      assert.equal(verdict.family,"via "+start);
      assert.equal(verdict.defaultUsed,start==="A");
    }
    if (!feasible) {
      assert.deepEqual(verdict.passes,[]);
      continue;
    }
    valid.push(value);
    if (!verdict.defaultUsed) alternatives.push(value);
    assert.deepEqual(verdict.passes,scenarios.filter(s=>s[0]!==start && s[0]!==end));
  }
}
assert.equal(tested,676);
assert.deepEqual(valid,["SAET","SBET","SBFT","SBGT","SCET","SCGT","SDET","SDFT"]);
assert.equal(alternatives.length,7);
assert.equal(new Set(alternatives.map(r=>check(r).family)).size,3);
const coverage=(...routes)=>new Set(routes.flatMap(r=>check(r).passes)).size;
assert.equal(coverage("SAET"),5);
assert.equal(coverage("SAET","SAET"),5);
assert.equal(coverage("SAET","SBET"),6);
assert.equal(coverage("SBET","SBFT"),6);
assert.equal(coverage("SBET","SCGT"),7);
assert.equal(coverage("SBET","SDGT"),5);
assert.match(check("SDGT").reason,/1 min over/);
assert.match(check("SAGT").reason,/Link 2/);
assert.match(check("SEBT").reason,/Link 1/);
assert.equal(check("SBGT").ok,true);
for (const value of [false,1,undefined,null,[],{},["SAET"],new String("SAET"),
    {toString(){throw Error("unsafe coercion");}},"","ST","saet","SaaT","S AET",
    " SAET","SAET\n","SAET\r","ＳＡＥＴ","SABT","SAAT","SSET","ESAT","SATX",
    "<script>","A".repeat(30000)]) {
  const outcome=check(value);
  assert.equal(outcome.ok,false);
  assert.deepEqual(outcome.passes,[]);
}
check("SAET").passes.pop();
assert.equal(check("SAET").passes.length,5);
console.log("Delivery trial passed. All 676 two-letter pairs, 1 control, 7 alternatives, 7 closures, duplicates and invalid inputs.");
