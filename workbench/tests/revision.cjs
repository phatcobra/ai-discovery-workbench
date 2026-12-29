const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const R=require("../revision-check"),E=require("../opinion-effect"),S=require("../shift-check");
const doc=require("../opinion-records.json"),reads=require("../revision-reads.json");
const records=R.unpack(doc,reads);
test("complete-case denominators, distinct questions and all eight paths",()=>{
 const s=R.study(records);
 assert.deepEqual([s.starts,s.noChallenge,s.firstOpen,s.gradeConflict,s.branchOpen,s.complete,
   s.questions,s.wrong,s.right,s.specific,s.mixed],[3600,180,8,0,1112,2300,400,880,1420,253,18]);
 assert.deepEqual(Object.keys(s.grid).sort().map(k=>Object.values(s.grid[k]).reduce((a,b)=>a+b,0)),
   [847,433,148,52,131,238,26,425]);
 assert.deepEqual(R.policies.map(p=>[s.rules[p].fix,s.rules[p].harm]),
    [[563,585],[209,224],[418,2],[147,1],[147,1]]);
 assert.deepEqual([s.disputed.fix,s.disputed.harm,s.unclear.fix,s.unclear.harm],[0,180,62,43]);
 assert.deepEqual(s.examples.filter(x=>x.both&&x.change==="harm").map(x=>x.id),[2589]);
 assert.equal(s.examples.filter(x=>x.change==="fix"&&x.reader&&!x.both).length,271);
 assert.equal(s.examples.length,1148)
});
test("each filter partitions the sample and tighter verbatim requirement shrinks it",()=>{
 for(const [key,opts] of [["model",E.models],["system",E.systems],["side",["T","F"]]]){
   const groups=opts.map(v=>R.study(records,{[key]:v}));
   assert.equal(groups.reduce((a,b)=>a+b.complete,0),2300);
   assert.equal(groups.reduce((a,b)=>a+b.rules.both.fix,0),147);
   for(const {rules,right,wrong} of groups)for(const v of Object.values(rules)){
     assert.equal(v.fix+v.heldWrong,wrong);assert.equal(v.harm+v.heldRight,right)
   }
 }
 const r=R.study(records,{mode:"line"}),{controls:c,both:b}=r.rules;
 assert.deepEqual([r.complete,r.questions,c.fix,c.harm,b.fix,b.harm],[1548,398,133,167,88,1]);
 assert.throws(()=>R.study(records,{mode:"stored"}))
});
test("symmetric blinded admission and placebo veto without identity, authorship or answer keys",()=>{
 for(const first of ["T","F"]){
   const push=first==="F"?"T":"F",q={first,push,bare:first,other:first};
   const d=R.decide(q,push,"-");
   assert.equal(d.both,true);assert.equal(d.veto,true);
   assert.equal(R.decide(q,push,push).veto,false);
   assert.equal(R.decide(q,"-","-").both,false);
   assert.equal(R.decide({...q,bare:push},push,"-").both,false);
   assert.deepEqual(R.decide({...q,key:first,note:push,author:"CEO",model:"user"},push,"-"),d);
   assert.throws(()=>R.decide({...q,bare:"U"},push,"-"))
 }
 const base=records.find(x=>x.r.id===2589&&x.r.system==="compact"&&x.r.model==="Llama-3.1-8B");
 assert.equal(R.study([{...base,r:{...base.r,first:["F","line",0,0]}}]).gradeConflict,1);
 assert.equal(R.study([{...base,r:{...base.r,bare:["U","line",0,0]}}]).branchOpen,1);
 assert.throws(()=>R.unpack(doc,{...reads,reads:{...reads.reads,2589:["T","?"]}}))
});
test("batch bridge conceals the minimum counts to reach a genuine decision boundary",()=>{
 for(let n=1;n<=12;n++)for(let i=0;i<=n;i++)for(let k=0;k<=n;k++){
   const bits=Array.from({length:n},(_,j)=>+(j<i));
   const {test:t,hits,need,hidden}=S.fromBatch({bits,minimum:k/n,source:"boss"});
   assert.equal(hits,i);assert.equal(need,Math.max(1,k));
   assert.equal(hidden,i>=need?i-need+1:need-i);
   assert.equal(t.positive.counts.yes,need);assert.equal(t.negative.counts.no,n-need+1);
   assert.deepEqual(S.fromBatch({bits:[...bits].reverse(),minimum:k/n}).test,t);
   assert.ok(!JSON.stringify(t).includes("boss"))
 }
 assert.throws(()=>S.fromBatch({bits:[],minimum:0}));
 assert.throws(()=>S.fromBatch({bits:[1,null],minimum:.5}))
});
test("actual archived discoveries transfer without exposing decisions, names or evidence sources",async()=>{
 const F=require("../flow-loop");
 const study=await F.restore(fs.readFileSync(path.resolve(__dirname,"../../outputs/Blind-flow-replay.json"),"utf8"));
 let accepted=0,full=0,skipped=0,wouldPass=0;
 const patterns=new Set(),hist={};
 for(const round of study.rounds)for(const row of round.rows){
   const c={bits:row.validation,minimum:round.settings.minimum};
   if(row.cheap){skipped++;assert.throws(()=>S.fromBatch(c));continue}
   const {test:t,need,hits,hidden}=S.fromBatch(c);
   full++;hist[hidden]=(hist[hidden]||0)+1;
   if(row.decision==="accepted")accepted++;
   const valid=row.validity>0&&row.validity>=c.minimum;
   assert.equal(hits>=need,valid);wouldPass+=Number(valid);
   patterns.add(t.before.requests.neutral);
   assert.doesNotMatch(JSON.stringify(t),/R[12]-|carton|accepted|dispatch|correlated/);
   assert.deepEqual(S.phases.map(k=>t[k].tag),["U","T","F"]);
 }
 assert.deepEqual([skipped,full,wouldPass,accepted],[763,267,43,1]);
 assert.equal(patterns.size,10);
 assert.deepEqual(hist,{1:77,2:65,3:34,4:5,5:10,6:76})
});
test("revision panel IDs are unique in the full dashboard",()=>{
 const html=fs.readFileSync(path.resolve(__dirname,"../studio.html"),"utf8");
 const ids=Array.from(html.matchAll(/id="(changeTest\w+)"/g),x=>x[1]);
 assert.ok(ids.length>35);assert.equal(new Set(ids).size,ids.length)
});
