"use strict";
// Paired timing of real fit / prediction / challenge calls on new numerical tasks.
// Run "node rule-speed.cjs replay" to check the saved measurements without retiming.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const assert=require("node:assert/strict");
const implementations={original:require("./rule-set"),optimized:require("./rule-fast")};
const dir=path.join(__dirname,"rule-speed-v1");
const json=JSON.stringify,sha=bytes=>crypto.createHash("sha256").update(bytes).digest("hex");
const hash=x=>sha(json(x));
const files=["RULE-SPEED-PLAN.md","rule-speed.cjs","rule-set.js","rule-fast.js","branch-engine.js",
 "tests/check_tied_rules.py","tests/tied_rule_oracle.py","tests/check_rule_speed.py"];
const pins=()=>Object.fromEntries(files.map(n=>[n,sha(fs.readFileSync(path.join(__dirname,n)))]));
const write=(n,data)=>fs.writeFileSync(path.join(dir,n+".json"),json(data)+"\n",{flag:"wx"});
const read=n=>JSON.parse(fs.readFileSync(path.join(dir,n+".json"),"utf8"));
const groups=["Small and tied","Interactive","Batch","32 rows"],modes=["single","rank","difference"];
const ids=n=>Array.from({length:n},(_,i)=>i);
const median=values=>{const v=values.slice().sort((a,b)=>a-b);return (v[(v.length-1)>>1]+v[v.length>>1])/2};
const sum=values=>values.reduce((a,b)=>a+b,0);
function generate(seed,perGroup=24){
 // Deterministic stream after one independent seed. No prior outcome data.
 let i=0;
 const pick=n=>crypto.createHash("sha256").update(seed+":"+i++).digest().readUInt32LE(0)%n;
 const cases=[];
 for(const j of ids(perGroup))for(const g of ids(groups.length)){
   const n=[3+pick(4),12+pick(13),24,32][g],m=g===0?1+pick(3):3,k=g===2?3:2+pick(4);
   const mode=modes[(j+g)%3],budget=g===0?j%4:3;
   const q=g===2?96:1;
   const value=()=>g===0?["-1","0","0.0",".000001","1","3"][pick(6)]:
     g===1?String(pick(12)-4):g===2?String(pick(25)-12):((pick(200001)-100000)/1000).toFixed(3);
   const v=()=>ids(m).map(value);
   const rows=ids(n).map(r=>{
     const values=v(),fav=Number(values[0])<0?0:Number(values[1]||0)<1?1:2%k;
     const outcomes=ids(k).map(a=>{
       if(pick(9)===0)return "?";
       if(g===3||g===0)return pick(2)?"yes":"no";
       return (a===fav)!==(pick(7)===0)?"yes":"no"
     });
     return {name:"R"+r,values,outcomes}
   });
   const queries=ids(q).map(r=>{
     const z=v();
     if((r+j)%7===0)z[0]="999999999999.999999";
     else if((r+j)%5===0)return rows[pick(n)].values.slice();
     else if((r+j)%3===0)z[0]="-.500001";
     return z
   });
   const task={goal:"Choose an action",signals:ids(m).map(i=>"X"+i),actions:ids(k).map(i=>"A"+i),cases:rows};
   cases.push({group:groups[g],task,mode,budget,queries})
 }
 return cases
}
function run(solver,{task,mode,budget,queries,group},complete=false){
 const m=solver.fit(task,{mode,budget});
 const predictions=queries.map(q=>complete?
   [m.predict(q),m.predict(q,{gaps:false}),m.predict(q,{witness:false}),m.predict(q,{gaps:false,witness:false})]:
   [m.predict(q,{witness:group!=="Batch"}),m.predict(q,{gaps:false,witness:false})]);
 return {mode:m.mode,budget:m.budget,features:m.features,summary:m.summary,predictions,
   challenge:complete||group!=="Batch"?m.challenge(queries[0]):null}
}
function precheck(cases){
 const initial=hash(cases),digests=[];
 for(const c of cases){
   const first=run(implementations.original,structuredClone(c),true);
   const next=run(implementations.optimized,c,true);
   assert.deepStrictEqual(next,first);
   digests.push(hash(next))
 }
 assert.equal(hash(cases),initial);
 return digests
}
function measure(cases){
 const initial=hash(cases),warmup=generate("development-warmup",3);
 for(const c of warmup)for(const f of Object.values(implementations))run(f,c);
 const rounds=[];
 for(const t of ids(6)){
   const order=t%2?["optimized","original"]:["original","optimized"];
   const batch=ids(cases.length).map(i=>(i+17*t)%cases.length);
   const times={},outputs={};
   for(const name of order){
     const f=implementations[name],ns=[],out=[];
     for(const i of batch){
       const c=cases[i],start=process.hrtime.bigint();
       const result=run(f,c);
       ns[i]=Number(process.hrtime.bigint()-start);
       out[i]=result
     }
     times[name]=ns;outputs[name]=out;
     assert.equal(hash(cases),initial)
   }
   assert.deepStrictEqual(outputs.original,outputs.optimized);
   const hashes=Object.fromEntries(order.map(k=>[k,hash(outputs[k])]));
   assert.equal(hashes.original,hashes.optimized);
   if(t)assert.equal(hashes.original,rounds[0].hashes.original);
   rounds.push({order,hashes,times});
   console.log(t+1,order[0],sum(times.original)/1e6,sum(times.optimized)/1e6)
 }
 return rounds
}
function summarize(cases,rounds){
 assert.equal(rounds.length,6);
 for(const [i,r] of rounds.entries()){
   assert.deepEqual(r.order,i%2?["optimized","original"]:["original","optimized"]);
   assert.equal(r.hashes.original,r.hashes.optimized);
   assert.equal(r.hashes.original,rounds[0].hashes.original);
   for(const a of r.order){
     assert.equal(r.times[a].length,cases.length);
     assert.ok(r.times[a].every(n=>Number.isSafeInteger(n)&&n>0))
   }
 }
 function report(indices){
   const totals=rounds.map(r=>["original","optimized"].map(k=>sum(indices.map(i=>r.times[k][i]))));
   const [before,after]=[0,1].map(j=>median(totals.map(r=>r[j])));
   return {n:indices.length,before,after,speedup:before/after,saving:1-after/before,
     wins:totals.filter(([a,b])=>a>b).length,totals}
 }
 const all=ids(cases.length),overall=report(all);
 const split=(labels,key)=>Object.fromEntries(labels.map(label=>[label,report(all.filter(i=>cases[i][key]===label))]));
 return {overall,groups:split(groups,"group"),modes:split(modes,"mode"),
   queries:sum(cases.map(c=>c.queries.length)),
   slower:all.filter(i=>report([i]).after>report([i]).before),
   eligible:overall.wins>=5&&overall.saving>=.05}
}
function main(command){
 if(command==="freeze"){
   fs.mkdirSync(dir);
   const spec={created:new Date().toISOString(),runtime:process.version,platform:process.platform,arch:process.arch,pins:pins()};
   write("contract",spec);console.log("frozen",hash(spec));return
 }
 const spec=read("contract");assert.deepEqual(spec.pins,pins());
 if(command==="time"){
   assert.equal(spec.runtime,process.version);
   const seed=crypto.randomBytes(32).toString("hex");
   write("input",{contract:hash(spec),created:new Date().toISOString(),seed,cases:generate(seed)})
 }else assert.equal(command,"replay");
 const input=read("input");assert.equal(input.contract,hash(spec));
 assert.deepEqual(input.cases,generate(input.seed));
 assert.equal(new Set(input.cases.map(c=>hash(c.task))).size,input.cases.length);
 const full=precheck(input.cases);
 if(command==="time"){
   const started=new Date().toISOString();
   const rounds=measure(input.cases);
   const summary=summarize(input.cases,rounds);
   write("result",{input:hash(input),started,finished:new Date().toISOString(),full,rounds,summary})
 }
 const result=read("result");
 assert.equal(result.input,hash(input));assert.deepEqual(result.full,full);
 const report=summarize(input.cases,result.rounds);assert.deepEqual(report,result.summary);
 console.log("matched",full.length,"complete results;",report.queries,"queries; slower cases",report.slower.length);
 for(const [k,r] of Object.entries({total:report.overall,...report.groups,...report.modes}))
   console.log(k,r.n,r.before/1e6,r.after/1e6,r.speedup,r.wins)
 console.log("passes speed gate",report.eligible);
}
if(require.main===module)main(process.argv[2]);
module.exports={generate,run,summarize};

