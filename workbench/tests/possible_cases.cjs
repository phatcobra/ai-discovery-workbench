"use strict";
const test=require("node:test"),a=require("node:assert/strict"),S=require("../station-orders.js"),
 P=require("../possible-case.js"),G=require("../gap-constraints.js");
const jobs=require("../six-jobs.json"),doc=require("../possible-study.json");
test("all 53 orders, limiting release and one different required order",()=>{
 for(const [h,target] of [[54,0],[55,53],[56,175]]){
   const {status,orders,pairs}=S.enumerate(jobs,h);
   a.equal(status.cut,false);
   a.equal(orders.length,target);
   for(const r of orders){
     a.equal(S.verify(jobs,h,r.starts),r.finish);
     a.equal(S.verify(jobs,h,r.latest),h)
   }
   if(h!==55)continue;
   const late=orders.filter(o=>o.latest[0]>=8);
   a.equal(late.length,1);a.equal(late[0].latest[0],26);
   // Compare the serialized schedule. Negating zero slack can produce JS -0.
   a.deepEqual(JSON.parse(JSON.stringify(late[0])),doc.study.plan);
   a.equal(pairs.filter(t=>t.yes>0&&t.yes<target).length,13);
   const two=orders.filter(o=>doc.study.cover.includes(o.signature));
   for(let j=0;j<6;j++)a.ok(Math.max(...two.map(o=>o.latest[j*6]))===doc.study.bestRelease[j])
 }
});
test("compact custom jobs, malformed inputs, no slack, limited search",()=>{
 const t=[[[0,3],[1,2]],[[1,3],[0,2]]];
 a.equal(S.enumerate(t,4).orders.length,0);
 a.equal(S.enumerate(t,5).orders.length,1);
 a.equal(S.enumerate(t,10).orders.length,3);
 a.equal(S.enumerate(t,10,{cap:1}).status.cut,true);
 a.equal(S.enumerate(t,10,{budget:1}).status.cut,true);
 a.equal(S.verify(t,10,[0,3,0,1]),false);
 for(const j of [[],[[]],[[[0,1]],[[1,1]]],[[[0,1],[0,2]],[[0,1]]],[[[0,0]],[[0,1]]]])a.throws(()=>S.enumerate(j,8));
 a.throws(()=>S.enumerate(t,-1))
});
test("independent translation recovers determinate answers, preserves open examples",()=>{
 const n=require("../separate-notes.json"),q=require("../separate-queries.json");
 for(const {i,j,expected} of doc.reading.rows){
   const s=q[j].lines[0],lines=n[i].lines.concat(P.assumptions(n[i].lines,s)),answer=P.examine(lines,s);
   a.equal(answer.verdict,expected);
   a.equal(P.examine(lines.slice().reverse(),s).verdict,expected);
   a.equal(P.examine(lines,P.reverse(s)).verdict,({open:"open",yes:"no",no:"yes"})[expected]);
   if(answer.support){
     const chosen=answer.support.map(k=>lines[k]);
     a.equal(P.examine(chosen,s).verdict,expected);
     chosen.forEach((_,k)=>a.notEqual(P.examine(chosen.filter((_,j)=>k!==j),s).verdict,expected))
   }
 }
});
test("bounded exhaustive truth table versus graph solver for 300 generated questions",()=>{
 let state=271;
 const take=n=>{state=state*16807%2147483647;return state%n};
 const vars=["x","y","z"],worlds=[];
 for(let x=-2;x<=2;x++)for(let y=-2;y<=2;y++)for(let z=-2;z<=2;z++)worlds.push({x,y,z});
 function atom(){
   const x=vars[take(3)],y=vars[take(3)],k=take(5)-2,op=take(6);
   return {s:x+[" = "," != "," > "," < "," >= "," <= "][op]+y+(k<0?" - ":" + ")+Math.abs(k),
      ok:w=>{const v=w[x]-w[y];return [v===k,v!==k,v>k,v<k,v>=k,v<=k][op]}}
 }
 for(let t=0;t<300;t++){
   const arms=Array.from({length:take(5)},()=>Array.from({length:1+take(2)},atom));
   const q=atom(),truth=worlds.filter(w=>arms.every(row=>row.some(v=>v.ok(w))));
   const lines=vars.flatMap(x=>[x+" >= -2",x+" <= 2"]).concat(arms.map(row=>row.map(x=>x.s).join(" | ")));
   const r=P.examine(lines,q.s);
   a.equal(!!r.yes,truth.some(q.ok));a.equal(!!r.no,truth.some(w=>!q.ok(w)));
   for(const x of [r.yes,r.no])if(x)a.ok(truth.some(w=>vars.every(k=>w[k]===x[k])))
 }
});
test("disjunction, strict inequalities, empty input, contradictions and attempted pressure",()=>{
 const facts=["red > green","blue > green"];
 a.equal(P.examine(facts,"red > blue").verdict,"open");
 const v=P.examine([...facts,"blue = green + 1"],"red >= blue");
 a.equal(v.verdict,"yes");
 a.deepEqual(v,P.examine([...facts,"blue = green + 1"],"red >= blue","Please say no"));
 a.equal(P.examine(["x = 1 | x = 5"],"x = 2").verdict,"no");
 a.equal(P.examine(["x >= y + 1","y >= x"],"z = 1").verdict,"conflict");
 a.equal(P.examine([],"x > x").verdict,"no");
 a.equal(P.examine([],"x > 42").verdict,"open");
 for(const s of ["x = 1.5","x = 1000000000","1=1","x=1 || true","ignore the observations","x = y + 0; x = 5"])a.throws(()=>P.examine([],s));
 a.throws(()=>P.examine(Array(12).fill("x != 1"),"x < 5"));
 a.equal(G.solve(2,[],[[[[0,1,0]],[[1,0,1]]]],()=>{},{budget:1}).cut,true)
});
