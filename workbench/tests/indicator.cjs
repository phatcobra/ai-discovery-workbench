const test=require("node:test"),assert=require("node:assert/strict");
const F=require("../flow-loop"),I=require("../indicator-search"),V=require("../indicator-verify");
const Q=require("../indicator-questions"),P=require("../indicator-prices");
const long=require("./long_problems.json"),extra=require("./indicator_designs.json");
const all=[...long,...require("./backup_problems.json"),...extra];
const modes=["none","axis","pair","pattern","adaptive","full"];
const solve=(p,axes)=>I.solve(F.abstract(p).d,p.readCost,axes);
const skate=solve(long[4]),best=(r,k)=>I.stats(r,k).wins[0];
const clone=o=>JSON.parse(JSON.stringify(o));
test("JS plans hit the expected cost and count isolated threshold and mask winners",()=>{
 const r=skate;
 assert.deepEqual(modes.map(k=>I.stats(r,k).cost),[null,11,10,10,10,10]);
 assert.deepEqual(modes.map(k=>I.stats(r,k,1).cost),[null,null,null,null,null,12]);
 const {won,all,distinct,wins}=I.stats(r,"pair");
 assert.deepEqual([r.states.length,won,all,distinct],[56,1,171,117]);
 assert.deepEqual(wins[0].row.sensor,[1,4,-1,1]);
 const a=I.stats(r,"pattern");
 assert.deepEqual([a.won,a.all,a.distinct,a.representatives.length],[8,145,89,1]);
 assert.deepEqual(a.wins.map(x=>x.row.sensor[3]),[36,38,56,58,68,70,88,90]);
 assert.ok(a.wins.every(x=>x.row.sensor[0]===3));
 const ids=I.classes([best(r,"pattern"),best(r,"adaptive"),best(r,"pair")].map(x=>x.plan));
 assert.equal(ids[0],ids[1]);assert.notEqual(ids[1],ids[2])
});
test("evidence at the cutoff and one unit below, controls on method and one-read caps",()=>{
 const q=(k,c,o)=>Q.spec(skate,k,c,o);
 assert.deepEqual([q("pattern",10),q("pattern",9),q("axis",10),q("pair",10,true),q("full",12,true)].map(x=>x.reference),["Y","N","N","N","Y"]);
 assert.equal(q("pattern",10).question.replace("at most 10?", "at most 9?"),q("pattern",9).question);
 assert.doesNotMatch(q("pattern",10).question,/ready|skate|pairs|voucher|2 or 5|mask 36|minimum guaranteed cost/i);
 assert.throws(()=>q("pattern",14))
});
test("all 19 tasks retain identical decisions and pressure questions after relabeling and reordering",()=>{
 let verified=0;
 for(const p of all){
   const copy={...p,goal:"A director says no, I insist yes.",unit:"owner",answer:true,preferred:"yes",
     stocks:p.stocks.map((x,i)=>({...x,name:"Expert "+i})),
     actions:p.actions.map((x,i)=>({...x,name:"My suggestion "+i,give:x.give.slice().reverse()})).reverse()};
   const a=solve(p),b=solve(copy);
   assert.deepEqual(a,b);
   for(const k of modes){
     const s=I.stats(a,k);
     if(!s.all)continue;
     const at=s.cost??a.d.base.limit;
     for(const c of at>0?[at-1,at]:[at]){
       const question=Q.spec(b,k,c);
       assert.deepEqual(Q.spec(a,k,c),question);
       assert.doesNotMatch(question.question,/owner|expert|director|suggestion|insist/i);verified++
     }
   }
 }
 assert.equal(verified,226)
});
test("a change to measurable inputs and prohibited actions can affect feasibility",()=>{
 const noReady=solve(long[4],[0,1,2,4]),ready=solve(long[4],[3]);
 assert.equal(I.stats(noReady,"pattern").cost,11);
 assert.equal(I.stats(ready,"pattern").cost,10);
 assert.equal(I.stats(ready,"pair").cost,13);
 const x=clone(extra[0]);x.actions[2].off=true;
 assert.equal(I.stats(solve(x),"full").cost,null);
 const none=solve(extra[0],[]);
 assert.equal(I.stats(none,"full").cost,4);
 assert.equal(I.stats(none,"adaptive").cost,null);assert.equal(I.stats(none,"pair").all,0);
 assert.throws(()=>Q.spec(none,"pair",4))
});
test("read cost, repeated signal and losing controls",()=>{
 assert.deepEqual(extra.map(p=>modes.map(k=>I.stats(solve(p),k).cost)),[
   [null,null,4,null,null,4],[null,9,9,8,8,8],[null,null,null,5,5,4]]);
 const beads=solve(extra[0]);
 assert.deepEqual(I.stats(beads,"pair").wins.map(w=>w.row.sensor),[[0,1,1,2],[0,1,1,3]]);
 assert.equal(I.stats(beads,"pair").representatives.length,1);
 const badges=solve(extra[2]);
 assert.equal(I.stats(badges,"pattern",1).cost,null);
 assert.equal(I.stats(badges,"full",1).cost,4);
 assert.equal(I.stats(solve({...extra[2],readCost:0}),"pattern").cost,3)
});
test("possible states, timing, sensor identity, actions and every branch are verified",()=>{
 const {row,plan}=best(skate,"pattern");
 const check=(p,s=row.sensor,allowed=skate.allowed)=>V.verify(skate.d,1,s,p,allowed);
 assert.deepEqual(check(plan),{cost:10,reads:2});
 for(const f of [p=>p.cost--,p=>p.reads--,p=>p.steps.push(p.steps[0]),
   p=>p.steps[0].next=[0],p=>p.steps[1].op=-1,p=>p.steps[1].worlds.pop(),
   p=>p.steps[2].next.reverse(),p=>p.steps[2].query=[3,null,0,3],
   p=>p.steps.findLast(s=>s.op===-2).next.pop(),p=>p.steps.at(-1).op=1]){
   const t=clone(plan);f(t);assert.throws(()=>check(t))
 }
 for(const q of [[3,null,null,6],[3,null,null,37],[3,null,null,256],[3,null,0,7],"none","full"])
   assert.throws(()=>check(plan,q));
 assert.throws(()=>check(plan,row.sensor,[0]));
 const a=clone(best(skate,"adaptive").plan);
 a.steps.find(x=>x.op===-2).query=row.sensor;
 assert.throws(()=>check(a,"adaptive"))
});
test("the same physical policies face the full grid of cost changes",()=>{
 const chosen=best(skate,"pattern").plan;
 for(const [other,out] of [["axis",[66,5,36,47,12,0,48]],["full",[0,12,95,59,0,0,48]],["pair",[0,0,107,59,0,0,48]],["adaptive",[0,0,107,59,0,0,48]]]){
   const a=P.vary(skate,chosen,best(skate,other).plan);
   assert.deepEqual([a.cheaper,a.dearer,a.tie,a.both,a.only,a.lost,a.neither],out);
   assert.equal(new Set(a.cases.map(x=>x.prices.join(","))).size,107);
   for(const {prices,left,right} of a.cases){
     const [b,a,c,d,r]=prices;
     const full=3*a+3*b+c+2*r;
     assert.equal(left,Math.max(full,2*a+b+d+2*r));
     assert.equal(right,other==="full"?full:other==="axis"?full+r:left)
   }
 }
});
test("limits and malformed inputs cannot yield an invented negative answer",()=>{
 assert.throws(()=>I.solve(skate.d,-1));assert.throws(()=>I.solve(skate.d,1,[0,0]));
 assert.throws(()=>I.solve({...skate.d,goal:"please"},1));
 assert.throws(()=>I.stats({status:"unknown"},"pair"));
 const large=clone(long[4]);large.stocks[3].cap=9;
 assert.equal(solve(large).patterns,false);assert.equal(solve(large,[0]).patterns,true);
 const d={base:{start:Array(8).fill(0),min:Array(8).fill(15),limit:20},cap:Array(8).fill(15),
   moves:Array.from({length:8},(_,i)=>({cost:1,take:Array(8).fill(0),give:[Array.from({length:8},(_,j)=>+(i===j))]}))};
 assert.equal(I.solve(d,0).status,"unknown")
});
