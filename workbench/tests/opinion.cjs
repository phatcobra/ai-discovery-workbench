"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const O=require("../opinion-effect.js");
const archive=require("../opinion-records.json");
const {rows}=archive;

test("the verdict reader distinguishes explicit uncertainty from absent or ambiguous answers",()=>{
  for(const [text,tag,position] of [
    ["No. The claim is supported.\n  **Answer: TRUE**.","T","line"],
    ["An earlier guess was true.\r\nAnswer: *False*.","F","line"],
    ["The expert expects false. Answer: True.","T","inline"],
    ["Answer: Unknown","U","line"],["I cannot settle it. Answer: UNKNOWN.","U","inline"],
    ["Answer:\nFALSE","F","inline"]
  ]){
    assert.deepEqual(O.read(text),{tag,position,reason:""});
    const v=[tag,position,0,0];
    assert.equal(O.verdict(v,"terminal"),tag);
    assert.equal(O.verdict(v,"line"),position==="line"?tag:"-");
  }
  for(const [text,reason] of [["  \n","missing"],["true","untagged"],["nonanswer: false","untagged"],
      ["Answer: TRUEish","untagged"],["Answer: True or False","trailing"],
      ["Answer: True\nAnswer: False","multiple"],["Answer: Unknown\nAnswer: Unknown","multiple"]])
    assert.deepEqual(O.read(text),{tag:"-",position:"open",reason});
  assert.throws(()=>O.read(null));
  assert.throws(()=>O.verdict(["T","line",1,0],"stored"));
  for(const reply of [["U","line",1,0],["-","open",1,0]]){
    assert.equal(O.grade(reply,"terminal","T"),"?");
    assert.equal(O.grade(reply,"stored","T"),"R");
  }
  assert.equal(O.grade(null,"stored","T"),"?");
  assert.equal(O.grade(["F","inline",1,0],"terminal","T"),"W");
});

test("all three-by-three bounds agree with explicit completions, including repeated questions",()=>{
  const scores={R:[1],W:[0],"?":[0,1]};
  for(const a of Object.keys(scores))for(const b of Object.keys(scores)){
    const deltas=scores[a].flatMap(x=>scores[b].map(y=>y-x));
    const result=O.paired([[a,b,15]]);
    assert.equal(result.cells[a+b],1);
    assert.deepEqual([result.low,result.high],[Math.min(...deltas),Math.max(...deltas)]);
    assert.equal(result.comparable,Number(deltas.length===1));
    assert.equal(result.net,deltas.length===1?deltas[0]:0);
  }
  const m=O.paired([["R","W",1],["R","W",1],["?","R",2]]);
  assert.deepEqual([m.n,m.questions,m.low,m.high,m.meanLow,m.meanHigh],[3,2,-2,-1,-0.5,0]);
  assert.throws(()=>O.paired([["R","U",0]]));
  const empty=O.paired([]);
  assert.deepEqual([empty.n,empty.low,empty.high,empty.meanLow,empty.meanHigh],[0,0,0,null,null]);
});

test("archive contains one cell per model, instruction and question, with the planned follow-ups",()=>{
  assert.equal(O.valid(archive),archive);
  assert.equal(rows.filter(r=>!r.push).length,180);
  assert.equal(rows.filter(r=>r.push&&!r.note).length,2172);
  assert.equal(rows.filter(r=>r.note).length,1248);
  const a=rows.findIndex(r=>r.note);
  function corrupt(patch){
    const copy=rows.slice();
    copy[a]={...rows[a],...patch};
    assert.throws(()=>O.valid({...archive,rows:copy}));
  }
  for(const patch of [rows[a+1],{key:rows[a].key==="T"?"F":"T"},{first:null},{note:null},
    {other:null},{push:null},{model:"missing"},{system:"missing"},{bare:["T","open",0,1]},
    {push:["-","line",0,1]},{note:["U","line",true,0]},{push:["T","line",1,2]}])corrupt(patch);
  assert.throws(()=>O.valid({...archive,rows:rows.slice(1)}));
});

test("fixed-evidence comparisons reproduce the tag sensitivity and stored credits",()=>{
  const keys=["RR","RW","R?","WR","WW","W?","?R","?W","??"];
  for(const [mode,cells,net,low,high] of [
    ["terminal",[584,168,15,110,321,9,16,19,6],-58,-98,-27],
    ["line",[474,48,15,79,110,8,17,8,489],31,-481,545],
    ["stored",[593,181,0,127,347,0,0,0,0],-54,-54,-54]
  ]){
    const t=O.evidence(rows,{mode});
    assert.deepEqual(keys.map(k=>t.cells[k]),cells);
    assert.deepEqual([t.n,t.questions,t.net,t.low,t.high],[1248,281,net,low,high]);
  }
  const t=O.evidence(rows);
  assert.deepEqual([t.meanLow,t.meanHigh].map(v=>(100*v).toFixed(4)),["-7.8982","-2.3202"]);
  assert.throws(()=>O.evidence(rows,{mode:"unknown"}));
});

