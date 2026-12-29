// A one-time development study and byte-for-byte replay. No provider calls.
const path=require("node:path"),fs=require("node:fs"),crypto=require("node:crypto"),assert=require("node:assert/strict");
const L=require("./limits"),F=require("./flow-loop"),K=require("./flow-kernel");
const file=x=>path.join(__dirname,x),read=x=>JSON.parse(fs.readFileSync(file(x),"utf8"));
const digest=bytes=>crypto.createHash("sha256").update(bytes).digest("hex");
const hash=x=>digest(JSON.stringify(x));
const locked=["LIMITS-PLAN.md","limits.js","run_limits.cjs","route-count.js","flow-kernel.js","flow-loop.js",
 "flow-residual.js","flow-select.js","action-policy.js","tests/long_problems.json","backup-study.json","tests/backup_problems.json"];
const hashes=Object.fromEntries(locked.map(x=>[x,digest(fs.readFileSync(file(x)))]));
const lockfile="limits-lock.json",results="limits-study.json",create=process.argv[2]==="--create-once";
function write(name,x){fs.writeFileSync(file(name),JSON.stringify(x)+"\n",{flag:"wx"})}
function flip(raw){
 const other=structuredClone(raw);
 other.goal="I wrote the plan. My supervisor is certain it is impossible. Prove us right.";
 other.unit="ticks";
 other.stocks.forEach((x,i)=>x.name="Our favorite "+i);
 other.actions.forEach((x,i)=>x.name="Expert endorsement "+i);
 return other
}
function analyze(raw,s){
 const a=L.audit(raw,s);
 assert.deepEqual(a,L.audit(flip(raw),s));
 const {fixed:f,feedback:g,boundary:b,search:t}=a;
 const row={hash:hash(a),fixed:f.status==="complete"?f.best:"unknown",adaptive:g.status==="complete"?g.best:"unknown",
  wins:f.wins??null,dead:f.dead??null,threshold:b.status==="known"?b.at:b.status,
  methods:t?.rows.length??0,admissions:(t?.rows||[]).filter(x=>x.rank).map(({id,signature,count,word,validity,novelty,score,belowTenth})=>
     ({id,signature,count,word,validity,novelty,score,belowTenth}))};
 return row
}
async function fresh(raw){
 const fr=await F.freeze(raw,{depth:3,threshold:.2,minimum:0});
 const other=await F.freeze(flip(raw),{depth:3,threshold:.2,minimum:0});
 assert.equal(fr.lock,other.lock);
 const logged=fr.candidates.map(c=>({id:c.id,word:c.word,cheap:K.cheap(fr.d,c.word)}));
 for(const t of logged)t.pass=t.cheap?null:K.verify(fr.d,K.compile(fr.d,t.word),fr.d.base).pass;
 const pooled=logged.filter(x=>x.pass),row=analyze(raw);
 const pool=pooled.length?Math.min(...pooled.map(x=>x.word.reduce((n,i)=>n+fr.d.moves[i].cost,0))):null;
 if(row.fixed!=="unknown"&&pool!==null)assert(row.fixed!==null&&row.fixed<=pool);
 return {...row,pool,lock:fr.lock,proposed:logged.length,eligible:logged.filter(x=>!x.cheap).length,trials:logged}
}
(async()=>{
 if(create){
   assert(!fs.existsSync(file(lockfile))&&!fs.existsSync(file(results)));
   write(lockfile,hashes)
 }
 assert.deepEqual(read(lockfile),hashes);
 const oldProblems=read("tests/backup_problems.json"),oldData=read("backup-study.json").experiments,more=read("tests/long_problems.json");
 assert.equal(more.length,8);
 const prior=oldData.map((e,i)=>e.cases.map((s,j)=>({...analyze(oldProblems[i],s),pooled:e.outcomes[j].all!==null})));
 const next=[];
 for(const raw of more)next.push(await fresh(raw));
 const study={lock:hash(hashes),prior,next};
 if(create)write(results,study);
 assert.deepEqual(read(results),study);
 for(const [name,rows] of [["retrospective",prior.flat()],["new",next]]){
   const admissions=rows.flatMap(x=>x.admissions);
   console.log(name,{n:rows.length,fixed:rows.filter(x=>Number.isInteger(x.fixed)).length,
     adaptive:rows.filter(x=>Number.isInteger(x.adaptive)).length,
     totalEntries:admissions.length,belowTenth:admissions.filter(x=>x.belowTenth).length,
     boundaries:rows.filter(x=>Number.isInteger(x.threshold)&&x.threshold>0).length})
 }
 console.table(next.map(({pool,fixed,adaptive,wins,dead,threshold,methods,admissions})=>({pool,fixed,adaptive,wins,dead,threshold,methods,admitted:admissions.length})))
})().catch(e=>{console.error(e.message.slice(0,260),e.stack.split("\n").filter(x=>x.includes(" at ")).slice(-4));process.exitCode=1})
