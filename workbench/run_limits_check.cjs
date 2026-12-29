const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto"),assert=require("node:assert/strict");
const L=require("./limits"),C=require("./limits-check");
const file=f=>path.join(__dirname,f),read=f=>JSON.parse(fs.readFileSync(file(f),"utf8"));
const digest=x=>crypto.createHash("sha256").update(x).digest("hex");
const hashes=Object.fromEntries(["RECHECK-LIMITS.md","run_limits_check.cjs","limits-check.js","limits-study.json","limits-lock.json"].map(f=>[f,digest(fs.readFileSync(file(f)))]));
const lock="recheck-limits-lock.json",results="limits-check.json";
const create=process.argv[2]==="--create-once";
const write=(name,x)=>fs.writeFileSync(file(name),JSON.stringify(x)+"\n",{flag:"wx"});
if(create){assert(!fs.existsSync(file(results)));write(lock,hashes)}
assert.deepEqual(read(lock),hashes);
const frozen=read("limits-study.json"),P=read("tests/backup_problems.json"),E=read("backup-study.json").experiments;
const rows=[],policies=[],extra=[];
function verify(raw,s,r){
 const a=L.audit(raw,s);
 assert.equal(digest(JSON.stringify(a)),r.hash);
 return a
}
for(const [i,e] of E.entries()){
 const audits=e.cases.map((s,j)=>verify(P[i],s,frozen.prior[i][j]));
 const history=[e.d.base,...e.cases,...e.probes,...e.validation,...audits.flatMap(a=>a.search?[...a.search.probes,...a.search.validation]:[])];
 policies.push(audits.map(a=>a.feedback.fast));
 for(const [j,a] of audits.entries()){
   if(a.boundary.extra>0)extra.push({i,j,cost:a.boundary.at,plan:a.boundary.fast});
   if(!a.search?.rows.some(x=>x.rank))continue;
   const follow=C.compare(a,history);
   rows.push({i,j,follow,selection:a.search})
 }
}
const next=read("tests/long_problems.json").map((x,i)=>verify(x,undefined,frozen.next[i]));
const output={rows,policies,extra,next};
if(create)write(results,output);
assert.deepEqual(read(results),output);
const all=rows.flatMap(({i,j,follow,selection})=>follow.rows.slice(1).map(x=>({
  task:i+1,case:j+1,id:x.id,shareBelowTenth:selection.rows.find(v=>v.id===x.id).belowTenth,
  n:x.vector.length,pass:x.wins,gained:x.gains,lost:x.losses,status:x.status})));
console.log("of",all.length,all.reduce((m,x)=>(m[x.status]=(m[x.status]||0)+1,m),{}));
console.log(all.filter(x=>x.shareBelowTenth||x.status==="passed"));
console.log(digest(fs.readFileSync(file(results))));
