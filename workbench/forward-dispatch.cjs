"use strict";
// One prospective service trace, one fixed two-worker scheduling question.
const fs=require("node:fs"), path=require("node:path"), assert=require("node:assert/strict");
const {createHash}=require("node:crypto"), {source,fit}=require("./rule-replay.cjs");
const hash=x=>createHash("sha256").update(x).digest("hex");
const digest=x=>hash(JSON.stringify(x));
const idx=n=>Array.from({length:n},(_,i)=>i);
const ids=idx(16), keys=["selector","transfer"], modes=["single","rank"];
const files=["FORWARD-DIRECTIVE.md","forward-dispatch.cjs","rule-replay.cjs","rule-set.js","branch-engine.js",
 "rule-replay.json","selector-results.json","transfer-results.json"];
const pins=()=>Object.fromEntries(files.map(f=>[f,hash(fs.readFileSync(path.join(__dirname,f)))]));
const folder=path.join(__dirname,"forward-dispatch-v1");
const read=n=>JSON.parse(fs.readFileSync(path.join(folder,n+".json")));
const write=(n,x)=>fs.writeFileSync(path.join(folder,n+".json"),JSON.stringify(x)+"\n",{flag:"wx"});
function jobs(){
 return keys.flatMap(key=>source(key).map(({x,y,queries})=>({x,y,queries})))
}
function features({x,y},rank){
 const distinct=x[0].map((_,j)=>new Set(x.map(v=>v[j])).size-1);
 const hits=y[0].map((_,j)=>y.filter(v=>v[j]).length);
 const disagreement=y.length-Math.max(...hits);
 const splits=distinct.reduce((s,t)=>s+t,0)+(rank?distinct.length*(distinct.length-1)/2*(x.length-1):0);
 return [rank,splits,disagreement,Math.max(...distinct),splits*(1+disagreement)]
}
function permute(seed){
 const a=ids.slice();
 for(let i=15;i;i--){
   seed=(Math.imul(1664525,seed)+1013904223)>>>0;
   const j=Math.floor((i+1)*seed/4294967296);[a[i],a[j]]=[a[j],a[i]]
 }
 return a
}
// A bounded program chooses a first key, a second key, and a queue operation.
// Jobs are chosen in pairs. Reordering a pair can change which worker is free next.
function dispatch([first,second,op],x){
 const q=ids.slice(),out=[];
 const take=(k,asc)=>q.splice(q.indexOf(q.reduce((a,b)=>
   (asc?x[b][k]<x[a][k]:x[b][k]>x[a][k])?b:a)),1)[0];
 for(let i=0;i<8;i++){
   const reverse=op===2&&i%2;
   out.push(take(reverse?second:first,op===3&&i>=4));
   out.push(take(reverse?first:second,op===1||op===3&&i<4))
 }
 return out
}
function propose(tasks){
 const batches=idx(30).map(b=>ids.map(j=>features(tasks[b*8+(j>>1)],j%2)));
 const sorted=(x,k)=>ids.slice().sort((a,b)=>x[b][k]-x[a][k]);
 const make=(rule,fn)=>({rule,orders:batches.map(fn)});
 const controls=[make("input",()=>ids.slice()),make("reverse",()=>ids.slice().reverse()),
   ...["rank","splits","disagreement"].map((r,i)=>make(r,x=>sorted(x,i)))];
 const structured=idx(100).map(i=>{
   const expr=[Math.floor(i/20),Math.floor(i/4)%5,i%4];
   return make(expr,x=>dispatch(expr,x))
 });
 const plain=idx(100).map(i=>make(i,(_,b)=>permute(7919*(i+1)+b)));
 return {controls,structured,plain}
}
function eligible(orders){
 return Array.isArray(orders)&&orders.length===30&&orders.every(q=>Array.isArray(q)&&q.length===16&&
   new Set(q).size===16&&q.every(i=>Number.isInteger(i)&&i>=0&&i<16))
}
function replay(orders,times){
 let total=0;
 const residual=orders.map((q,b)=>{
   let a=0,c=0,max=0;
   for(const i of q){
     const cost=times[16*b+i];max=Math.max(max,cost);
     if(a<=c)a+=cost;else c+=cost
   }
   total+=Math.max(a,c);
   return 2*Math.max(a,c)-Math.max(a+c,2*max)
 });
 return {total,residual}
}
function similarity(a,b){
 const center=v=>{const m=v.reduce((x,y)=>x+y,0)/v.length;return v.map(t=>t-m)};
 const dot=(x,y)=>x.reduce((s,t,i)=>s+t*y[i],0);
 const x=center(a),y=center(b),z=Math.sqrt(dot(x,x)*dot(y,y));
 return z?Math.min(1,Math.abs(dot(x,y)/z)):null
}
function select(rows,controls){
 const best=Math.min(...controls.map(c=>c.total)),archive=controls.slice(),winners=[];
 while(true){
   const pending=[];
   for(const r of rows){
     if(r.decision)continue;
     const sim=archive.map(c=>similarity(r.residual,c.residual));
     r.maxAbsR=sim.includes(null)?null:Math.max(...sim);
     if(100*r.total>99*best)r.decision="insufficient saving";
     else if(archive.some(c=>c.signature===r.signature))r.decision="same dispatch";
     else if(r.maxAbsR===null)r.decision="undefined correlation";
     else if(r.maxAbsR>0.2)r.decision="correlated";
     else{r.score=(1-r.total/best)*(1-r.maxAbsR);pending.push(r)}
   }
   if(!pending.length)return winners;
   pending.sort((a,b)=>b.score-a.score||(a.signature<b.signature?-1:a.signature>b.signature?1:0));
   const win=pending[0];win.decision="accepted";archive.push(win);winners.push(win.signature)
 }
}
function grade(pool,times){
 assert.equal(times.length,480);
 assert.ok(times.every(v=>Number.isSafeInteger(v)&&v>0&&v<1e11));
 const all=[...pool.controls,...pool.plain,...pool.structured];
 const rows=all.map(x=>({signature:digest(x.orders),eligible:eligible(x.orders)}));
 // All plans complete eligibility before any plan sees the post-freeze timings.
 rows.forEach((r,i)=>{
   if(!r.eligible){r.decision="invalid";return}
   Object.assign(r,replay(all[i].orders,times))
 });
 const controls=rows.slice(0,5);assert.ok(controls.every(r=>r.eligible));
 const result={controls};
 for(const [arm,i] of [["plain",5],["structured",105]]){
   const group=rows.slice(i,i+100);
   const accepted=select(group,controls);
   result[arm]={attempts:group.length,eligible:group.filter(x=>x.eligible).length,
     distinctOrders:new Set(group.filter(x=>x.eligible).map(x=>x.signature)).size,accepted,rows:group}
 }
 return result
}
function measure(tasks){
 const times=[],outputs=[],expected=require("./rule-replay.json"),verified=[];
 for(const job of tasks){
   outputs.push(modes.map(mode=>{
     const t=process.hrtime.bigint();
     const result=fit(job.x,job.y,job.queries,mode);
     times.push(Number(process.hrtime.bigint()-t));return result
   }))
 }
 for(const [i,key] of keys.entries()){
   const actual=digest(outputs.slice(i*120,(i+1)*120));
   assert.equal(actual,expected[key].hash);verified.push(actual)
 }
 return {times,verified}
}
function main(command){
 if(command==="lock"){
   fs.mkdirSync(folder);
   const spec={created:new Date().toISOString(),node:process.version,pins:pins()};
   write("contract",spec);console.log("contract",digest(spec));return
 }
 const spec=read("contract");assert.deepEqual(spec.pins,pins());
 const tasks=jobs();assert.equal(tasks.length,240);
 if(command==="freeze"){
   const frozen={contract:digest(spec),proposals:propose(tasks),frozen:new Date().toISOString()};
   write("orders",frozen);console.log("orders",digest(frozen));return
 }
 const frozen=read("orders");assert.equal(frozen.contract,digest(spec));
 assert.deepEqual(frozen.proposals,propose(tasks));
 if(command==="measure"){
   assert.equal(spec.node,process.version);
   const start={orders:digest(frozen),began:new Date().toISOString()};
   write("started",start);
   write("trace",{...start,...measure(tasks),ended:new Date().toISOString()})
 }else assert.equal(command,"replay");
 const trace=read("trace");assert.equal(trace.orders,digest(frozen));
 assert.deepEqual(read("started"),{orders:trace.orders,began:trace.began});
 assert.deepEqual(trace.verified,keys.map(k=>require("./rule-replay.json")[k].hash));
 const report={trace:digest(trace),...grade(frozen.proposals,trace.times)};
 if(command==="measure")write("results",report);else assert.deepEqual(read("results"),report);
 console.log("controls (ns)",report.controls.map(c=>c.total));
 for(const name of ["plain","structured"]){
   const {attempts,eligible,distinctOrders,accepted,rows}=report[name];
   console.log(name,{attempts,eligible,distinctOrders,winners:accepted.length,best:Math.min(...rows.filter(x=>x.eligible).map(x=>x.total)),
     reasons:rows.reduce((c,r)=>(c[r.decision]=(c[r.decision]||0)+1,c),{})})
 }
}
if(require.main===module)main(process.argv[2]);
module.exports={dispatch,eligible,grade,similarity,replay};