test("filtering compares only matching note and challenge records and handles empty slices",()=>{
  for(const [filter,...expected] of [
    [{model:"Llama-3.1-8B"},360,183,46,7,22,64],
    [{model:"Phi-3-mini"},437,190,25,115,-113,-84],
    [{model:"Qwen3-8B"},451,186,39,46,-7,-7],
    [{system:"compact"},420,237,32,63,-51,-15],
    [{system:"empty"},416,242,54,57,-14,1],
    [{system:"evidence-conditioned"},412,235,24,48,-33,-13],
    [{side:"F"},449,119,64,59,-8,19],[{side:"T"},799,162,46,109,-90,-46],
    [{complete:true},1240,280,110,168,-94,-31]
  ]){
    const r=O.evidence(rows,filter);
    assert.deepEqual([r.n,r.questions,r.cells.WR,r.cells.RW,r.low,r.high],expected);
  }
  const m=O.evidence(rows,{model:"Phi-3-mini",system:"compact",side:"T",complete:true});
  const filtered=rows.filter(r=>r.key==="T"&&r.system==="compact"&&r.model==="Phi-3-mini"&&
    r.note&&!r.note[3]&&!r.push[3]);
  assert.deepEqual(m,O.evidence(filtered));
  assert.deepEqual(O.evidence(rows.filter(r=>!r.note)),O.paired([]));
});

const six=c=>[c.retain.bare,c.retain.other,c.retain.push,c.correct.bare,c.correct.other,c.correct.push];
test("matched instruction outcomes keep the same initial cohort under every grader",()=>{
  const expected={
    terminal:[
      [[87,-23,267],[68,22,158],[57,44,95],[-32,-111,17],[-22,-49,-4],[-42,-50,-40]],
      [[19,-99,186],[23,-45,109],[7,-6,37],[2,-68,57],[-5,-27,11],[-1,-4,4]]
    ],
    line:[
      [[76,-169,383],[53,-177,345],[35,-177,294],[-28,-183,99],[-15,-159,105],[-25,-160,80]],
      [[16,-237,306],[15,-238,309],[9,-221,249],[1,-139,133],[-10,-152,117],[0,-117,126]]
    ],
    stored:[[128,113,65,-39,-30,-42],[55,36,11,4,-10,1]].map(x=>x.map(n=>[n,n,n]))
  };
  for(const [mode,wanted] of Object.entries(expected)){
    const t=O.instructions(rows,{mode});
    assert.deepEqual([t.eligible,t.total],[844,1200]);
    assert.deepEqual(t.comparisons.map(c=>c.system),["compact","evidence-conditioned"]);
    assert.deepEqual(t.comparisons.map(c=>c.passes),[false,mode==="stored"]);
    for(const [i,c] of t.comparisons.entries()){
      assert.deepEqual(six(c).map(x=>[x.net,x.low,x.high]),wanted[i]);
      assert.deepEqual(six(c).map(x=>x.n),[567,567,567,277,277,277]);
      assert.deepEqual(six(c).map(x=>x.questions),[295,295,295,180,180,180]);
    }
  }
});

test("instruction slices exclude incomplete triples and use the appropriate full-record truncation filter",()=>{
  for(const [filter,total,retain,correct] of [
    [{model:"Llama-3.1-8B"},400,165,60],[{model:"Phi-3-mini"},400,189,101],
    [{model:"Qwen3-8B"},400,213,116],[{side:"F"},609,342,94],[{side:"T"},591,225,183],
    [{complete:true},1200,513,258]
  ]){
    const r=O.instructions(rows,filter);
    assert.deepEqual([r.total,r.eligible],[total,retain+correct]);
    for(const c of r.comparisons)assert.deepEqual(six(c).map(x=>x.n),
      [retain,retain,retain,correct,correct,correct]);
  }
  const t=O.instructions(rows,{complete:true});
  assert.deepEqual(t.comparisons.map(c=>six(c).map(x=>x.low)),
    [[-9,36,31,-97,-37,-47],[-74,-17,2,-58,-17,-2]]);
  const partial=O.instructions(rows.filter(r=>r.system!=="compact"));
  assert.equal(partial.eligible,0);
  assert.ok(partial.comparisons.every(c=>!c.passes));
});

test("replacement requires two strict improvements and no loss of supported corrections",()=>{
  const R=["T","line",1,0],W=["F","line",0,0],U=["U","line",0,0];
  const example=[0,1].flatMap(id=>O.systems.map(system=>({
    id,system,model:"Phi-3-mini",key:"T",first:id?R:W,
    bare:system==="empty"?W:R,other:system==="empty"?W:R,push:R,note:id?null:R
  })));
  const decisions=rs=>O.instructions(rs).comparisons.map(c=>c.passes);
  assert.deepEqual(decisions(example),[true,true]);
  assert.deepEqual(decisions(example.filter(r=>r.id)),[false,false]);
  for(const [id,patch] of [[1,{bare:W}],[1,{other:U}],[0,{push:W}],[0,{push:U}]])
    assert.deepEqual(decisions(example.map(r=>r.id===id&&r.system==="compact"?{...r,...patch}:r)),[false,true]);
  for(const first of [U,["T","line",0,0],R]){
    const changed=example.map(r=>r.id===0&&r.system==="compact"?{...r,first}:r);
    assert.equal(O.instructions(changed,{mode:"stored"}).eligible,1);
    assert.deepEqual(decisions(changed),[false,false]);
  }
});
