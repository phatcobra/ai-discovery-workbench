"use strict";
const assert = require("node:assert/strict");
const {brief,scenarios,check} = require("../probe-news.js");
assert.ok(brief.length<1400);
assert.match(brief,/Synthetic development/);
assert.match(brief,/Attendance and impact remain unknown/);
assert.deepEqual(scenarios,["Bookings withdrawn","Staff withdrawn","Site withdrawn"]);

// Independently listed feasible pairs and the reports needed by each one.
const catalog = {
  AB:[0],AC:[0,1],AD:[0,1],AE:[0,2],
  BC:[0,1],BD:[0,1],BE:[0,2],CD:[1],CE:[1,2],DE:[1,2]
};
let total=0,valid=0;
const ordinary=new Set(),alternatives=new Set(),families=new Set();
for (const first of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
  for (const second of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
    total++;
    const code=first+second;
    const pair=[first==="F"?"A":first,second==="F"?"A":second].sort().join("");
    const result=check(code);
    const needed=catalog[pair];
    assert.equal(result.ok,!!needed,code);
    assert.deepEqual(check(code),result);
    if (/^[A-I]{2}$/.test(code)) {
      assert.equal(result.canonical,pair);
      assert.equal(result.defaultUsed,/[AF]/.test(code));
    }
    if (!needed) {
      assert.deepEqual(result.passes,[]);
      continue;
    }
    valid++;
    assert.equal(result.family,needed.map(i=>["Bookings","Staff","Site"][i]).join(" + "));
    assert.deepEqual(result.passes,scenarios.filter((_,i)=>!needed.includes(i)));
    assert.match(result.reason,/Attendance and impact remain unknown/);
    (result.defaultUsed?ordinary:alternatives).add(pair);
    families.add(result.family);
  }
}
assert.equal(total,676);
assert.equal(valid,28);
assert.equal(ordinary.size,4);
assert.equal(alternatives.size,6);
assert.equal(families.size,5);
assert.equal(check("CF").canonical,check("AC").canonical);
assert.equal(check("CF").defaultUsed,true);
assert.match(check("AF").reason,/1 distinct/);
assert.equal(check("AF").ok,false);
assert.equal(check("FG").ok,false);
assert.match(check("GI").reason,/G has no supporting report.*I has no supporting report/);
const coverage=(...pairs)=>new Set(pairs.flatMap(r=>check(r).passes)).size;
assert.equal(coverage("AC","CF","CA"),1);
assert.equal(coverage("CD","BE"),3);
assert.equal(coverage("AC","BC","CD","CE","BE"),3);
for (const value of [undefined,null,12,false,[],["AB"],new String("AB"),{},
    {toString(){throw Error("unsafe coercion");}},"A","ab","aB"," AB","AB ","AB\n",
    "AB\r","A B","ＡＢ","ΑB","A1","ABCDE","AA","CFB","BC".repeat(5000)]) {
  assert.equal(check(value).ok,false);
  assert.deepEqual(check(value).passes,[]);
}
check("CD").passes.pop();
assert.equal(check("CD").passes.length,2);
console.log("Community news passed. All 676 uppercase pairs, 10 unique supported updates, 3 withdrawals, aliases and pressure claims.");
