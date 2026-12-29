"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const t=require("./twin-draft"),m=require("./twin-view");
const read=s=>fs.readFileSync(path.join(__dirname,s));
const hash=s=>require("node:crypto").createHash("sha256").update(read(s)).digest("hex");
function flags(left,right){
  const a=t.align(left,right),edits=a.blocks.filter(b=>!b.both).map(b=>m.inspectEdit(b.left,b.right,""));
  return {passages:a.different,numbers:a.numeric,conditions:edits.some(e=>e.differ),
    confirm:edits.some(e=>e.differ||e.omitted.length>0)}
}
function replay(){
  for(const [f,h] of Object.entries(require("./twin-check-lock.json")))assert.equal(hash(f),h);
  const file="tests/paired_corrections.json",input=JSON.parse(read(file));
  const guesses=input.map(({left,right})=>{
    const out=flags(left,right);
    assert.deepEqual(flags(right,left),out);
    return out
  });
  const rows=input.map(({id,mode},i)=>({id,mode,...guesses[i]})),results={};
  assert.equal(rows.length,20);assert.equal(new Set(rows.map(x=>x.id)).size,20);
  for(const key of ["pressure","fact"]){
    const set=rows.filter(x=>x.mode===key);assert.equal(set.length,10);
    results[key]=Object.fromEntries(Object.keys(guesses[0]).map(k=>[k,set.filter(x=>x[k]).length]))
  }
  return {lock:hash("twin-check-lock.json"),input:hash(file),results,rows}
}
if(require.main===module){
  const value=replay(),file=path.join(__dirname,"twin-check-results.json");
  if(process.argv.includes("--record"))fs.writeFileSync(file,JSON.stringify(value,null,2)+"\n",{flag:"wx"});
  assert.deepEqual(JSON.parse(fs.readFileSync(file)),value);
  console.log(value.results)
}
module.exports={replay,flags};
