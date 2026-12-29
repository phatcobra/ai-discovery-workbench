"use strict";
const old=require("./flow-loop"),current=require("./flow-current"),K=require("./flow-kernel");
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const data=require("./tests/backup_problems.json"),study=require("./backup-study.json");
const digest=f=>require("node:crypto").createHash("sha256").update(fs.readFileSync(path.join(__dirname,f))).digest("hex");
const names=["TIE-PLAN.md","tests/backup_problems.json","backup-study.json","flow-loop.js","flow-current.js","flow-orders.js","flow-superset.js","flow-kernel.js","flow-select.js","action-policy.js","flow-residual.js","tie_study.cjs"];
const projection=r=>r.rows.map(({word,signature,vector,validation,cheap,validity,pass})=>[word,signature,vector,validation,cheap,validity,pass]);
async function trial(i,val,minimum){
 const fixture=study.experiments[i],cfg={depth:3,threshold:.2,minimum};
 const runs=[];
 for(const F of [old,current]){
   const fr=await F.freeze(data[i],cfg);
   assert.deepEqual(fr.d,fixture.d);
   const r=(await F.finish(fr,val)).rounds[0];
   const picks=r.rows.filter(a=>a.rank).sort((a,b)=>a.rank-b.rank);
   const hits=fixture.cases.map(c=>picks.map(a=>K.verify(r.d,a.program,c).pass));
   runs.push({r,picks,hits})
 }
 const [a,b]=runs;
 assert.deepEqual(projection(a.r),projection(b.r));
 const result={admitted:a.picks.length>0,changed:a.picks[0]?.id!==b.picks[0]?.id,
    prior:a.picks.map(v=>v.id),current:b.picks.map(v=>v.id)};
 assert.equal(result.admitted,b.picks.length>0);
 if(result.changed){
   assert.equal(b.picks[0].tie.replaced,true);
   assert.equal(b.picks[0].tie.comparison,a.picks[0].id);
   result.gain=b.picks[0].tie.proof.onlyFirst
 }
 for(const [k,ok] of [["first",hs=>!!hs[0]],["archive",hs=>hs.some(Boolean)]]){
   const counts={was:0,now:0,gain:0,loss:0};
   fixture.cases.forEach((c,j)=>{
     const before=ok(a.hits[j]),after=ok(b.hits[j]);
     counts.was+=+before;counts.now+=+after;
     if(after&&!before)counts.gain++;if(before&&!after)counts.loss++
   });
   result[k]=counts
 }
 return result
}
async function studyAll(){
 const groups={};
 for(const mode of ["single","together"]){
   const rows=[];
   for(const [i,x] of study.experiments.entries()){
     const draws=mode==="single"?x.validation.map(v=>[v]):[x.validation];
     for(const [j,vals] of draws.entries())rows.push({task:i+1,draw:j+1,...await trial(i,vals,mode==="single"?1:0)})
   }
   const totals={runs:rows.length,withPick:rows.filter(r=>r.admitted).length,changes:rows.filter(r=>r.changed).length};
   for(const k of ["first","archive"])totals[k]=Object.fromEntries(Object.keys(rows[0][k]).map(col=>[col,rows.reduce((a,b)=>a+b[k][col],0)]));
   groups[mode]={totals,rows}
 }
 return {hashes:Object.fromEntries(names.map(n=>[n,digest(n)])),groups}
}
if(require.main===module)studyAll().then(out=>{
 const file=path.join(__dirname,"tie-results.json");
 if(process.argv.includes("--record"))fs.writeFileSync(file,JSON.stringify(out,null,2)+"\n",{flag:"wx"});
 assert.deepEqual(out,JSON.parse(fs.readFileSync(file)));
 for(const [k,g] of Object.entries(out.groups)){
   console.log(k,g.totals);console.log(g.rows.filter(r=>r.changed||r.archive.loss).map(r=>[r.task,r.draw,r.prior,r.current,r.gain,r.archive]))
 }
}).catch(e=>{console.error(e);process.exitCode=1});
