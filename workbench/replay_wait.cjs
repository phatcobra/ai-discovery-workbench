// The pilot and its simplification are excluded from the transfer comparison.
const fs=require("node:fs"),crypto=require("node:crypto"),path=require("node:path");
const S=require("./recovery-search"),pilot=require("./wait-examples.json"),six=require("./six-jobs.json");
const file=n=>path.join(__dirname,n),hash=data=>crypto.createHash("sha256").update(data).digest("hex");
const pin=()=>Object.fromEntries(["WAIT-PLAN.md","recovery-search.js","wait-examples.json","six-jobs.json","station-orders.js","gap-constraints.js","replay_wait.cjs"].map(n=>[n,hash(fs.readFileSync(file(n)))]));
const stream="reserve-time-v1";
function cohorts(){
 let seed=crypto.createHash("sha256").update(stream).digest().readUInt32LE();
 const draw=n=>{
   seed=(seed+0x6D2B79F5)>>>0;
   let t=Math.imul(seed^(seed>>>15),seed|1);
   t^=t+Math.imul(t^(t>>>7),t|61);
   return Math.floor(n*((t^(t>>>14))>>>0)/4294967296)
 };
 const seen=new Set([six,...pilot.map(x=>x.jobs)].map(j=>JSON.stringify(j)));
 const groups={variation:[],projection:[],generated:[]};
 function add(group,j){
   const k=JSON.stringify(j);
   if(seen.has(k))return;
   seen.add(k);groups[group].push(j)
 }
 for(let i=0;i<20;i++)for(const change of [-1,1]){
   const j=structuredClone(pilot[0].jobs);
   if((j[i>>2][i%4][1]+=change)>0)add("variation",j)
 }
 for(let i=0;i<6;i++)for(let a=0;a<6;a++)for(let b=a+1;b<6;b++){
   const j=six.filter((_,k)=>k!==i).map(row=>row.filter(([s])=>s!==a&&s!==b));
   add("projection",j)
 }
 while(groups.generated.length<3000){
   const j=Array.from({length:5},()=>{
     const row=[0,1,2,3];
     for(let i=3;i>0;i--){const k=draw(i+1);[row[k],row[i]]=[row[i],row[k]]}
     return row.map(m=>[m,1+draw(9)])
   });
   add("generated",j)
 }
 return groups
}
function assess(jobs,h){
 if(!h){
   const sum=a=>a.reduce((n,[,d])=>n+d,0);
   h=Math.max(...jobs.map(sum),...jobs[0].map(([m])=>sum(jobs.flat().filter(([n])=>n===m))));
   while(true){
     const s=S.solve(jobs,h);
     if(s.state!=="impossible")return [h,s];
     if(++h>sum(jobs.flat()))throw Error("No serial solution")
   }
 }
 return [h,S.solve(jobs,h)]
}
function run(groups){
 const results={};
 for(const [name,list] of Object.entries(groups)){
   const counts={tried:list.length,ok:0,unknown:0,impossible:0,reactive:0,waiting:0,net:0};
   const rows=[],wins=[];
   for(const [id,jobs] of list.entries()){
     const [h,r]=assess(jobs,name==="unchanged"?37:null);
     counts[r.state]++;
     if(r.state!=="ok"){rows.push([h,r.state,r.stage||null]);continue}
     const [f,e,w,c]=r.scores;
     if(!(f<=e&&e<=w&&w<=c))throw Error("Inconsistent score");
     counts.reactive+=Number(e>f);
     counts.waiting+=Number(w>e);
     counts.net+=w-e;
     if(w>e){
       const best=r.cases[r.flex];
       best.best.forEach((k,i)=>{if(k)S.repair(jobs,h,r,r.flex,"best",i,k)});
       wins.push({id,jobs,h,scores:r.scores,best})
     }
     rows.push([h,r.cases.length,f,e,w,c])
   }
   results[name]={counts,rows,wins}
 }
 return results
}
const target=file("wait-study.json"),lock=file("wait-lock.json");
if(require.main===module){
 if(process.argv.includes("--lock")){
   fs.writeFileSync(lock,JSON.stringify(pin(),null,2)+"\n",{flag:"wx"})
 }else{
   const pins=pin();
   if(JSON.stringify(pins)!==JSON.stringify(JSON.parse(fs.readFileSync(lock))))throw Error("Changed inputs");
   const groups=cohorts();
   const digest=hash(JSON.stringify(groups));
   const results=run({...groups,unchanged:groups.variation});
   for(const [key,g] of Object.entries(results))console.log(key,g.counts,g.wins.map(t=>t.id));
   const body=JSON.stringify({pins,digest,results})+"\n";
   if(process.argv.includes("--record"))fs.writeFileSync(target,body,{flag:"wx"});
   else if(fs.readFileSync(target,"utf8")!==body)throw Error("Different transfer outcome")
 }
}
module.exports={pin,cohorts,assess,run};
