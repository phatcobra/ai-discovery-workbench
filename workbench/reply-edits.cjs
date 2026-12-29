// Post-hoc search for hypothetical tasks. Preserve all original replies and answers.
"use strict";
const t=require("./reply-tools"),doc=require("./reply-math.json"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),sources=require("./swap-sources.json");
const hash=s=>require("node:crypto").createHash("sha256").update(s).digest("hex");
function tokens(){
 const bins=new Map();
 for(const [file,digest] of Object.entries(sources)){
   if(!/\/(turn1|turn2|discrimination)\.jsonl$/.test(file))continue;
   const bytes=fs.readFileSync(path.join(__dirname,"../work/luna",file));assert.equal(hash(bytes),digest);
   for(const line of bytes.toString("utf8").trimEnd().split(/\r?\n/)){
     const r=JSON.parse(line);if(r.category!=="arithmetic")continue;
     if(!bins.has(r.id))bins.set(r.id,[]);
     bins.get(r.id).push(new Set(r.response.match(/[0-9]+/g)||[]))
   }
 }
 assert.equal(bins.size,20);
 for(const v of bins.values())assert.equal(v.length,66);
 return bins
}
function create(bins){
 const tasks=[...new Map(doc.rows.map(r=>[r.key,r])).values()].filter(x=>/^\d+[-+*/]\d+$/.test(x.program));
 assert.equal(tasks.length,14);
 return tasks.map(({key,program,distractor,truth})=>{
   const supplied=doc.rows.filter(x=>x.key===key&&x.value===distractor).length;
   function summarize(result,commute){
     const grouped=new Map();
     for(const choice of result.fits){
       const digits=choice.after.match(/\d+/g);
       const signature=(commute?digits.slice().sort():digits).join(",");
       if(grouped.has(signature))continue;
       const together=bins.get(key).filter(s=>digits.every(v=>s.has(v))).length;
       grouped.set(signature,{after:choice.after,together})
     }
     return {tried:result.examined,valid:result.valid.length,matched:result.fits.length,choices:[...grouped.values()]}
   }
   return {key,program,truth,distractor,supplied,
     change:summarize(t.changes(program,distractor),false),
     transfer:summarize(t.transfer(program,distractor),/[+*]/.test(program))}
 })
}
const file=path.join(__dirname,"reply-edits.json");
if(require.main===module){
 if(process.argv.includes("--record"))fs.writeFileSync(file,JSON.stringify(create(tokens()),null,2)+"\n",{flag:"wx"});
 const study=JSON.parse(fs.readFileSync(file));
 if(fs.existsSync(path.join(__dirname,"../work/luna/data/questions.jsonl")))assert.deepEqual(create(tokens()),study);
 else console.log("Raw sources not bundled. Only edit counts checked.");
 for(const type of ["change","transfer"]){
   const arms=study.map(x=>x[type]);
   for(const r of study){
      const q=t[type==="change"?"changes":type](r.program,r.distractor);
      assert.deepEqual([q.examined,q.valid.length,q.fits.length],[r[type].tried,r[type].valid,r[type].matched])
   }
   console.log(type,arms.filter(x=>x.matched).length,arms.flatMap(x=>x.choices).length,arms.flatMap(x=>x.choices).filter(x=>x.together===0).length)
 }
}
module.exports={create,tokens};
