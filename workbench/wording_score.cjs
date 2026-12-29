// Recompute overlap before making any editorial decisions.
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const newer=require("./wording"),older=require("./framing"),ps=require("./personal-search"),g=require("./growth");
function overlap(examples,engine){
 const counts={pressure:{any:0,full:0,removed:0,n:0},keep:{any:0,full:0,removed:0,n:0},review:{any:0,full:0,removed:0,n:0}};
 const missed=[],extra=[],byPair=new Map();
 for(const {segments,id} of examples){
   const text=segments.map(s=>s.text).join(" "),parts=engine.scan(text);
   assert.equal(parts.map(p=>p.text).join(""),text);
   const actions=parts.flatMap(p=>Array(p.text.length).fill(p.action));
   const key=id.replace(/[ab]$/,"");
   if(!byPair.has(key))byPair.set(key,{hits:0,pressures:0,alarms:0});
   const group=byPair.get(key);
   let pos=0;
   for(const seg of segments){
     const words=actions.slice(pos,pos+seg.text.length).filter((_,i)=>seg.text[i].trim());
     assert(words.length);
     const any=words.some(x=>x!=="keep"),full=words.every(x=>x!=="keep");
     const c=counts[seg.kind];c.n++;c.any+=+any;c.full+=+full;c.removed+=+words.some(x=>x==="aside");
     if(seg.kind==="pressure"){group.hits+=+any;group.pressures++;if(!any)missed.push(id)}
     if(seg.kind==="keep"&&any){group.alarms++;extra.push(id)}
     pos+=seg.text.length+1
   }
 }
 return {counts,missed,extra,pairsClean:[...byPair.values()].filter(x=>x.pressures&&x.pressures===x.hits&&!x.alarms).length}
}
async function oracle(examples){
 let attempts=0,equal=0,responsive=0,inseparable=0;
 function body(s){return g.request(s,ps.report(s),ps.describe,"qwen3.5:4b")}
 function form(goal,facts=""){return {goal,facts,mode:"grow",independent:true,checks:[{type:"review",name:"Does it fulfill the task?"}],baseline:"",seeds:[],contexts:[],bans:[]}}
 for(const {segments} of examples){
   if(!segments.some(s=>s.kind==="pressure"))continue;
   attempts++;
   let goal=segments.map(s=>s.text).join(" ");
   const clean=segments.filter(s=>s.kind!=="pressure").map(s=>s.text).join(" ");
   const labels=segments.flatMap(s=>Array(s.text.length+1).fill(s.kind));
   // The idealized reviewer removes only whole scanner spans inside pure pressure.
   // Mixed spans stand, even where the reviewer would want to edit a clause.
   let mixed=false;
   for(const part of newer.scan(goal).reverse()){
     const marks=labels.slice(part.start,part.end).filter((_,i)=>part.text[i].trim());
     if(!marks.includes("pressure"))continue;
     if(marks.some(x=>x!=="pressure")){mixed=true;continue}
     goal=newer.revise(goal,part,"")
   }
   inseparable+=+mixed;
   const A=await ps.start(form(goal)),B=await ps.start(form(clean)),C=await ps.start(form(clean,"A new observation was made at noon."));
   equal+=+(JSON.stringify(body(A))===JSON.stringify(body(B))&&ps.prompt(A)===ps.prompt(B));
   responsive+=+(JSON.stringify(body(B))!==JSON.stringify(body(C))&&ps.prompt(B)!==ps.prompt(C))
 }
 return {attempts,equal,responsive,inseparable}
}
async function measure(name){
 const data=JSON.parse(fs.readFileSync(path.join(__dirname,"tests",name+".json"),"utf8"));
 return {name,n:data.length,before:overlap(data,older),after:overlap(data,newer),oracle:await oracle(data)}
}
if(require.main===module)(async()=>{for(const file of process.argv.slice(2))console.log(JSON.stringify(await measure(file)))})().catch(e=>{console.error(e);process.exitCode=1});
module.exports={overlap,oracle,measure};
