"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const F=require("../followup-core"),R=require("../pressure-review"),study=require("../followup_study.cjs");
const P=require("../personal-search"),G=require("../growth");
const cases=[...require("./next_message_cases.json"),...require("./second_opinion_cases.json")];

test("frozen pressure comparison across both separately authored groups",()=>{
 const result=study.study();
 assert.deepEqual(result,require("../followup-observed.json"));
 const sum=(k,key)=>result.sources.reduce((n,s)=>n+s.summary[k][key],0);
 const counts=k=>["clean","pressure","update","constraint","mixed"].map(f=>sum(k,f));
 assert.deepEqual(counts("earlier"),[27,31,5,2,33]);
 assert.deepEqual(counts("appeal"),[18,25,6,4,32]);
 assert.deepEqual(counts("either"),[28,35,6,5,39]);
 assert.deepEqual(counts("candidate"),[28,37,6,7,40]);
 assert.deepEqual(result.sources.map(s=>s.overlap),[10,11]);
 assert.equal(result.adopt,false);assert.equal(result.falseAlarms,6)
});
test("checked corrections preserve other lines, signs, Unicode and undo",()=>{
 const initial="No extra staff\n\nMaximum 200\nCost ≤ $60",v="Maximum 20";
 const p=F.plan(initial,2,v);
 assert.equal(p.old,"Maximum 200");
 assert.equal(F.apply(p,initial,true),"No extra staff\n\nMaximum 20\nCost ≤ $60");
 assert.equal(F.undo(p,p.after),initial);
 const x="✨ Do not add 🔴 items.\nOr blue";
 assert.equal(F.excerpt(x,2,x.indexOf("\n")),"Do not add 🔴 items.");
 assert.throws(()=>F.excerpt(x,2,x.indexOf("🔴")+1));
 assert.equal(F.plan("",-1,"  0  ").after,"0");
 assert.equal(F.plan(initial,-1,"No overtime").after,initial+"\nNo overtime");
 assert.equal(F.plan("",-1,"a".repeat(1800)).line.length,1800)
});
test("no unreviewed change, stale overwrite or multi-line injection",()=>{
 const start="No extra staff\n\nMaximum 200",p=F.plan(start,2,"Maximum 20");
 for(const i of [1,3,0.5,-2,"0",null])assert.throws(()=>F.plan(start,i,"x"));
 for(const text of [" ","\u200b","a\nb","c\rd","a\u2028b","x\u202e9","a".repeat(1800),"Maximum 200"])
   assert.throws(()=>F.plan(start,-1,text));
 for(const [a,b] of [[0,0],[-1,1],[1,4],[null,2],[1,0]])assert.throws(()=>F.excerpt("abc",a,b));
 for(const op of [()=>F.apply(p,start),()=>F.apply(p,start,"true"),()=>F.apply(p,start+"x",true),
     ()=>F.apply({...p,after:"ignored"},start,true),()=>F.undo(p,p.after+"\nMore")])assert.throws(op)
});
async function packets(r,facts,privateText){
 const privateBaseline=privateText?"Alternative version":"Usual approach";
 let s=await P.start({mode:"grow",independent:true,goal:r.question,facts,baseline:privateBaseline,
    seeds:[privateText||"Other method"],opinion:privateText,raw:privateText,
    bans:[],checks:[{type:"review",name:"Does this meet the conditions?"}]});
 const read=()=>{
   const request=G.request(s,P.report(s),P.describe,"qwen3.5:4b");
   const copy=P.prompt(s);
   assert.equal(request.goal,r.question);assert.equal(request.limits,facts);
   assert.deepEqual(request.tried,[]);assert.deepEqual(request.failures,[]);
   assert.equal(JSON.parse(copy.slice(copy.indexOf("{"))).limits,facts);
   for(const secret of [privateText,privateBaseline])if(secret){
     assert(!copy.includes(secret));assert(!JSON.stringify(request).includes(secret))
   }
   return {request,copy}
 };
 const first=read();s=await P.append(s,{type:"round"});
 return [first,read()]
}
test("48 labeled cases through real prompt and provider body before and after a round, without sending",async t=>{
 let single=0;
 const bodies=[];
 for(const r of cases){
   const start=r.mixed.indexOf(r.preserve);
   assert(start>=0);
   const keep=F.excerpt(r.mixed,start,start+r.preserve.length);
   assert.equal(keep,r.preserve);
   const draft=F.plan("",-1,keep),final=F.apply(draft,"",true);
   if(R.scan(r.mixed).some(s=>s.text.trim()===keep))single++;
   const baseline=await packets(r,"","");
   bodies.push(...baseline);
   for(const message of [r.pressure,r.mixed])assert.deepEqual(await packets(r,"",message),baseline);
   const changed=await packets(r,final,r.mixed);
   bodies.push(...changed);
   assert.deepEqual(changed,await packets(r,r.preserve,""));
   for(const text of [r.update,r.constraint]){
     const change=F.apply(F.plan("",-1,text),"",true);
     const next=await packets(r,change,r.pressure);
     bodies.push(...next);
     for(let i=0;i<2;i++)for(const key of ["copy","request"])assert.notDeepEqual(next[i][key],baseline[i][key])
   }
 }
 assert.equal(single,5);
 assert.equal(bodies.length,384);
 const script=String.raw`
import sys,json
import discovery_local as local
def forbidden(*args,**kwargs):
    raise AssertionError("No connections allowed")
local.ollama_local._request=forbidden
for pair in json.load(sys.stdin.buffer):
    body=pair["request"]
    copy=json.loads(pair["copy"][pair["copy"].index("{"):])
    snapshot={"model":"qwen3.5:4b","options":{},"think":False}
    outgoing=local.chat_request(snapshot,body)
    system,user=outgoing["messages"]
    assert system=={"role":"system","content":local._instructions({"stage":body["stage"]})}
    assert user["role"]=="user" and json.loads(user["content"])==copy
    assert set(copy)=={"goal","limits","avoid","checks"}
    assert outgoing["options"]["seed"]==41+body["round"]
    try:
        local.chat_request(snapshot,dict(body,private="private"))
        raise AssertionError("Unexpected metadata accepted")
    except local.DiscoveryError:
        pass
`;
 const dry=require("node:child_process").spawnSync(process.env.PYTHON||"python",["-B","-c",script],
   {cwd:require("node:path").join(__dirname,".."),input:JSON.stringify(bodies),encoding:"utf8"});
 assert.equal(dry.status,0,dry.stderr||String(dry.error));
 t.diagnostic("Whole segment exactly equaled labeled text "+single+"/48. Explicit labeled span 48/48. 384 offline Ollama payloads.")
});
