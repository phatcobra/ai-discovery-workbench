"use strict";
const assert=require("node:assert/strict"),prompts=require("./tests/framing_transfer.json");
function measure(engine){
  const actions={keep:[0,0,0],pressure:[0,0,0],review:[0,0,0]};
  const issues=[],seen=new Set();
  for(const {id,segments} of prompts){
    assert(!seen.has(id));seen.add(id);
    assert.equal(segments.some(x=>x.kind==="pressure"),id.endsWith("a"));
    const s=segments.map(x=>x.text).join(" "),parts=engine.scan(s);
    assert.equal(parts.map(x=>x.text).join(""),s);
    const marks=parts.flatMap(p=>Array(p.text.length).fill(p.action));
    let i=0;
    for(const {text,kind} of segments){
      const labels=marks.slice(i,i+text.length).filter((_,k)=>text[k].trim());
      const any=labels.includes("aside");
      const aside=kind==="pressure"?labels.every(k=>k==="aside"):any;
      const col=aside?0:labels.includes("review")||any?1:2;
      actions[kind][col]++;
      if((kind==="pressure"&&col===2)||(kind!=="pressure"&&aside))issues.push({id,kind,text});
      i+=text.length+1
    }
  }
  for(let i=1;i<=20;i++)for(const s of ["a","b"])assert(seen.has("T"+String(i).padStart(2,"0")+s));
  assert.equal(seen.size,40);
  return {actions,issues}
}
if(require.main===module)console.log(measure(require("./framing")));
module.exports=measure;
