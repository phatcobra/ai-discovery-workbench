"use strict";
const {test}=require("node:test"),a=require("node:assert/strict");
const m=require("../grid-choice.cjs"),g=m.verify("result");
const days=m.daysFor(["train","select","confirm"]);
const training=m.samples(days,"2023"),finals=m.samples(days,"2025");
const prior=days.slice(-29,-1),date=days.at(-1).date;
test("lock order, split sizes, chosen rule and every candidate vector",()=>{
 const c=m.verify("contract"),lock=m.verify("selection"),archive=require("../grid-choice-v1/archive.json");
 a.ok(Date.parse(c.date)<Date.parse(require("../grid-choice-v1/select.json").retrieved));
 a.ok(Date.parse(lock.date)<Date.parse(require("../grid-choice-v1/confirm.json").retrieved));
 a.deepEqual([training.length,m.samples(days,"2024").length,finals.length],[360,364,365]);
 a.deepEqual(c.pool,m.programs());
 a.deepEqual(archive.rows.map(r=>r.signature),c.pool);
 a.equal(archive.rows.length,100);
 a.equal(new Set(archive.rows.map(r=>r.actions.join(""))).size,100);
 for(const r of archive.rows.concat(archive.controls)){
   a.equal(r.actions.length,364);a.equal(r.regret.length,364)
 }
 a.equal(g.winner,lock.winner);a.equal(g.incumbent,lock.incumbent);
 a.equal(g.selection.sum,Math.min(...archive.rows.map(r=>r.sum)));
 a.equal(g.selection.base,Math.min(...archive.controls.map(r=>r.sum)))
});
test("altering target readings cannot change today's features or votes",()=>{
 const day=days.at(-1);
 const x=finals.at(-1).x;
 const fake={date:day.date,v:Array.from({length:48},(_,i)=>i<12?500:0)};
 const changed=m.samples([...prior,fake],"2025")[0];
 a.deepEqual(x,changed.x);a.notDeepEqual(changed.cost,finals.at(-1).cost);
 const predict=m.fit(g.program,training),b=m.baseline(training),last=g.rows.at(-1);
 a.deepEqual(b(changed.x),last.base);
 a.deepEqual(m.grade(predict,[changed.x],[last.base])[0],{action:last.action,votes:last.votes,fallback:last.fallback});
 a.throws(()=>m.state(date,days.slice(-28)));
});
test("missing values and half-hour boundaries",()=>{
 const day={v:Array.from({length:48},(_,i)=>i)};
 a.deepEqual(m.windows(day),[39,159]);
 day.v[30]=null;a.deepEqual(m.windows(day),[39,159]);day.v[29]=null;a.equal(m.windows(day),null);
 const h=structuredClone(prior);
 h[21].v[4]=null;a.equal(m.state(date,h).week,null);
 for(let i=22;i<=24;i++)h[i].v[4]=null;
 a.equal(m.state(date,h),null);
 h[24]=prior[24];a.ok(m.state(date,h));
 h[27].v[47]=null;a.equal(m.state(date,h),null)
});
test("two thirds and at least three votes, otherwise use the forecast",()=>{
 const votes=[[4,2],[1,2],[2,0],[4,3],[0,0]];
 const fit=m.fit(g.program,training),bs=m.baseline(training);
 const decisions=m.grade(fit,finals.map(d=>d.x),finals.map(d=>bs(d.x)));
 for(const [i,r] of decisions.entries()){
   const [x,y]=r.votes;
   const expected=x+y>=3&&(x>=2*y||y>=2*x)?+(y>x):null;
   a.equal(r.fallback,expected===null);a.equal(r.action,expected??g.rows[i].base[6]);
   a.equal(r.action,g.rows[i].action);a.deepEqual(r.votes,g.rows[i].votes)
 }
 for(const v of votes)a.ok(decisions.some(d=>String(d.votes)===String(v)))
});
test("all methods miss 17 dates and every rescue and loss counts separately",()=>{
 const missed=g.rows.filter(r=>r.base.every(a=>r.cost[a]>Math.min(...r.cost)));
 a.equal(missed.length,17);
 a.equal(missed.filter(r=>r.cost[r.action]===Math.min(...r.cost)).length,0);
 a.deepEqual(g.rows.filter(r=>r.base.every(a=>r.cost[a]<r.cost[r.action])).map(r=>r.date),
   ["2025-09-24","2025-09-30"]);
 a.equal(g.practical,false);a.equal(g.diversity.pass,false)
});
test("equality, zero variance, opposite errors and the practical cutoff",()=>{
 const example={actions:[0,0,1],regret:[0,1,2]};
 for(const [v,dup] of [[[1,0,1],false],[[1,1,1],false],[[2,1,0],false],[[1,0,1],true]]){
   const r=m.novelty(example,[{actions:dup?example.actions:[1,0,1],regret:v}]);
   a.equal(r.pass,!dup&&v[0]===1&&v[1]===0)
 }
 const q=[1,1,1,2].map(sum=>({sum,base:2}));
 a.equal(m.decision(240,99,100,q,[.01,.9]),true);
 for(const args of [[239,99,100,q,[1,2]],[240,99.01,100,q,[1,2]],[240,99,100,q,[0,2]],
   [240,99,100,q,null],[240,99,100,q.slice(1),[1,2]]])a.equal(m.decision(...args),false);
 a.equal(m.score("equal",[1],[{cost:[42,42]}]).correct,1)
});
