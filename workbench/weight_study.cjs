"use strict";
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const D=require("./weight-data"),W=require("./weight-blind");
const file=n=>path.resolve(__dirname,n),bytes=n=>fs.readFileSync(file(n));
const hash=b=>require("node:crypto").createHash("sha256").update(b).digest("hex");
function study(){
 const input=bytes("family-corrected.json");
 const digest=hash(input);
 assert.equal(digest,"432d4e72503d0738801b7e41e999553858fdafed634d21f33fec11f1354f05ec");
 const history=JSON.parse(input),data=D.lunch();
 const codes=new Map(data.rows.map(({id})=>[id,{raw:new Set(),software:new Set(),relay:false}]));
 const counts={model:0,edit:0,explore:0};
 for(const [m,t] of Object.entries(history.runs))for(const batch of t.stock)for(const {code,via} of batch.rows){
   assert(Object.hasOwn(counts,via));counts[via]++;
   const z=codes.get([...code].sort().join(""));
   if(z){
     if(via!=="model")z.software.add(m);
     else if(m==="relay")z.relay=true;
     else z.raw.add(m)
   }
 }
 assert.deepEqual(counts,{model:120,edit:915,explore:681});
 const attempts=Object.fromEntries(Array.from(codes,([id,row])=>[id,{raw:[...row.raw],software:[...row.software],relay:row.relay}]));
 const study=[],bounds=[24,24,24,110,6];
 for(let x=0;x<4;x++)for(let y=x+1;y<5;y++){
   const {rows,pairs,signs}=D.prepare(data,x,y);
   const marks=W.evaluate(pairs,signs,["",""]).rows;
   const limits=[x,y].map((index,j)=>{
     const max=Math.max(...pairs.map(p=>(Number(p[j])-bounds[index])*signs[j]));
     return Array.from({length:max+1},(_,n)=>bounds[index]+n*signs[j])
   });
   const corners=[];
   let feasible=0,rawMatch=0,oldMatch=0;
   for(const u of limits[0])for(const v of limits[1]){
     const ok=rows.filter(({pair:[a,b]})=>(+a-u)*signs[0]>=0&&(+b-v)*signs[1]>=0);
     if(!ok.length)continue;
     feasible++;
     if(ok.some(o=>attempts[o.id].raw.length))rawMatch++;
     if(ok.some(o=>{const q=attempts[o.id];return q.raw.length||q.software.length||q.relay}))oldMatch++;
     if(!ok.some(o=>marks[rows.indexOf(o)].supported))corners.push({limits:[u,v],codes:ok.map(o=>o.id)})
   }
   study.push({x,y,feasible,rawMatch,oldMatch,missed:corners,hidden:rows.filter((o,i)=>marks[i].hidden).map(o=>o.id)})
 }
 return {digest,counts,attempts,study}
}
if(require.main===module){
 const v=study();
 if(process.argv.includes("--record"))fs.writeFileSync(file("weight-study.json"),JSON.stringify(v,null,2)+"\n",{flag:"wx"});
 assert.deepEqual(v,JSON.parse(bytes("weight-study.json")));
 for(const a of v.study)console.log(a.x,a.y,a.feasible,a.rawMatch,a.oldMatch,a.missed.length,a.hidden)
}
module.exports={study};
