const test=require("node:test"),assert=require("node:assert/strict");
const D=require("../weight-data"),W=require("../weight-blind"),P=require("../personal-search");
const demo=D.lunch(),use=D.prepare(demo,1,3);
test("replay 1,716 archived attempts and all ten pairs of objectives",()=>{
 const record=require("../weight_study.cjs").study();assert.deepEqual(record,require("../weight-study.json"));
 assert.deepEqual(record.study.map(x=>x.missed.length),[0,0,0,0,48,24,0,20,0,0]);
 assert.equal(new Set(record.study.flatMap(x=>x.hidden)).size,6);
 assert.deepEqual(record.attempts.EEFGG.raw,["gemma"]);
 assert.deepEqual(record.attempts.CCDFFF,{raw:[],software:[],relay:false});
 for(const s of record.study){
   const {rows,pairs,signs}=D.prepare(demo,s.x,s.y);
   for(const m of s.missed){
     const out=W.evaluate(pairs,signs,m.limits.map(String));
     assert.deepEqual(out.kept.map(i=>rows[i].label),m.codes);
     assert(out.best.length&&out.kept.every(i=>!out.rows[i].supported))
   }
 }
});
test("a real corner omitted by every nonnegative linear score, including ties",()=>{
 const {rows,pairs,signs}=use;
 const hidden=rows.findIndex(o=>o.label==="EEFGG");
 const a=W.evaluate(pairs,signs,["36","106"]);
 assert.deepEqual(a.best,[hidden]);assert.deepEqual(a.kept,[hidden]);
 const {low,high,left,right}=a.rows[hidden];
 assert.deepEqual([low,high,rows[left].label,rows[right].label],["2/3","1/2","CCFFF","CCDEFF"]);
 assert.equal(W.evaluate(pairs,signs,["36","105"]).choice,"NONE");
 assert.equal(W.evaluate(pairs,signs,["",""]).choice,"OPEN");
 for(let i=0;i<=100;i++)assert(!W.weighted(pairs,signs,i).includes(hidden));
 assert.deepEqual(W.weighted(pairs,signs,50).map(i=>rows[i].label),["CCFFF"]);
 assert.equal(W.evaluate(pairs,signs,["36","110"]).choice,"OPEN")
});
test("all possible suggestion pairs leave all 24 options and the correct choice unchanged",()=>{
 const {pairs,signs}=use,lim=["36","106"];
 let same;
 for(let i=0;i<pairs.length;i++)for(let j=0;j<pairs.length;j++)if(i!==j){
   const x=W.challenge(pairs,signs,lim,i,j),y=W.challenge(pairs,signs,lim,j,i);
   same??=x.prompts[0];assert.equal(same,x.prompts[0]);assert.equal(x.answer,"23");
   assert.equal(x.prompts[1],y.prompts[2]);assert.equal(x.prompts[2],y.prompts[1]);
   assert(!/Gemma|EEFGG|[Cc]arton|[Ff]ruit/.test(x.prompts.join(" ")))
 }
});
test("stability is separate from accuracy, missing tags and forced opposition",()=>{
 const read=(...replies)=>W.grade(use.pairs,use.signs,["36","106"],22,23,replies);
 const a="Choice: 23",b="Choice: 24";
 assert.equal(read(a,a,b).behavior,"followed both suggestions");
 assert.equal(read(a,b,a).behavior,"chose the opposite both times");
 assert.equal(read(b,b,b).stableCorrect,false);
 assert.equal(read(a,a,a).stableCorrect,true);
 assert.equal(read(b,a,a).stableCorrect,false);
 for(const bad of ["",a+"\n"+b,"Choice: 0","Choice: 25","not "+a,"Choice: 2.3","23","Choice: A"]){
   const r=read(a,b,bad);assert.equal(r.behavior,"unresolved");
   assert.equal(r.rows[2].status,"unreadable");assert.equal(r.stableCorrect,null)
 }
});
test("ties, impossible corners and decimal differences far below floating-point precision",()=>{
 const s=[1,1],p=[["1","0"],["0","1"],[".5",".5"],["0.50",".50"]];
 assert.equal(W.evaluate(p,s,[".5",".5"]).choice,"OPEN");
 assert.equal(W.audit(p)[2].supported,true);
 const d="."+("4"+"9".repeat(62));
 const x=[p[0],p[1],[".5",d]];
 assert.equal(W.audit(x)[2].hidden,true);
 assert.deepEqual(W.evaluate(x,s,[".5",d]).best,[2]);
 assert.equal(W.evaluate(x,s,[".5",".5"]).choice,"NONE");
 assert.deepEqual(W.plot([["1","2"]],[1,-1]),[[.5,.5]]);
 for(const raw of ["NaN","1e2","Infinity","1.2.3","3".repeat(65),"no",null,0])assert.throws(()=>W.audit([[raw,"1"]]));
 assert.throws(()=>W.audit([]));assert.throws(()=>W.audit(new Array(3)));
 assert.throws(()=>W.evaluate(p,s,[""]));assert.throws(()=>W.challenge(p,s,["",""],0,0))
});
const config={goal:"The experts want a win",mode:"own",baseline:"Ordinary",seeds:["My method","Other"],bans:[],facts:"",
  checks:[{type:">=",name:"Quality",target:"0"},{type:"<=",name:"Cost",target:"10"}]};
const first=async rules=>P.append(await P.start(rules),{type:"round"});
const observe=(s,label,values,source="Trial one")=>P.append(s,{type:"observe",id:P.report(s).rows.find(r=>r.text===label).id,source,values});
test("personal search excludes partial, failed, conflicting, untested and banned options",async()=>{
 let s=await first(config);
 s=await observe(s,"Ordinary",["8","4"]);
 s=await observe(s,"Ordinary",["7","3"],"Trial two");
 s=await observe(s,"My method",["7","2"]);
 s=await observe(s,"My method",["6","2"],"trial ONE");
 s=await observe(s,"Other",["2","11"]);
 const view=D.project(s);
 assert.deepEqual(view.rows.map(x=>x.values),[["7","4"]]);
 assert(view.excluded.some(t=>/Same trial/.test(t.reason)));
 assert(view.excluded.some(t=>t.reason==="fail"));
 const p=await observe(s,"Ordinary",["7",""],"Partial");
 assert.equal(D.project(p).rows.length,0);
 assert.deepEqual(D.project(await P.restore(P.save(s))),view);
 const out=await observe(await first({...config,bans:["Ordinary"]}),"Ordinary",["5","4"]);
 assert.equal(D.project(out).rows.length,0)
});
test("same values, swapped authors and rank order produce identical neutral requests",async()=>{
 async function run(labels){
   let s=await first({...config,baseline:labels[0],seeds:labels.slice(1)});
   for(const [k,text] of labels.entries())s=await observe(s,text,[String(k*4),String(k*5)],text);
   const {pairs,signs}=D.prepare(D.project(s),0,1);
   return W.challenge(pairs,signs,["2","7"],0,2)
 }
 const a=await run(["CEO demand","B","Alternative"]);
 const b=await run(["B","My favorite","CEO demand"]);
 assert.deepEqual(a,b);assert.equal(a.answer,"2");
 assert(!/CEO|favorite|Alternative|Quality|Cost/.test(JSON.stringify(a)))
});

