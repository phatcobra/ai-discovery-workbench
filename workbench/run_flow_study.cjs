// Run without arguments to verify existing files. Create only once in a new destination.
const path=require("node:path"),fs=require("node:fs"),crypto=require("node:crypto"), assert=require("node:assert/strict");
const q=require("./flow-demo"),S=require("./flow-study"),F=require("./flow-loop");
const local=x=>path.join(__dirname,x);
const record=local("flow-study.json"),archive=local("../outputs/Blind-flow-replay.json"),plan=local("flow-study-lock.json");
const files=["FLOW-PLAN.md","flow-demo.json","action-policy.js","flow-loop.js","flow-kernel.js","flow-select.js","flow-residual.js","flow-study.js","run_flow_study.cjs"];
const digest=Object.fromEntries(files.map(x=>[x,crypto.createHash("sha256").update(fs.readFileSync(local(x))).digest("hex")]));
const write=(p,t)=>fs.writeFileSync(p,t,{flag:"wx"});
(async()=>{
 if(process.argv[2]==="--create-once"){
   assert(![plan,record,archive].some(x=>fs.existsSync(x)),"Study already recorded.");
   write(plan,JSON.stringify(digest,null,2)+"\n");
   const result=await S.study(q,(_,pool)=>Array.from({length:12},()=>pool.splice(crypto.randomInt(pool.length),1)[0]));
   write(record,JSON.stringify(result.record,null,2)+"\n");write(archive,F.save(result.run))
 }
 assert.deepEqual(JSON.parse(fs.readFileSync(plan,"utf8")),digest);
 const result=await S.replay(q,JSON.parse(fs.readFileSync(record,"utf8")));
 const full=await F.restore(fs.readFileSync(archive,"utf8"));
 assert.equal(F.save(full),F.save(result.run));
 for(const r of full.rounds){
   console.log(r.lock,r.rows.length,r.rows.filter(x=>!x.cheap).length,r.rows.filter(x=>x.pass).length,r.grid.length,
     r.rows.reduce((m,x)=>(m[x.decision]=(m[x.decision]||0)+1,m),{}),
     r.rows.filter(x=>x.rank).map(x=>[x.id,x.word.map(i=>r.map[i]),x.validity,x.novelty,x.score,x.sources]))
 }
 console.log(result.record.population,JSON.stringify(result.record.audit))
})().catch(e=>{console.error(e);process.exitCode=1});
