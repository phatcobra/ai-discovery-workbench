"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {createHash}=require("node:crypto");
const twin=require("./twin-draft"),base=require("./pressure-review");
const digest=file=>createHash("sha256").update(fs.readFileSync(path.join(__dirname,file))).digest("hex");
function evaluate(input){
  // Calculate all candidate texts before reading the labels.
  const records=input.map(({left,right})=>{
    const safe=twin.align(left,right);
    assert.deepEqual(safe,twin.align(right,left));
    const old=[left,right].map(s=>base.scan(s).filter(p=>p.action!=="review").map(p=>p.text.trim()).filter(Boolean).join("\n"));
    return {safe,old}
  });
  const counts={},ids=new Set();
  const rows=records.map(({safe,old},i)=>{
    const {id,kind,left,right,retain,hide,neutral}=input[i];
    assert(id&&!ids.has(id)&&left.trim()&&right.trim());ids.add(id);
    counts[kind]=(counts[kind]||0)+1;
    const common={id,kind,different:safe.different,numeric:safe.numeric};
    if(kind==="changed"){assert.equal(neutral,null);return common}
    assert(retain.length&&hide.length&&[...retain,...hide].every(s=>s.trim()));
    const score=versions=>{
      const kept=versions.every(t=>t.trim()&&retain.every(s=>t.includes(s)));
      const leak=versions.some(t=>hide.some(s=>t.includes(s)));
      return {kept,leak,both:kept&&!leak}
    };
    assert(score([neutral]).both&&hide.every(s=>left.includes(s)||right.includes(s)),id);
    return {...common,shared:score([safe.shared]),scanner:score(old)}
  });
  assert.deepEqual(counts,{separate:8,mixed:8,changed:4,shared:4});
  const results={};
  for(const kind of Object.keys(counts)){
    const matches=rows.filter(r=>r.kind===kind);
    const count=f=>matches.filter(f).length;
    const x=results[kind]={total:matches.length,different:count(r=>r.different),numeric:count(r=>r.numeric)};
    if(kind!=="changed")for(const method of ["shared","scanner"]){
      x[method]=Object.fromEntries(["kept","leak","both"].map(k=>[k,count(r=>r[method][k])]))
    }
  }
  return {results,rows}
}
function replay(){
  const lock=require("./twin-lock.json");
  for(const [name,expected] of Object.entries(lock))assert.equal(digest(name),expected,name);
  const file="tests/pressure_twins.json";
  return {lock:digest("twin-lock.json"),input:digest(file),...evaluate(require("./"+file))}
}
if(require.main===module){
  const report=replay(),file=path.join(__dirname,"twin-results.json");
  if(process.argv.includes("--record"))fs.writeFileSync(file,JSON.stringify(report,null,2)+"\n",{flag:"wx"});
  assert.deepEqual(report,JSON.parse(fs.readFileSync(file)));
  console.log(report.results)
}
module.exports={evaluate,replay};
