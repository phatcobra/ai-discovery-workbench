"use strict";
// Development replay only. Never send an archive or model response to a service.
const fs=require("node:fs"),crypto=require("node:crypto"),assert=require("node:assert/strict");
const R=require("./rule-set");
const digest=x=>crypto.createHash("sha256").update(x).digest("hex");
const read=(p,hash)=>{
 const bytes=fs.readFileSync(__dirname+"/"+p);assert.equal(digest(bytes),hash);return JSON.parse(bytes)
};
function source(key){
 if(key==="selector"){
   const a=read("selector-results.json","a19ce913cd6f7cd66c2b7101e98ba1384f0e1fd62d32637eaea605a0d722d793");
   return a.public.map(({x,y},i)=>({x,y,queries:a.planned[i].map(c=>c.x),search:a.models[i].base.search,
     evaluation:j=>({family:a.rows[i].family,truth:a.rows[i].labels[j],baselines:a.planned[i][j].choices})}))
 }
 const a=read("transfer-results.json","4db7b3681f40792af0b0c177c4af1b7b9f462d7b9c5c2c738e7306bc3881dcda");
 return a.remote.results.slice(1).map(p=>({x:p.x,y:p.y,queries:p.rows.map(r=>r[0]),search:p.models.search,
   evaluation:j=>({family:p.task.family,truth:p.rows[j][1],baselines:[p.rows[j][2][1],p.rows[j][2][0],...p.rows[j][2].slice(2)]})}))
}
function fit(x,y,queries,mode){
 assert.equal(x.length,24);assert.equal(queries.length,96);
 const task={goal:"Training observations",signals:x[0].map((_,i)=>"S"+i),actions:["A","B","C"],
   cases:x.map((row,i)=>({name:"Row "+i,values:row.map(String),outcomes:y[i].map(a=>a?"yes":"no")}))};
 const model=R.fit(task,{mode});
 const decisions=queries.map(q=>{
   const v=q.map(String);
   const exact=model.predict(v,{gaps:false,witness:false}),wide=model.predict(v,{witness:false});
   assert.ok(exact.choices.every(a=>wide.choices.includes(a)));
   return [exact.choices,wide.choices,wide.pick,wide.outside,wide.support]
 });
 return {summary:model.summary,decisions}
}
function original(tree,x,q,move=false){
 if(typeof tree==="number")return tree;
 const [j,t,left,right]=tree,lo=Number(t);
 const low=x.filter(v=>v[j]<=lo),high=x.filter(v=>v[j]>lo);
 assert.ok(low.length&&high.length);assert.equal(Math.max(...low.map(v=>v[j])),lo);
 const cut=move?(lo+Math.min(...high.map(v=>v[j])))/2:lo;
 return q[j]<=cut?original(left,low,q,move):original(right,high,q,move)
}
function metrics(){
 return {betterTraining:0,trainingWins:0,manyTrees:0,endpointDisputes:0,gapDisputes:0,moreChoices:0,
   cautious:0,correct:0,fallback:0,switches:0,gained:0,lost:0,noLocalWin:0,outside:0}
}
function study(key){
 const tasks=source(key);assert.equal(tasks.length,120);
 const models=["single","rank"];
 const proposals=tasks.map(({x,y,queries})=>models.map(mode=>fit(x,y,queries,mode)));
 const frozen=JSON.stringify(proposals),hash=digest(frozen);
 const results={hash,cases:0,feasible:0,baselines:[],midpoint:{changed:0,gained:0,lost:0},
   single:metrics(),rank:metrics(),expandedBetter:0,families:{}};
 for(const [i,t] of tasks.entries()){
   const [axis,rank]=proposals[i].map(v=>v.summary);
   assert.ok(axis.yes>=t.search.hits&&rank.yes>=axis.yes);
   results.expandedBetter+=rank.yes>axis.yes;
   const old=x=>original(t.search.tree,t.x,x);
   const mid=x=>original(t.search.tree,t.x,x,true);
   assert.deepEqual(t.x.map(old),t.x.map(mid));
   for(const [k,name] of models.entries()){
     const a=proposals[i][k].summary,table=results[name];
     table.betterTraining+=a.yes>t.search.hits;table.trainingWins+=a.yes;table.manyTrees+=a.count>1
   }
   for(const [j,q] of t.queries.entries()){
     const {truth,baselines,family}=t.evaluation(j);
     const group=results.families[family]??={n:0,greedy:0,single:0,rank:0};
     const success=a=>Number(a!==null&&truth[a]===true);
     const greedy=baselines[0],beam=baselines[1];
     assert.equal(beam,old(q));
     results.cases++;results.feasible+=truth.some(Boolean);group.n++;group.greedy+=success(greedy);
     baselines.forEach((a,k)=>{results.baselines[k]=(results.baselines[k]||0)+success(a)});
     const moved=mid(q),b=results.midpoint;
     b.changed+=beam!==moved;b.gained+=success(moved)>success(beam);b.lost+=success(moved)<success(beam);
     for(const [k,name] of models.entries()){
       const m=results[name],[first,all,pick,outside,support]=proposals[i][k].decisions[j];
       m.endpointDisputes+=first.length>1;m.gapDisputes+=all.length>1;
       m.moreChoices+=all.length>first.length;
       if(all.length===1&&outside.length)m.outside++;
       if(all.length===1&&!outside.length&&!support[0][0])m.noLocalWin++;
       const chosen=pick??greedy;
       m.cautious+=pick!==null;m.correct+=success(pick);m.fallback+=success(chosen);
       m.switches+=chosen!==greedy;m.gained+=success(chosen)>success(greedy);m.lost+=success(chosen)<success(greedy);
       group[name]+=success(chosen)
     }
   }
 }
 assert.equal(digest(JSON.stringify(proposals)),hash);
 assert.deepEqual(results.baselines,key==="selector"?[6206,6218,6401,6560]:[6161,6142,6120,5901,5311]);
 for(const m of models.map(k=>results[k])){
   assert.equal(m.cautious+m.gapDisputes+m.outside+m.noLocalWin,results.cases);
   assert.equal(m.fallback,results.baselines[0]+m.gained-m.lost)
 }
 return results
}
// Allow timing the same verification jobs without running a second replay on import.
module.exports={source,fit};
if(require.main===module){
const results={version:1,method:digest(fs.readFileSync(__dirname+"/rule-set.js")),
 plan:digest(fs.readFileSync(__dirname+"/RULE-SET-PLAN.md")),selector:study("selector"),transfer:study("transfer")};
const raw=JSON.stringify(results,null,2)+"\n",dest=__dirname+"/rule-replay.json";
if(process.argv.includes("--record"))fs.writeFileSync(dest,raw,{flag:"wx"});
assert.equal(fs.readFileSync(dest,"utf8"),raw);
console.log(digest(raw));console.log(raw);
}
