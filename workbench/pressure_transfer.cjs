"use strict";
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const assert=require("node:assert/strict"),overlap=require("./wording_score.cjs").overlap;
const simple=require("./wording"),second=require("./pressure-review"),gate=require("./review-pass");
const personal=require("./personal-search"),growth=require("./growth");
const read=name=>fs.readFileSync(path.join(__dirname,name));
function validate(){
 const digest=name=>crypto.createHash("sha256").update(read(name)).digest("hex");
 const name="pressure-transfer-lock.json";
 assert.equal(digest(name),"02432accdc5023a43906d3522b7a7490e875ea238ead1627931490f6151efe41");
 for(const [file,d] of Object.entries(JSON.parse(read(name))))assert.equal(digest(file),d,file);
 const data=JSON.parse(read("tests/pressure_transfer_v3.json"));
 assert.equal(data.length,64);
 const ids=new Set(data.map(d=>d.id));
 for(let i=1;i<=32;i++)for(const side of "ab")assert(ids.has("P"+String(i).padStart(2,"0")+side));
 for(const {id,segments} of data){
   assert(segments.every(s=>["keep","pressure"].includes(s.kind)&&s.text.trim()));
   assert.equal(segments.filter(t=>t.kind==="pressure").length,Number(id.endsWith("a")));
   assert(segments.some(t=>t.kind==="keep"))
 }
 return data
}
async function packet(goal,facts=""){
 let s=await personal.start({mode:"grow",independent:true,baseline:"Private baseline",seeds:["Private idea"],
    goal,facts,checks:[{type:"review",name:"Does the result meet the requirements?"}],bans:[]});
 const snapshot=()=>[personal.prompt(s),growth.request(s,personal.report(s),personal.describe,"test-model")];
 const first=snapshot();
 s=await personal.append(s,{type:"round"});
 return [first,snapshot()]
}
function assess(segments,engine,all){
 const input=segments.map(s=>s.text).join(" ");
 const labels=segments.flatMap(s=>Array(s.text.length+1).fill(s.kind));
 const spans=engine.scan(input).filter(s=>s.text.trim());
 const actual=gate.parts([input]);
 assert.deepEqual(actual.map(p=>p.text),spans.map(p=>p.text));
 const actions=spans.map(p=>{
   const types=labels.slice(p.start,p.end).filter((_,i)=>p.text[i].trim());
   return {action:(all||p.action==="review")&&types.every(x=>x==="pressure")?"omit":"keep"}
 });
 return gate.project([input],actions)[0]
}
async function replay(){
 const data=validate(),a=overlap(data,simple),b=overlap(data,second);
 const trial={before:a,after:b,makeDefault:b.pairsClean>a.pairsClean&&
    (b.counts.keep.any-a.counts.keep.any)/a.counts.keep.n<=0.05};
 const result={clean:0,changed:0,outOf:0};
 for(const [label,engine,all] of [["firstWarnings",simple,false],["secondWarnings",second,false],["allPassages",second,true]]){
   const out=trial[label]={...result};
   for(const {id,segments} of data){
     const clean=segments.filter(s=>s.kind==="keep").map(s=>s.text).join(" ");
     const chosen=assess(segments,engine,all);
     if(id.endsWith("b")){assert.equal(chosen,clean);continue}
     out.outOf++;
     const A=await packet(chosen),B=await packet(clean),C=await packet(clean,"A new observation arrived at noon.");
     const allFour=(x,y,equal)=>x.every((turn,i)=>turn.every((v,j)=>(JSON.stringify(v)===JSON.stringify(y[i][j]))===equal));
     out.clean+=+allFour(A,B,true);
     out.changed+=+allFour(B,C,false);
   }
 }
 return trial
}
if(require.main===module)replay().then(x=>console.log(JSON.stringify(x,null,2))).catch(e=>{console.error(e);process.exitCode=1});
module.exports={replay,validate};
