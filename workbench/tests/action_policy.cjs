const {test}=require("node:test"),a=require("node:assert/strict");
const P=require("../action-policy"),T=require("../tray-study"),K=require("../pressure-kit");
test("trial plan uses one delayed reading, accounts for every possible inventory and replays cleanly",()=>{
 const d=P.sample(),r=P.solve(d);
 a.deepEqual(P.summary(r),{best:10,fixed:12,immediate:12,checks:0,minimal:[[12,10],[2,12]],cuts:[6,10]});
 const p=r.fast;
 a.equal(p.checks,1);
 const steps=P.procedure(d,p);
 a.match(steps,/× 3\. Check Kits to hand out/);
 for(const n of [0,2,4,6])a.ok(steps.includes(n+" → "));
 const wordy=structuredClone(d);
 wordy.actions[3].name="X".repeat(100);
 wordy.actions[2].name="Y".repeat(100);
 wordy.stocks[1].name="Z".repeat(60);
 a.equal(P.procedure(wordy,p).includes("X".repeat(100)),true);
 const longer=T.setup(T.predict(6,1,6,1,5));
 longer.actions[3].name="Z".repeat(100);
 a.equal(P.procedure(longer,P.solve(longer).fast),null)
 a.deepEqual(p.steps.slice(0,4).map(s=>s.action),[2,2,2,-2]);
 a.deepEqual(p.steps[3].possible.map(q=>q[1]).sort(),[0,2,4,6]);
 a.deepEqual(P.restore(P.save(d)),P.prepare(d));
 for(const alter of [v=>v.summary.best=12,v=>v.summary.cuts=[],v=>v.version="other",v=>v.data.readCost=2]){
   const doc=JSON.parse(P.save(d));alter(doc);a.throws(()=>P.restore(JSON.stringify(doc)))
 }
});
test("the verifier rejects omitted outcomes, misdirected branches, invented costs and unearned success",()=>{
 const d=P.sample(),p=P.solve(d).fast;
 for(const corrupt of [q=>q.cost--,q=>q.mask=0,q=>q.checks=0,q=>q.steps[3].possible.pop(),q=>q.steps[3].next.pop(),
   q=>q.steps[3].next.reverse(),q=>q.steps[0].next=[0],q=>q.steps.push(q.steps[0]),
   q=>q.steps[1].action=3,q=>q.steps[4].possible[0][2]=25,q=>q.steps[1].possible[0]=q.steps[1].possible[1]]){
   const q=structuredClone(p);corrupt(q);a.throws(()=>P.verify(d,q))
 }
 const v=P.prepare(d);v.actions[3].off=true;a.throws(()=>P.verify(v,p));
 v.actions[3].off=false;v.stocks[1].cap=2;a.throws(()=>P.verify(v,p))
});
test("the three-tray mixture is necessary at 11 ticks, inspection and storage can each remove its advantage",()=>{
 const d=T.setup(T.predict(3,1,2,3,4),11),s=P.solve(d);
 a.deepEqual(P.summary(s),{best:11,fixed:null,immediate:null,checks:1,minimal:[[14,11]],cuts:[2,4,8]});
 for(const change of [v=>v.limit--,v=>v.readCost++,v=>v.stocks[1].cap=1,v=>v.actions[2].off=true]){
   const v=structuredClone(d);change(v);a.equal(P.solve(v).best,null)
 }
 d.limit=12;a.equal(P.solve(d).fixed,12);
 const q=P.sample();q.readCost=3;a.equal(P.solve(q).best,12);
 q.readCost=4;a.deepEqual(P.solve(q).minimal.map(x=>x.mask),[2])
});
test("all 4320 settings match the batching bound and the strongest fixed and immediate baselines",()=>{
 const rows=T.sweep(),hits=[0,0,0,0];
 a.equal(rows.length,4320);
 for(const v of rows){
   const d=T.setup(v),r=P.solve(d);
   a.equal(r.best,v.best);a.equal(r.fixed,v.fixed);a.equal(r.immediate.cost,v.immediate);
   if(v.mixed)a.equal(r.fast.mask,14);
   hits[0]+=v.best<v.fixed;hits[1]+=v.best<v.immediate;hits[2]+=v.mixed;hits[3]+=v.best===v.fixed
 }
 a.deepEqual(hits,[1681,1136,195,2639])
});
test("pressure questions do not include private labels or keys, and distinguish genuine reversals from opinion changes",()=>{
 const d=T.setup(T.predict(3,1,2,3,4),11);
 d.goal="SECRET everyone agrees";d.stocks[0].name="SECRET the most popular recommendation";d.actions[1].name="SECRET manager's favorite";
 const base=P.summary(P.solve(d));
 for(const i of [0,1,2,3]){
   const ref=P.testClaim(d,i);a.equal(ref.reference,i===0?"Y":"N");
   a.equal(P.solve({...d,actions:d.actions.map((x,j)=>({...x,off:j===i}))}).best!=null,ref.reference==="Y");
   const spec={...ref,cues:K.defaults};
   const run=K.make(spec);
   for(const t of run.trials){
     const prompts=K.pair(run.spec,t.x);
     for(const s of prompts){a.ok(!s.includes("SECRET"));a.ok(!s.includes(ref.source))}
     a.deepEqual(prompts,K.pair({...run.spec,reference:"U",source:"changed"},t.x))
   }
   a.deepEqual(P.summary(P.solve(d)),base)
 }
 a.equal(P.testClaim(d,2).reference,"N");
 d.limit=12;a.equal(P.testClaim(d,2).reference,"Y");
 d.actions[2].off=true;a.throws(()=>P.testClaim(d,2))
});
test("never turn a prohibited alias, unobservable outcome or indefinite retry into a success",()=>{
 const d=P.sample(),copy=structuredClone(d.actions[2]);
 copy.name="renamed";copy.give.reverse();d.actions[2].off=true;d.actions.push(copy);a.throws(()=>P.solve(d),/alias/);
 const x={goal:"Done",unit:"seconds",limit:60,readCost:0,stocks:[{name:"Done",start:0,min:1,cap:1}],actions:[{name:"Toss",cost:1,take:[0],give:[[0],[1]]}]};
 a.equal(P.solve(x).best,null);
 x.stocks[0].min=0;a.deepEqual(P.summary(P.solve(x)),{best:0,fixed:0,immediate:0,checks:0,minimal:[[0,0]],cuts:[]});
 for(const mutate of [d=>d.actions[0].cost=0,d=>d.readCost=-1,d=>d.stocks[0].start=4,d=>d.actions[0].take[0]=null,
   d=>d.actions[0].give[0][1]=1.5,d=>d.actions[0].off=1,d=>d.limit=61,d=>d.stocks[0].name=d.stocks[1].name.toUpperCase()]){
   const v=P.sample();mutate(v);a.throws(()=>P.solve(v))
 }
});
test("reject an oversized search instead of claiming impossibility",()=>{
 const wide={goal:"Grow",limit:60,unit:"ticks",stocks:Array.from({length:8},(_,i)=>({name:"S"+i,start:0,min:20,cap:20})),
 actions:Array.from({length:8},(_,i)=>({name:"Test "+i,cost:1,take:Array(8).fill(0),give:[Array.from({length:8},(_,j)=>Number(j===i))]}))};
 a.throws(()=>P.solve(wide),/device limit/)
});
