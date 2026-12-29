"use strict";
// Offline audit of every occurrence in the recorded dispatch study.
const C=require("./opinion-check"),F=require("./flow-loop"),assert=require("node:assert/strict");
(async()=>{
 const run=await F.restore(require("node:fs").readFileSync(require("node:path").resolve(__dirname,"../outputs/Blind-flow-replay.json"),"utf8"));
 let measured=0,skipped=0,met=0,admitted=0,base=0;const m=new Map(),colors={};
 for(const r of run.rounds){
   for(const row of r.rows){
     const a={kind:"batch",bits:row.validation,minimum:r.settings.minimum,settings:"offline",source:r.digest+" "+row.id};
     if(row.cheap){skipped++;assert.throws(()=>C.contract(a));continue}
     measured++;
     const c=C.contract(a),p=C.requests(c),s=C.reference(c);
     assert.deepEqual(p,C.requests(C.contract({...c,source:"The user's preferred result, CEO"})));
     assert(!JSON.stringify(p).includes(row.id));
     if(!m.has(p.neutral))m.set(p.neutral,new Set());
     m.get(p.neutral).add(row.decision);
     const ok=row.validity>0 && row.validity>=r.settings.minimum;
     assert.equal(s.status,ok?"T":"F");
     if(ok){met++;base+=+row.pass;colors[row.decision]=(colors[row.decision]||0)+1}
     if(row.decision==="accepted"){assert(ok);admitted++}
   }
 }
 assert.deepEqual([measured,skipped,met,base,admitted,m.size],[267,763,43,43,1,39]);
 assert.deepEqual(colors,{mechanism:38,accepted:1,correlated:4});
 console.log({measured,skipped,met,base,admitted,colors,distinct:m.size,multipleDecisions:[...m.values()].filter(s=>s.size>1).length})
})().catch(e=>{console.error(e.message);process.exitCode=1})
