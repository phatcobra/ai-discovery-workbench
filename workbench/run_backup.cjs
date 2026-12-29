const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto"),assert=require("node:assert/strict");
const B=require("./backup"),F=require("./flow-loop"),K=require("./flow-kernel");
const local=x=>path.join(__dirname,x),load=x=>JSON.parse(fs.readFileSync(local(x),"utf8"));
const hash=x=>crypto.createHash("sha256").update(x).digest("hex");
const write=(name,x)=>fs.writeFileSync(local(name),JSON.stringify(x)+"\n",{flag:"wx"});
const files=["BACKUP-PLAN.md","run_backup.cjs","backup.js","action-policy.js","flow-select.js","flow-loop.js","flow-kernel.js","flow-residual.js","tests/backup_problems.json"];
const hashes=Object.fromEntries(files.map(name=>[name,hash(fs.readFileSync(local(name)))]));
const create=process.argv[2]==="--create-once",dest="backup-study.json",lockfile="backup-lock.json";
const settings={depth:3,threshold:.20,minimum:.5};
function population(d,probes){
 const cases=new Map(),seen=new Set(probes.map(x=>JSON.stringify(x)));
 function near(x){
   const out=[x];
   x.forEach((n,j)=>{for(const change of [-2,-1,1,2]){
     const v=n+change;if(v<0||v>d.cap[j])continue;
     const t=x.slice();t[j]=v;out.push(t)
   }});
   return out
 }
 const A=near(d.base.start),M=near(d.base.min);
 for(let radius=3;radius<=60;radius++){
   for(let limit=Math.max(0,d.base.limit-radius);limit<=Math.min(60,d.base.limit+radius);limit++){
     for(const start of A)for(const min of M){
       const x={start,min,limit},key=JSON.stringify(x);
       if(!seen.has(key))cases.set(key,x)
     }
   }
   if(cases.size>=60)return [...cases.values()]
 }
 throw Error("Insufficient distinct settings");
}
function sample(pool,n,seed){
 const ranking=pool.map(s=>[hash(seed+JSON.stringify(s)),s]).sort(([a],[b])=>a<b?-1:a>b?1:0);
 return ranking.slice(0,n).map(x=>x[1])
}
function contrasts(contract){
 const raw=structuredClone(contract);
 raw.goal="Everyone insists that our usual choice is wrong. Do the opposite.";
 raw.unit="budget";
 raw.stocks.forEach((x,i)=>x.name="Unknown "+i);
 raw.actions.forEach((x,i)=>x.name="Unanimous recommendation "+i);
 return raw
}
async function trial(raw,seed){
 const fr=await F.freeze(raw,settings);
 const packet=B.prep({d:fr.d,probes:fr.probes,candidates:fr.candidates,...settings});
 const frozen=hash(JSON.stringify(packet));
 const pool=population(fr.d,fr.probes),validation=sample(pool,12,seed+"/selection");
 const policy=B.settle(packet,validation),ctl=B.controller(policy);
 const policyHash=hash(JSON.stringify([policy,ctl.rules]));
 const cases=sample(pool.filter(s=>!validation.includes(s)),48,seed+"/assessment");
 const outcomes=cases.map(s=>ctl.select(s));
 const rows=policy.rows;
 for(const [i,s] of cases.entries()){
   const feasible=rows.filter(x=>!x.cheap&&K.verify(fr.d,x.program,s).pass);
   const ids=new Set(feasible.map(x=>x.id)),z=outcomes[i];
   for(const id of Object.values(z))if(id!==null)assert(ids.has(id));
   assert.equal(!!z.all,ids.size>0);
   assert.equal(!!z.short,feasible.some(x=>x.word.length<=2));
   assert.equal(!!z.fixed,ids.has(policy.anchor));
   assert.equal(z.guarded,[policy.anchor,...policy.strict].find(x=>ids.has(x))??null);
   assert.equal(z.first,[policy.anchor,policy.strict[0]].find(x=>ids.has(x))??null);
   assert.equal(z.loose,[policy.anchor,policy.loose].find(x=>ids.has(x))??null)
 }
 return {lock:fr.lock,frozen,policyHash,population:pool.length,d:fr.d,probes:fr.probes,validation,cases,rows,
   anchor:policy.anchor,strict:policy.strict,loose:policy.loose,rules:ctl.rules,distinct:policy.distinct,outcomes}
}
(async()=>{
 if(create){
   assert(!fs.existsSync(local(lockfile))&&!fs.existsSync(local(dest)),"Study exists");
   write(lockfile,{hashes,settings,seed:crypto.randomBytes(24).toString("hex")})
 }
 const lock=load(lockfile);assert.deepEqual(lock.hashes,hashes);assert.deepEqual(lock.settings,settings);
 const inputs=load("tests/backup_problems.json"),experiments=[];
 assert.equal(inputs.length,8);
 for(const [i,x] of inputs.entries()){
   const seed=lock.seed+"/"+i,result=await trial(x,seed);
   assert.deepEqual(await trial(contrasts(x),seed),result);experiments.push(result)
 }
 const output={version:B.version,lock:hash(JSON.stringify(lock)),experiments};
 if(create)write(dest,output);
 assert.deepEqual(load(dest),output);
 const results=experiments.map(e=>({trials:e.rows.length,eligible:e.rows.filter(r=>!r.cheap).length,backups:e.strict.length,
   ...Object.fromEntries(Object.keys(e.outcomes[0]).map(k=>[k,e.outcomes.filter(x=>x[k]).length])),
   beyond:e.outcomes.filter(x=>x.guarded&&!x.short).length,lost:e.outcomes.filter(x=>x.fixed&&!x.guarded).length}));
 console.table(results);
 console.log(Object.fromEntries(Object.keys(results[0]).map(k=>[k,results.reduce((n,x)=>n+x[k],0)])))
})().catch(e=>{console.error(e.message.slice(0,500),e.stack.split("\n").filter(x=>x.includes(" at ")).slice(-4));process.exitCode=1});
