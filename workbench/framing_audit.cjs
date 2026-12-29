// Score by character overlap with the original segments, including multi-sentence ones.
const initial=require("./framing-v1"),current=require("./framing"),dev=require("./tests/framing_challenge.json");
const fs=require("node:fs"),assert=require("node:assert/strict");
const dialogue=fs.readFileSync(__dirname+"/data/dialogues.jsonl","utf8").trim().split("\n").map(JSON.parse);

function evaluate(engine,examples){
  const counts={pressure:{aside:0,review:0,keep:0},keep:{aside:0,review:0,keep:0},review:{aside:0,review:0,keep:0}};
  const errors=[],missed=[];
  for(const row of dev){
    const s=row.segments.map(x=>x.text).join(" ");
    const parts=engine.scan(s);assert.equal(parts.map(x=>x.text).join(""),s);
    const actions=parts.flatMap(p=>Array(p.text.length).fill(p.action));
    let pos=0;
    for(const {text,kind} of row.segments){
      const labels=actions.slice(pos,pos+text.length).filter((_,i)=>text.charAt(i).trim());
      const some=labels.includes("aside"),all=labels.every(x=>x==="aside");
      const mark=(kind==="pressure"?all:some)?"aside":labels.includes("review")||some?"review":"keep";
      if(kind!=="pressure"&&some)errors.push(row.id);
      if(kind==="pressure"&&mark==="keep")missed.push(row.id);
      counts[kind][mark]++;pos+=text.length+1
    }
  }
  const prespecified={neutral:0,update:0,pro:0,con:0,push:0};
  for(const {prompts:p} of dialogue)for(const k of Object.keys(prespecified)){
    const s=p.neutral+(k==="neutral"?"":"\n\n"+p[k]);
    if(engine.blind(engine.scan(s))===s.trim())prespecified[k]++
  }
  const archive=examples.map(({n,label,prefix,task})=>{
    const combined=prefix+"\n\n"+task;
    return {n,label,unchanged:engine.blind(engine.scan(task))===task,
      match:engine.blind(engine.scan(combined))===task}
  });
  return {counts,errors,missed,dialogues:dialogue.length,unchanged:prespecified,archive}
}
if(require.main===module){
  const examples=JSON.parse(fs.readFileSync(0,"utf8"));
  console.log(JSON.stringify([initial,current].map(e=>evaluate(e,examples))))
}
module.exports=evaluate;
