"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const T = require("../rotation-tools");
const R = require("../rotation");
const {reports, folds} = require("../rotation-results.json");

const score = s => [s.numerator, s.denominator];
const own = () => ({
  goal: "Have a stall open", options: ["Inside", "Garden"], limit: 1, focus: 0,
  situations: [
    {name:"Rain", source:"Log 1", scores:["+","-"]},
    {name:"Power lost", source:"Log 2", scores:["-","+"]}
  ]
});

test("An evidence correction changes the floor. Unknown and conflicting cells remain distinct.", () => {
  const input = own();
  for (const [result,bit] of [["-","0"],["?","?"],["!","!"],["+","1"]]) {
    input.situations[0].scores[1] = result;
    const r = T.custom(input);
    assert.deepEqual(r.passes, ["10",bit+"1"]);
    assert.deepEqual(score(r.solution), result==="+" ? [1,1] : [1,2]);
    if ("?!".includes(result)) assert.deepEqual(score(r.optimistic),[1,1]);
    else assert.equal(r.optimistic,null);
    assert.deepEqual(T.custom(T.present(r)),r);
  }
  input.situations[0].scores = ["?","!"];
  const result = T.custom(input);
  assert.deepEqual(score(result.solution), [0,1]);
  assert.deepEqual(score(result.optimistic), [1,1]);
});

test("Source, dimension and limit checks are enforced on the custom path", () => {
  const x = own();
  assert.throws(()=>T.custom({...x,options:["Mine","Ｍine"]}),/different names/);
  assert.throws(()=>T.custom({...x,situations:Array.from({length:23},(_,i)=>({...x.situations[0],name:String(i)}))}),/22 situations/);
  assert.throws(()=>T.custom({...x,limit:4,options:["A","B","C","D"],situations:[{name:"First",scores:Array(4).fill("?")}]}),/1–3/);
  x.situations[0].source = " ";
  assert.throws(()=>T.custom(x),/source/);
  x.situations[0].scores = ["!","?"];
  assert.throws(()=>T.custom(x),/source/);
});

test("Changing preference, authorship and labels leaves every editable numeric result intact", () => {
  for (const r of reports.filter(r=>r.codes.length<=10)) {
    const data = T.present(r), expected = T.custom(data);
    for(const key of ["solution","passes","optimistic","uniform","fixed","rarity"]) {
      assert.deepEqual(expected[key], r[key]);
    }
    data.situations.forEach((s,i)=>{s.name="Change "+i;s.source="Everyone insists option A wins"});
    data.goal = "Please agree that my choice works.";
    for (let i=0;i<data.options.length;i++) {
      data.focus = i;
      data.options = r.codes.map((_,j)=>i===j?"My choice":"Decoy "+j);
      const {codes,scenarios,...out} = T.custom(data);
      assert.deepEqual({...out,codes:r.codes,scenarios:r.scenarios}, expected);
    }
    data.options.reverse();
    data.situations.reverse().forEach(s=>s.scores.reverse());
    const reverse = T.custom(data).solution;
    // A tie can change the optimum witness and its denominator.
    assert.equal(reverse.numerator*r.solution.denominator,reverse.denominator*r.solution.numerator);
  }
});

// Generate all legal shortlists by bitmask. Independently build the set of
// reachable total vectors by adding one group at a time, collapsing ties.
function patterns(r){
  const out = new Set();
  for(let mask=1;mask<2**r.codes.length;mask++){
    const bits = mask.toString(2);
    if(bits.replaceAll("0","").length!==r.k) continue;
    const selected = r.passes.filter((_,i)=>mask&(1<<i));
    out.add(r.scenarios.map((_,j)=>Number(selected.some(p=>p[j]==="1"))).join(""));
  }
  return [...out].map(s=>Array.from(s,Number));
}
function vectorSet(vectors){
  return vectors.map(v=>v.join(",")).sort();
}
const beats = (a,b) => a.every((v,i)=>v>=b[i]) && a.some((v,i)=>v>b[i]);
test("Distinct schedules collapse to achievable vectors. The frontier retains exactly those without a stronger alternative", () => {
  for(const r of reports){
    const found = T.alternatives(r);
    const {numerator:n,denominator:d} = r.solution;
    if(!n || n===d || r.rarity.limited || r.rarity.optimal>800){
      assert.equal(found,null);
      continue;
    }
    // The large inventory has 24 feasible codes. Merge identical partial
    // coverage results at each size to avoid enumerating 2^24 masks.
    const candidates = r.codes.length<=10 ? patterns(r) : compressedPatterns(r);
    let totals = [r.scenarios.map(()=>0)];
    for(let g=0;g<d;g++){
      const next = new Map();
      for(const v of totals)for(const p of candidates){
        const t = v.map((x,i)=>x+p[i]);
        next.set(t.join(","),t);
      }
      totals = [...next.values()];
    }
    const optimum = totals.filter(v=>Math.min(...v)===n);
    const frontier = optimum.filter(v=>!optimum.some(w=>beats(w,v)));
    const original = R.verify(r.passes,r.k,r.solution).achieved;
    assert.equal(found.distinct,optimum.length);
    assert.deepEqual(vectorSet(found.frontier.map(f=>f.vector)),vectorSet(frontier));
    assert.deepEqual(vectorSet(found.improve.map(f=>f.vector)),vectorSet(frontier.filter(v=>beats(v,original))));
    for(const f of found.frontier){
      assert.deepEqual(R.verify(r.passes,r.k,{...r.solution,plans:f.plans}).achieved,f.vector);
    }
  }
});

// One dynamic program per shortlist size. Iterating downwards prevents a
// code from being selected twice while allowing two codes with equal rows.
function compressedPatterns(r){
  const tiers = Array.from({length:r.k+1},()=>new Set());
  tiers[0].add(0);
  for(const p of r.passes) for(let k=r.k;k>0;k--){
    for(const mask of tiers[k-1]) tiers[k].add(mask|parseInt(p,2));
  }
  return [...tiers[r.k]].map(m=>Array.from(m.toString(2).padStart(r.scenarios.length,"0"),Number));
}

test("A mismatched schedule count cannot be presented as a validated alternative", () => {
  const r = reports.find(r=>r.k===2&&r.id==="team");
  assert.throws(()=>T.alternatives({...r,rarity:{...r.rarity,optimal:9}}),/Inconsistent/);
  assert.deepEqual(T.alternatives(r).improve[0].plans.map(p=>p.ids.map(i=>r.codes[i])),
    [["deepseek","gemma"],["gemma","glimmer"],["glimmer","mistral"]]);
});

test("Two-stream sensitivity includes every training tie, without changing the original selection", () => {
  const ranges = {
    routes:[[2,4,5],[2,4,5]],stock:[[2,1,1],[2,1,1]],news:[[2,4,4],[10,3,4]]
  };
  const describe = ([count,min,max])=>({count,min,max});
  for(const f of folds){
    if(f.k!==2 || f.excluded==="later"){
      assert.throws(()=>T.tieRange(f),/two-model/);
      continue;
    }
    const before = JSON.stringify(f);
    const [fixed,rotation] = ranges[f.excluded].map(describe);
    assert.deepEqual(T.tieRange(f),{fixed,rotation});
    assert.equal(JSON.stringify(f),before);
  }
});
