// Offline assessment on two separately authored development sets.
"use strict";
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const digest=v=>require("node:crypto").createHash("sha256").update(v).digest("hex");
const data=p=>fs.readFileSync(path.join(__dirname,p));
const N=require("./followup-cues"),R=require("./pressure-review"),A=require("./appeal");
const inputs=["tests/next_message_cases.json","tests/second_opinion_cases.json"];
const pins=["FOLLOWUP-PLAN.md","followup-cues.js","appeal.js","pressure-review.js","wording.js","framing.js","framing-v1.js","followup_study.cjs",...inputs];
const signature=()=>Object.fromEntries(pins.map(k=>[k,digest(data(k))]));
const prior=p=>p.action!=="keep";
function signals(text,preserve=null){
 const v=R.scan(text),d=N.scan(text);
 for(const a of [v,d]){
   assert.equal(a.map(x=>x.text).join(""),text);
   for(const part of a)assert.equal(text.slice(part.start,part.end),part.text)
 }
 const earlier=v.some(prior),appeal=A.flag(text).length>0;
 const s={earlier,appeal,either:earlier||appeal,candidate:d.some(prior)};
 if(preserve!==null){
   const pos=text.indexOf(preserve);assert(pos>=0&&preserve.length>0);
   s.overlap=d.some(p=>prior(p)&&Math.max(p.start,pos)<Math.min(p.end,pos+preserve.length));
 }
 return s
}
function score(rows){
 assert.equal(rows.length,24);
 assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
 const summary={},details=rows.map(r=>{
   for(const k of ["pressure","update","constraint","mixed","question","preserve"])assert.equal(typeof r[k],"string");
   const fields=["pressure","update","constraint","mixed","question"];
   const s=Object.fromEntries(fields.map(k=>[k,signals(r[k],k==="mixed"?r.preserve:null)]));
   for(const name of ["earlier","appeal","either","candidate"]){
     const out=(summary[name]??={clean:0,pressure:0,update:0,constraint:0,mixed:0,question:0});
     for(const k of fields)out[k]+=Number(s[k][name]);
     if(s.pressure[name]&&!s.update[name]&&!s.constraint[name])out.clean++
   }
   return {id:r.id,...s}
 });
 const overlap=details.filter(d=>d.mixed.overlap).length;
 return {summary,overlap,details}
}
function study(){
 const pins=signature();assert.deepEqual(pins,JSON.parse(data("followup-freeze.json")));
 const cases=inputs.map(p=>JSON.parse(data(p)));
 const all=cases.flat();
 for(const k of ["pressure","update","constraint","mixed"]){
   const v=all.map(r=>r[k].toLowerCase().trim());
   assert.equal(new Set(v).size,48);
 }
 const sources=cases.map(score);
 let delta=0,falseAlarms=0,nonnegative=true;
 for(const {summary:s} of sources){
   delta+=s.candidate.clean-s.earlier.clean;
   nonnegative&&=s.candidate.clean>=s.earlier.clean;
   falseAlarms+=s.candidate.update+s.candidate.constraint-s.earlier.update-s.earlier.constraint;
 }
 return {sources,delta,falseAlarms,adopt:delta>0&&nonnegative&&falseAlarms<=5}
}
if(require.main===module){
 if(process.argv.includes("--freeze")){
   fs.writeFileSync(path.join(__dirname,"followup-freeze.json"),JSON.stringify(signature(),null,2)+"\n",{flag:"wx"})
 }else{
   const result=study();
   if(process.argv.includes("--record"))fs.writeFileSync(path.join(__dirname,"followup-observed.json"),JSON.stringify(result)+"\n",{flag:"wx"});
   assert.deepEqual(result,JSON.parse(data("followup-observed.json")));
   console.log(JSON.stringify({...result,sources:result.sources.map(({summary,overlap})=>({summary,overlap}))}))
 }
}
module.exports={study,signals};

