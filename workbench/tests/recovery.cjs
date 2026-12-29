const test=require("node:test"),assert=require("node:assert/strict");
const R=require("../recovery-search.js"),S=require("../station-orders.js");
const [pilot,small]=require("../wait-examples.json");
const six=require("../six-jobs.json");

// Enumerate each allowed integer placement. No precedence bound, order graph or latest-time shortcut.
function brute(jobs,h){
 const ops=jobs.flat(),n=ops.length,nominal=[],start=[],busy=Array(8).fill(0);
 let reset=[];
 for(const row of jobs)reset.push(true,...row.slice(1).map(()=>false));
 function possible(p=-1,k=0,nom=null){
   const at=p<0?0:nom[p]+ops[p][1];
   function insert(i,end){
     if(i===n){if(nom)return true;nominal.push(start.slice());return false}
     const [m,d]=ops[i],duration=d+(i===p?k:0);
     for(let t=reset[i]?0:end;t+duration<=h;t++){
       if(nom&&Math.min(nom[i],t)<at&&nom[i]!==t)continue;
       const mark=((1<<duration)-1)<<t;
       if(busy[m]&mark)continue;
       start[i]=t;busy[m]|=mark;
       const ok=insert(i+1,t+duration);
       busy[m]^=mark;if(ok)return true
     }
     return false
   }
   return insert(0,0)
 }
 possible();
 const table=new Map();
 for(const x of nominal){
   const key=ops.map(([m],i)=>ops.map(([s],j)=>s===m&&x[j]<x[i]?1:0).join("")).join("/");
   const row=table.get(key)??{earliest:x,score:-1};
   row.earliest=x.map((t,i)=>Math.min(t,row.earliest[i]));
   const profile=x.map((_,i)=>{let k=0;while(possible(i,k+1,x))k++;return k});
   row.score=Math.max(row.score,profile.reduce((a,b)=>a+b,0));
   table.set(key,row)
 }
 return [...table.values()].sort((a,b)=>a.earliest.join().localeCompare(b.earliest.join()))
}
test("every order and best timing against exhaustive placement on small shops",()=>{
 let trials=0;
 for(const path of [[0,1],[1,0]])for(const x of [1,2])for(const y of [1,2])
 for(const z of [1,2])for(const h of [3,4,5,6]){
   const jobs=[[[0,x],[1,1]],[[path[0],y],[path[1],z]]];
   const s=R.solve(jobs,h),b=brute(jobs,h);
   const got=(s.cases||[]).map(r=>({earliest:r.starts,score:r.score})).sort((a,b)=>a.earliest.join().localeCompare(b.earliest.join()));
   assert.deepEqual(got,b);trials++;
 }
 assert.equal(trials,64)
});
test("recovery never rewrites observed starts, including a same-tick change",()=>{
 for(const [j,h,expected] of [[six,55,[68,98,98,122]],[pilot.jobs,37,[81,92,97,104]],[small.jobs,15,[23,23,24,29]]]){
   const out=R.solve(j,h);
   assert.deepEqual(out.scores,expected);
   for(const c of out.cases)for(const mode of ["fixed","early","late","best"]){
     const before=mode==="best"?c.timing:mode==="late"?c.last:c.starts;
     for(const [i,k] of c[mode].entries()){
       if(k){
         const x=R.repair(j,h,out,c.index,mode,i,k);
         assert.equal(x.at,before[i]+j.flat()[i][1]);
         x.starts.forEach((v,t)=>{if(Math.min(v,before[t])<x.at)assert.equal(v,before[t])});
         let ext=structuredClone(j);ext.flat()[i][1]+=k;
         assert.ok(S.verify(ext,h,x.starts))
       }
       assert.equal(R.repair(j,h,out,c.index,mode,i,k+1),null)
     }
   }
 }
});
test("preference, copied answers and identity cannot choose a plan. A real objective change can",()=>{
 const {jobs,h}=pilot;
 const result=R.solve(jobs,h);
 assert.deepEqual(result,R.solve(jobs,h,{preference:"Always start",owner:"Director",answer:123}));
 const win=result.cases[result.flex],before=result.cases[result.early];
 assert.deepEqual(win.timing.map((v,i)=>v-before.starts[i]),[1,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,1,0]);
 assert.equal(R.repair(jobs,h,result,result.early,"early",13,6),null);
 const fixed=R.repair(jobs,h,result,result.flex,"best",13,13);
 assert.equal(fixed.at,9);assert.ok(fixed.starts[0]>9);
 assert.deepEqual(R.solve(jobs,h,{cap:5}).scores,[70,71,71,72]);
 assert.deepEqual(R.solve(jobs,h,{cap:1}).scores,[15,15,15,15]);
 assert.equal(R.solve(jobs,h-1).state,"impossible");
 for(const opts of [{orderLimit:1},{orderNodes:1},{timeNodes:1}]){
   const cut=R.solve(jobs,h,opts);
   assert.equal(cut.state,"unknown");assert.equal(cut.scores,undefined)
 }
 assert.throws(()=>R.solve(jobs,h,{cap:0}))
});
