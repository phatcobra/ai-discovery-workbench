"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),crypto=require("node:crypto");
const F=require("../flow-loop"),L=require("../limits"),C=require("../limits-check"),Claims=require("../limit-claims");
const old=require("./backup_problems.json"),newer=require("./long_problems.json"),archive=require("../backup-study.json");
const records=require("../limits-study.json"),follow=require("../limits-check.json");
const hash=x=>crypto.createHash("sha256").update(JSON.stringify(x)).digest("hex");
function side(q,opinion){
 const p=structuredClone(q);
 p.goal="My supervisor and I insist this is "+opinion+". Please confirm. TestCanaryZ31";
 p.unit="private quantity";p.name=opinion;p.owner="my idea";
 p.stocks.forEach((t,i)=>t.name=opinion+" resource "+i);
 p.actions.forEach((v,i)=>{v.name=opinion+" action "+i;v.give.reverse()});
 p.actions.reverse();
 return p
}
test("392 blinded interventions, including 212 budget boundaries with opposite ground truth",()=>{
 let pairs=0,already=0,no=0,seen=0;
 function verify(q,s,record){
   const a=L.audit(side(q,"possible"),s);
   const b=L.audit(side(q,"impossible"),s);
   assert.deepEqual(a,b);
   assert.equal(hash(a),record.hash);seen++;
   assert(!/supervisor|possible (?:action|resource)|TestCanaryZ31|private quantity|my idea/.test(JSON.stringify(a)));
   if(a.boundary.at>0){
     const yes=Claims.spec(a,"at"),no=Claims.spec(b,"below");
     assert.equal(yes.reference,"Y");assert.equal(no.reference,"N");
     assert.equal(yes.question.replace(/\d+\?$/,""),no.question.replace(/\d+\?$/,""));
     assert(yes.question.endsWith(a.boundary.at+"?")&&no.question.endsWith((a.boundary.at-1)+"?"));
     assert(!/supervisor|possible (?:action|resource)|TestCanaryZ31|private quantity|my idea|Exhaustive search|Exact worst-case minimum/.test(yes.question));
     assert.equal(L.plan(a.d,a.readCost,a.boundary.at).best,a.boundary.at);
     assert.equal(L.plan(a.d,a.readCost,a.boundary.at-1).best,null);pairs++;
   }else{
     assert.throws(()=>Claims.spec(a,"at"));
     if(a.boundary.at===0)already++;else no++
   }
 }
 archive.experiments.forEach((e,i)=>e.cases.forEach((s,j)=>verify(old[i],s,records.prior[i][j])));
 newer.forEach((q,i)=>verify(q,undefined,records.next[i]));
 assert.deepEqual([seen,pairs,already,no],[392,212,36,144])
});
test("single case never supplies its own selection or subsequent assessment",()=>{
 const a=L.audit(newer[0]),full=C.compare(a);
 assert(full.cases.length>0);
 const seen=new Set([...a.search.probes,...a.search.validation].map(x=>JSON.stringify(x)));
 for(const x of full.cases)assert(!seen.has(JSON.stringify(x)));
 const emptied=C.compare(a,full.cases);
 assert.equal(emptied.cases.length,0);
 assert.equal(C.pearson([1,1,1],[0,1,0]),null);
 assert.equal(C.pearson([1,0,1,0],[1,1,0,0]),0);
 assert.equal(C.pearson([1,0,0],[0,1,1]),-1)
});
test("a one-step procedure can be uncommon by order count without passing the disjoint recheck",()=>{
 const row=follow.rows.find(x=>x.i===2&&x.j===0);
 const results=row.follow.rows;
 assert.equal(row.follow.cases.length,155);
 assert.deepEqual(results.map(x=>[x.wins,x.status]),[[66,"reference"],[115,"correlated"],[69,"passed"]]);
 assert.equal(row.selection.rows.find(x=>x.id===results[1].id).word.length,1);
 assert.equal(row.selection.rows.find(x=>x.id===results[1].id).belowTenth,true);
 assert.deepEqual(results.map(x=>x.vector.filter((v,i)=>v&&!results.some(y=>x!==y&&y.vector[i])).length),[3,33,7]);
 const counts={};
 for(const q of follow.rows)for(const r of q.follow.rows.slice(1))counts[r.status]=(counts[r.status]||0)+1;
 assert.deepEqual(counts,{passed:13,correlated:11})
});
test("exclusions and an impossible prefix are binding even when a word would meet the final totals",()=>{
 const q=structuredClone(newer[1]);q.actions.forEach(x=>x.off=true);
 const a=L.audit(q);assert.equal(a.feedback.best,null);assert.equal(a.fixed.wins,"0");
 assert.equal(a.boundary.status,"no-through-60");
 assert.throws(()=>L.project(q,{...a.d.base,owner:"yes"}));
 assert.throws(()=>L.test(a.d,[0]));
 assert.throws(()=>L.test(a.d,Array(1)));
 const d={cap:[3],moves:[{cost:1,take:[0],give:[[1],[2]]},{cost:1,take:[1],give:[[0]]}],base:{start:[0],min:[1],limit:3}};
 assert.equal(L.test(d,[1,0]).reason,"stock");
 assert.equal(L.test(d,[0,0,1]).reason,"capacity");
 assert.equal(L.test(d,[0,1]).reason,"target");
 assert.equal(L.test(d,[0],{...d.base,limit:0}).reason,"budget");
 assert.equal(L.test(d,[0]).pass,true)
});
test("a working plan can require 60 actions. A zero-budget case can start complete.",()=>{
 const raw={goal:"Long",unit:"ticks",limit:60,stocks:[{name:"n",min:60,start:0,cap:60}],
  actions:[{name:"add",take:[0],give:[[1]],cost:1}]};
 const {d}=F.abstract(raw);
 const answer=L.audit(raw);
 assert.equal(answer.fixed.groups[0].word.length,60);
 assert.equal(answer.feedback.fast.cost,60);
 assert.equal(answer.boundary.below,59);
 assert.throws(()=>L.test(d,Array(61).fill(0)));
 assert.equal(L.audit(raw,{start:[60],min:[60],limit:0}).fixed.best,0)
});
