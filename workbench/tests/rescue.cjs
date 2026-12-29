"use strict";
const test=require("node:test"),a=require("node:assert/strict");
const engine=require("../event-rules.js"),{begin,settle}=require("../rescue-case.js");
const streams=require("../rescue_streams.cjs"),record=require("../rescue-extra.json");
const demo="00 0\n11 0\n0011 1\n0101 0";
test("exhaust all 2,043 other words and verify both meanings independently",()=>{
 const vote=require("../rescue-case.js").checkMinority();
 const run=begin("01",demo,"010101"),seen=new Set(run.data.map(x=>x[0]));
 const rows=Array.from({length:9},()=>({n:0,gaps:0,continuous:0}));
 for(let i=1;i<=2047;i++){
  const s=i.toString(2).slice(1);
  if(seen.has(s))continue;
  const row=rows[run.trials.slice(0,8).reduce((n,r)=>n+Number(engine.answer(r,s)),0)];
  row.n++;row.gaps+=streams.brackets(s);
  const stack=[];
  for(let k=0;k<s.length;k++){
    if(s[k]==="0")stack.push(k);
    else if(stack.length&&k-stack.pop()>1){row.continuous++;break}
  }
 }
 a.equal(vote.total,2043);
 a.deepEqual(rows,vote.rows);
 a.deepEqual(rows[1],{n:358,gaps:22,continuous:0})
});
test("full scoring before comparison and first rule can be wrong",()=>{
 const run=begin("01",demo,"010101");
 a.equal(run.trials.length,258);
 a.equal(new Set(run.trials.map(r=>r.signature)).size,258);
 for(const r of run.trials){
   const bits=run.data.map(([s])=>+engine.answer(r,s));
   a.equal(bits.join(""),r.vector);
   a.equal(bits.filter((y,i)=>y!==run.data[i][1]).length,r.wrong);
   a.equal(r.prediction,r.wrong?null:+engine.answer(r,"010101"))
 }
 a.deepEqual(settle(run,1),{observed:1,yes:1,no:7,right:1,firstCorrect:false});
 a.deepEqual(settle(run,0),{observed:0,yes:1,no:7,right:7,firstCorrect:true});
 a.equal(settle(run,null).right,null);
 a.throws(()=>settle(run,"yes"));
 a.throws(()=>run.trials.reverse())
});
test("unlabelled probe, names, preference and input order cannot change training",()=>{
 const x=begin("01",demo,""),y=begin("01",demo.split("\n").reverse().join("\n")+"\n00 0","001");
 a.equal(x.test,"001");
 a.deepEqual(x.trials,y.trials);
 const shuffled=x.data.map(([s,y])=>({s,y,owner:"user",reward:20,want:1-y}));
 a.deepEqual(engine.fit("01",shuffled),engine.fit("01",shuffled.map(({s,y})=>({s,y}))));
 a.throws(()=>begin("01",demo+"\nI prefer yes",""),/row/);
 a.throws(()=>begin("01",demo+"\n11 1",""),/Opposite/);
 a.throws(()=>begin("01",demo,"11"),/already/);
 a.throws(()=>begin("01",demo,"2"),/queries/);
 a.throws(()=>begin("01","1 0\n0 0",""),/yes/);
 a.throws(()=>begin("01",demo,"1".repeat(161)));
 a.throws(()=>begin("01",demo.repeat(60000),""));
 a.throws(()=>begin("0123",demo,""))
});
test("unknown, empty sequence, three symbols and no fitting model",()=>{
 const nofit=begin("01","0 0\n1 0\n00 0\n11 0\n01 1\n10 1\n101 0\n010 0","111");
 a.equal(nofit.survivors,0);a.equal(nofit.test,null);
 a.throws(()=>settle(nofit,0));
 a.equal(begin("01",demo,".").test,"");
 a.throws(()=>begin("01",". 0\n1 1","."),/already/);
 const run=begin("012","0 0\n1 0\n2 1\n12 1\n21 0\n22 1\n02 1","102");
 a.equal(run.trials.length,986);a.equal(run.survivors,1);a.equal(settle(run,1).right,1)
});
test("recompute full training and synthetic extrapolation across four tasks",()=>{
 for(const i of [109,118,132,134]){
  const s=streams.train(i)([]),t=record.streams[i];
  for(const k of ["n","distinct","longN","total","local","count"])a.deepEqual(s[k],t[k]);
  a.equal(s.fits.length,t.fits.length);
  for(const [j,row] of s.fits.entries()){
   a.equal(row.miss,0);a.equal(row.long,t.longN);
   for(const k of Object.keys(row))a.equal(row[k],t.fits[j][k])
  }
 }
});
test("actual answer extraction follows the learned rule and specified representation",()=>{
 a.deepEqual(streams.train(118)(["Map","baROb","toe","e","CMd"]).answers,[["a","O","","",""]]);
 a.deepEqual(streams.train(132)(["[][][]","[]","[[]]"]).answers,[[true,false,true]]);
 a.deepEqual(streams.train(134)(["z","zz","z "," $","ab C"]).answers,[[true,false,false,false,true]]);
 for(const v of streams.train(109)([[2,1,3],[2,3,1],[],[7]]).answers)a.deepEqual(v,[false,true,true,true])
});
test("all four polynomial discrepancies and the alternative certificates",()=>{
 const {inspect}=require("../root-exact.js");
 for(const t of record.polynomial.proofs){
   const z=inspect(t.coefficients.join(" "),String(t.x));
   a.equal(z.claim.pass,false);a.equal(z.solution.pass,true);
   a.equal(z.solution.fraction,t.fraction)
 }
});
