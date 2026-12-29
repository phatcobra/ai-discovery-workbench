"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const D=require("../flow-difference"),C=require("../flow-condition"),F=require("../flow-loop");
const problems=require("./hidden_changes.json");
const {d,map}=F.abstract(problems[3]),word=(...w)=>w.map(i=>map.indexOf(i));
test("Replay 22 frozen examples, including preference, naming and order reversals",()=>{
 const rows=require("../difference_study.cjs").report();
 assert.deepEqual(rows,require("../difference-study.json"));
 const sum=k=>rows.reduce((v,x)=>v+Number(x[k]),0);
 assert.deepEqual(["programs","short","total","ordinary","additional","unique","uncovered","splitGroups"].map(sum),[8096,438,1560,875,100,10,585,0]);
 for(const x of rows)if(x.unique!=="0")assert.equal(new Set(x.rare.word).size,1)
});
test("A scarce order succeeds. Both alternative orders fail for different physical reasons",()=>{
 const {report:t,condition}=C.analyze(d,2);
 assert.equal(t.total,"375");assert.equal(t.ordinary,"303");assert.equal(t.additional,"16");
 assert.deepEqual(t.rare.s,{start:[3,3,0],min:[0,0,5],limit:6});
 assert.deepEqual(t.records[t.start.selected].word,word(1));
 const w=t.records[t.rare.selected].word;
 assert.deepEqual(w,word(3,2,3));assert.equal(t.rare.good.length,1);
 assert.equal(condition.size,"8");assert.equal(condition.firstSuccess.wins,"1");
 assert.deepEqual(C.orders(d,w,t.rare.s).map(x=>[x.word.map(i=>map[i]).join(""),x.at,x.reason]),
  [["323",null,""],["332",2,"stock"],["233",1,"capacity"]]);
 assert.equal(C.checkCase(d,t.records,{...t.rare.s,limit:4}).selected,null);
 assert.equal(C.checkCase(d,t.records,{...t.rare.s,limit:5}).selected,t.rare.selected)
});
test("Action and opinion swaps cannot choose a favorite. A changed limit can",()=>{
 const a=word(1),b=word(3,2,3),ab=C.pair(d,a,b,2),ba=C.pair(d,b,a,2);
 assert.deepEqual(ab.counts.witnessA,ba.counts.witnessB);
 assert.deepEqual(ab.counts.witnessB,ba.counts.witnessA);
 assert(ab.a.base.pass&&ab.b.base.pass);
 assert(+ab.counts.onlyA>0&&+ab.counts.onlyB>0);
 assert.equal(ab.counts.both,ba.counts.both);
 const p={...problems[3],goal:"A famous coach demands the opposite.",actions:[...problems[3].actions].reverse()};
 assert.deepEqual(C.analyze(F.abstract(p).d,2),C.analyze(d,2))
});
test("One guarded fallback solves every additional lantern case. Always choosing it loses cases",()=>{
 const result=C.analyze(d,2),counter=require("../route-count");
 const r=result.condition.fallback;
 assert.deepEqual(r.box,{lo:[3,2,0,5],hi:[3,3,1,8]});
 assert.equal(r.size,"16");
 const counts={short:0,fallback:0,unresolved:0};
 let unique=0;
 for(let i=3;i<=7;i++)for(let j=0;j<=4;j++)for(let k=0;k<=2;k++)for(let limit=4;limit<=8;limit++){
   const s={start:[i,j,k],min:d.base.min,limit},z=C.decide(d,result,s);
   counts[z.choice]++;
   const all=counter.count(d,s);
   assert.equal(all.status,"complete");
   assert.equal(all.wins==="0",z.choice==="unresolved");
   if(z.choice==="fallback"){
     assert.deepEqual(z.word,word(3,2,3));
     if(all.wins==="1")unique++
   }
 }
 assert.deepEqual(counts,{short:303,fallback:16,unresolved:56});assert.equal(unique,8);
 const {onlyA,onlyB,both,neither}=C.pair(d,word(1),word(3,2,3),2).counts;
 assert.deepEqual([onlyA,onlyB,both,neither],["96","36","144","99"]);
 const other={...result.report.rare.s,min:[0,0,8]};
 assert.equal(C.decide(d,result,other).choice,"unresolved")
});
test("Broader inputs split four earlier apparent ties. Exclusions remain binding",()=>{
 const set=["backup_problems","long_problems","hidden_changes"].flatMap(n=>require("./"+n+".json"));
 const splits=[];
 for(const [i,p] of set.entries()){
   const {d}=F.abstract(p),t=D.search(d,2);
   if(!t.hidden)continue;
   const {a,b,distance,proofA,proofB}=t.hidden;
   splits.push(i+1);
   assert.equal(distance,2);
   assert.equal(t.records[a].probes,t.records[b].probes);
   assert.notEqual(proofA.pass,proofB.pass)
 }
 assert.deepEqual(splits,[3,17,19,21]);
 const maps=F.abstract(problems[0]);
 const x=D.search(maps.d,2);
 assert.equal(x.hidden.pair.onlyA,"0");assert.equal(x.hidden.pair.onlyB,"12");
 assert(!maps.map.includes(3));
 assert.throws(()=>C.pair(maps.d,[2],[0],1));
 const puppet=F.abstract(problems[2]);
 const choice=D.search(puppet.d,3).hidden.pair;
 assert.deepEqual([choice.onlyA,choice.onlyB],["75","150"])
});
test("Input bounds, identical choices, empty and impossible pools",()=>{
 for(const r of [null,-1,.2,100,"1",NaN])assert.throws(()=>D.compare(d,[],[],r));
 for(const v of [[0,0,0,0,0,0,0],[8],["0"],[-1]])assert.throws(()=>D.compare(d,v,[],1));
 const z=C.pair(d,[1],[1],99,true).counts;
 assert.equal(z.onlyA,"0");assert.equal(z.witnessB,null);
 const blank={...d,moves:[]};
 const x=C.analyze(blank,0);assert.equal(x.report.uncovered,"1");assert.equal(x.condition,null);
 assert.equal(C.analyze({...blank,base:{...d.base,min:[0,0,0]}},0).report.ordinary,"1");
 assert.throws(()=>D.search(d,4));
 assert.throws(()=>D.compare({...d,title:"Authority"},[],[],1));
 assert.throws(()=>C.checkCase(d,x.report.records,{...d.base,limit:65}));
});
test("Exact coverage across eight simultaneous changes without enumerating every tuple",()=>{
 const base={start:Array(8).fill(5),min:Array(8).fill(4),limit:5},cap=Array(8).fill(10);
 const result=D.search({base,cap,moves:[]},3);
 assert.equal(result.total,String(7**9));
 assert.equal(result.ordinary,String(5**8*7));
 assert.equal(result.patterns,2)
});
