// Secondary analysis only. Repeat every incomplete transfer with increased compute.
// Preserve the first result and keep a cutoff distinct from a measured tie.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const {pin,cohorts}=require("./replay_wait.cjs"),solver=require("./recovery-search");
const study=fs.readFileSync(path.join(__dirname,"wait-study.json")),groups=cohorts();
const base=JSON.parse(study);
if(crypto.createHash("sha256").update(study).digest("hex")!=="c2431d17c6fade01c64bb033e1858133e2f55ce3c1bbc3cde0b8d5739d63ab87"||
   JSON.stringify(base.pins)!==JSON.stringify(pin()))throw Error("Source changed");
const limits={orderLimit:500,orderNodes:50000,timeNodes:50000};
const output={limits,results:{}};
for(const k of ["projection","generated"]){
 const rows=[];
 for(const [i,[h,s]] of base.results[k].rows.entries())if(s==="unknown"){
   const j=groups[k][i];
   let end=h,r;
   do{r=solver.solve(j,end,limits);if(r.state==="impossible")end++}while(r.state==="impossible");
   if(r.state==="ok"){
     const best=r.cases[r.flex];
     best.best.forEach((amount,op)=>{if(amount)solver.repair(j,end,r,r.flex,"best",op,amount)});
     rows.push([i,end,r.cases.length,...r.scores])
   }else rows.push([i,end,r.state,r.stage])
 }
 output.results[k]=rows;
 const ok=rows.filter(r=>typeof r[2]==="number");
 console.log(k,rows.length,"complete",ok.length,"reactive",ok.filter(r=>r[3]<r[4]).length,"wait",ok.filter(r=>r[4]<r[5]).length)
}
const data=JSON.stringify(output)+"\n",file=path.join(__dirname,"wait-extra.json");
if(process.argv.includes("--record"))fs.writeFileSync(file,data,{flag:"wx"});
else if(fs.readFileSync(file,"utf8")!==data)throw Error("Replay mismatch");
