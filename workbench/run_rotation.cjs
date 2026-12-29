"use strict";
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict"),crypto=require("node:crypto");
const F=require("./family-engine"),S=require("./rotation-study");
const file=n=>path.join(__dirname,n);
const read=n=>fs.readFileSync(file(n));
const hash=n=>crypto.createHash("sha256").update(read(n)).digest("hex");
async function main(){
 const lock=JSON.parse(read("rotation-lock.json"));
 for(const [name,digest] of Object.entries(lock))assert.equal(hash(name),digest,name+" has changed");
 const data=JSON.parse(read("family-corrected.json"));
 const rechecked=await F.verify(data);
 const result={version:1,lock:hash("rotation-lock.json"),rechecked,...S.study(data,JSON.parse(read("tests/rotation_cases.json")))};
 const body=JSON.stringify(result)+"\n";
 if(process.argv.includes("--record"))fs.writeFileSync(file("rotation-results.json"),body,{flag:"wx"});
 assert(read("rotation-results.json").equals(Buffer.from(body)),"Unexpected rotation results.");
 console.log(rechecked,"replayed proposals,",result.reports.length,"schedules,",result.folds.length,"transfer checks.");
 for(const r of result.reports.filter(r=>r.k===2)){
   const s=r.solution;
   console.log(r.id,r.scope,s.numerator+"/"+s.denominator,"uniform",r.uniform.numerator+"/"+r.uniform.denominator,"rarity",r.rarity.optimal+"/"+r.rarity.all)
 }
 for(const f of result.folds)console.log(f.excluded,f.k,f.target.scenarios.length,f.scores&&Object.values(f.scores).map(s=>s.total+"/"+s.denominator).join(" "))
}
main().catch(e=>{console.error(e);process.exitCode=1});
