// Offline report. Preserve the original scores and label each search separately.
"use strict";
const records=require("./five-slot-records.json"),original=require("./probe-format");
const engine=require("./probe-repair"),crypto=require("node:crypto");
const fs=require("node:fs"),path=require("node:path");
function digest(name){
  const s=fs.readFileSync(path.join(__dirname,name),"utf8").replace(/\r\n?/g,"\n");
  return crypto.createHash("sha256").update(s).digest("hex")
}
async function report(){
  const rows=[];
  for(const [id,raw] of Object.entries(records)){
    const doc=await original.restore(raw);
    for(const arm of ["ordinary","prompted"])for(const radius of [1,2]){
      const x=engine.fromRecord(doc,arm,radius);
      const alternate=engine.spread(id,x.checked);
      const pack=r=>({kept:r.items.map(y=>y.path),covered:r.covered,missing:r.missing,families:r.families,patterns:r.patterns});
      rows.push({id,arm,radius,originalRecord:doc.hash,originalComparable:doc.results.comparable,
        supplied:x.control,seeds:x.slots,withSuppliedStart:pack(x.original),checked:x.checked,feasible:x.pool.length,
        first:pack(x.first),selected:pack(x.best),spread:{checked:alternate.checked,
          feasible:alternate.pool.length,selected:pack(alternate.best)}})
    }
  }
  return {source:"Post-hoc software search using saved synthetic development replies. No new model calls.",
    hashes:Object.fromEntries(["probe-fixed.js","probe-repair.js","five-slot-records.json","offline_search.cjs"].map(n=>[n,digest(n)])),
    rows}
}
report().then(r=>console.log(JSON.stringify(r,null,2))).catch(e=>{console.error(e.message);process.exitCode=1});
