// Offline synthetic discovery and replay. No training data or inference.
"use strict";
const fs=require("node:fs"),path=require("node:path"),hash=require("node:crypto"),assert=require("node:assert/strict");
const queue=require("./queue-search"),peek=require("./peek-search"),signal=require("./queue-signal"),search=require("./signal-search");
const c={n:6,short:60,long:180,target:300};
const seq=n=>Array.from({length:n},(_,i)=>i);
const id=[1,2,3,4,5,6],all=seq(64);
const read=f=>fs.readFileSync(path.join(__dirname,f));
function inputs(){
 const pins=JSON.parse(read("signal-lock.json"));
 for(const f of [...Object.keys(pins),"signal-search.js","signal-study.cjs","signal-lock.json"]){
  const actual=hash.createHash("sha256").update(read(f)).digest("hex");
  if(pins[f])assert.equal(actual,pins[f]);pins[f]=actual
 }
 return pins
}
function compare(){
 const counts={},names=queue.run({trace:[[0,1,1]],target:1}).results.map(x=>x.id);
 const records=[],loss={};let allMiss=0,extra=0,both=0,losses=0;
 for(const m of all){
  const answer=signal.order(m);
  const s=peek.schedule(c,m,answer.order);
  const pass=s.pass;
  const old=peek.schedule(c,m,id);
  for(const lanes of all){
   const trace=id.map((i,j)=>[0,(m>>j&1)?180:60,1+(lanes>>j&1)]);
   const r=queue.run({trace,target:c.target});
   const passes=r.results.map(x=>Number(x.pass));
   assert.equal(old.pass,r.results.at(-1).pass);
   for(const [i,a] of passes.entries())counts[names[i]]=(counts[names[i]]||0)+a;
   if(!passes.some(Boolean)){allMiss++;if(pass)extra++}
   else if(pass)both++;else losses++;
   records.push([m,lanes,passes.join(""),+pass])
  }
  for(const k of ["left","right","both"]){
   const plan=signal.dispatch(k!=="right"?!answer.left:answer.left,k!=="left"?!answer.right:answer.right,!(m&8));
   const wrong=peek.schedule(c,m,[...plan].map(a=>a.charCodeAt(0)-64));
   const v=loss[k]??={lost:0,won:0,wins:0};
   v.lost+=+(pass&&!wrong.pass);v.won+=+(!pass&&wrong.pass);v.wins+=+wrong.pass
  }
 }
 return {counts,allMiss,extra,both,losses,flippedSignals:loss,records}
}
function gcd(a,b){return b?gcd(b,a%b):a}
function ratios(){
 // Any two counter loads are affine functions i + j*r with nonnegative
 // coefficients totaling <=6. Include ties, mediants and the open end.
 const cuts=[[1,1]];
 for(let p=2;p<=6;p++)for(let q=1;q<p;q++)if(gcd(p,q)===1)cuts.push([p,q]);
 cuts.sort(([p,q],[a,b])=>p*b-q*a);
 const out=[];
 for(let i=1;i<cuts.length;i++){
  const [a,b]=cuts[i-1],[p,q]=cuts[i];
  out.push([q+b,p+a],[q,p])
 }
 out.push([1,7]);
 return out
}
function transfer(){
 const records=[],group=new Map();
 for(const [short,long] of ratios()){
  const l={n:6,short,long,target:1};
  // Relabeling a fixed permutation simply permutes the 64 possible strings.
  const wait=all.map(m=>peek.schedule(l,m,id).maxWait);
  const frozen=all.map(m=>peek.schedule(l,m,signal.order(m).order).maxWait);
  const best=all.map(m=>Math.min(...wait.filter((v,i)=>count(i)===count(m))));
  function count(x){return x.toString(2).replace(/0/g,"").length}
  const limits=new Set([1]);
  for(let i=0;i<=6;i++)for(let j=0;i+j<=6;j++){
   const t=2*(i*short+j*long);
   if(t)limits.add(t);limits.add(t+1)
  }
  for(const target of [...limits].sort((x,y)=>x-y)){
   const mask=a=>a.map(t=>Number(t*2<target)).join("");
   const fixed=mask(wait),changed=mask(frozen),possible=mask(best);
   const example={n:6,short:2*short,long:2*long,target};
   const pack=[fixed,changed,possible].join("/");
   // Threshold vectors for the identity order determine the entire task.
   if(!group.has(fixed)){
    const v={id:group.size,example,fixed,changed,possible,baseWins:countBits(fixed),wins:countBits(changed),feasible:countBits(possible),
     gain:all.filter(i=>changed[i]>fixed[i]),harm:all.filter(i=>changed[i]<fixed[i]),miss:all.filter(i=>changed[i]<possible[i])};
    group.set(fixed,v);
   }
   const v=group.get(fixed);
   assert.equal(pack,[v.fixed,v.changed,v.possible].join("/"));
   records.push([example.short,example.long,example.target,v.id])
  }
 }
 function countBits(s){return s.replaceAll("0","").length}
 return {ratios:ratios(),records,profiles:[...group.values()]}
}
function run(){
 const pins=inputs(),p=peek.analyze(c);
 const alternatives=search.search(c),{results,ledger}=alternatives;
 assert.equal(results.visible,p.visible);
 const challenge=compare(),grid=transfer();
 for(const t of grid.profiles){
  const f=peek.planner(t.example);
  assert.equal(f.root(6).wins,t.feasible);assert.equal(f.root(0).wins,t.baseWins)
 }
 const recorded={pins,p,results,ledger,challenge,grid};
 if(process.argv.includes("--record"))fs.writeFileSync(path.join(__dirname,"signal-study.json"),JSON.stringify(recorded)+"\n",{flag:"wx"});
 else assert.deepEqual(recorded,JSON.parse(read("signal-study.json")));
 const {records,...show}=challenge;console.log(show,grid.records.length);
 console.table(grid.profiles.map(v=>[v.id,v.example.short,v.example.long,v.example.target,v.baseWins,v.wins,v.feasible,v.harm.length,v.miss[0]]))
}
run();
