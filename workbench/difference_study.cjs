// Only local synthetic development data. Never touch saved discovery archives.
"use strict";
const D=require("./flow-difference"),F=require("./flow-loop");
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const hash=x=>require("node:crypto").createHash("sha256").update(x).digest("hex");
const get=n=>fs.readFileSync(path.join(__dirname,n)),read=n=>JSON.parse(get(n));
const put=(name,v)=>fs.writeFileSync(path.join(__dirname,name),JSON.stringify(v,null,2)+"\n",{flag:"wx"});
const inputs=["tests/backup_problems.json","tests/long_problems.json","tests/hidden_changes.json"];
const sources=["DIFFERENCE-PLAN.md","difference_study.cjs","flow-difference.js","flow-loop.js","flow-kernel.js","action-policy.js",...inputs];
const pins=()=>Object.fromEntries(sources.map(n=>[n,hash(get(n))]));
const lock="difference-freeze.json",result="difference-study.json";
function report(){
 assert.deepEqual(pins(),read(lock));
 const rows=[];
 for(const [i,file] of inputs.entries()){
   const cases=read(file);
   assert.equal(cases.length,[8,8,6][i]);
   for(const [j,problem] of cases.entries()){
     const d=F.abstract(problem).d;
     const disguised={...problem,goal:"My boss is certain the last idea must win. I disagree.",unit:"u",
       actions:problem.actions.slice().reverse().map((a,k)=>({...a,name:"Operation "+k,give:a.give.slice().reverse()})),
       stocks:problem.stocks.map((a,k)=>({...a,name:"Quantity "+k}))};
     const result=D.search(d),other=F.abstract(disguised).d;
     assert.deepEqual(other,d);
     assert.deepEqual(result,D.search(other));
     const {records,...summary}=result;
     const signature=hash(JSON.stringify(records));
     const brief=x=>x?{s:x.s,distance:x.distance,number:x.good.length,word:records[x.selected].word}:null;
     rows.push({file,index:j,signature,...summary,start:summary.start.good.length,closest:brief(summary.closest),rare:brief(summary.rare)})
   }
 }
 return rows
}
if(require.main===module){
 if(process.argv.includes("--freeze"))put(lock,pins());
 else{
   const rows=report();
   if(process.argv.includes("--record"))put(result,rows);
   assert.deepEqual(read(result),rows);
   for(const [i,x] of rows.entries())console.log(i+1,x.programs,x.total,x.ordinary,x.additional,x.unique,x.uncovered,x.rare?.number??"-",x.hidden?.distance??"-");
 }
}
module.exports={report};
