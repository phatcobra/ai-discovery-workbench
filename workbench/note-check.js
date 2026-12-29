// Inverted index of questions only. No keys, answers, authority or speaker fields.
;(()=>{
"use strict";
const stop=new Set(("a an the as at in to on for of by and or if but this that which who whom where why when how what whose there is am are were was had has have do does did be being been with from into it i you he she they its their his her about").split(" "));
function tokens(text){
  if(typeof text!=="string"||text.length>30000)throw Error("Use plain text up to 30,000 characters per entry.");
  const words=text.normalize("NFC").toLowerCase().replace(/[’']s\b/gu,"").match(/[\p{L}\p{N}]+/gu)||[];
  return [...new Set(words.filter(x=>!stop.has(x)))].sort()
}
function index(lines){
  if(!Array.isArray(lines)||!lines.length||lines.length>2500)throw Error("Enter 1 to 2,500 questions.");
  const unique=new Map(),questions=[],postings=new Map();
  const mapped=lines.map((s,line)=>{
    const terms=tokens(s),key=terms.join(" ");
    if(!key)return -1;
    if(!unique.has(key)){
      const k=questions.length;
      unique.set(key,k);questions.push({terms,line});
      for(const word of terms){
        if(!postings.has(word))postings.set(word,[]);
        postings.get(word).push(k)
      }
    }
    return unique.get(key)
  });
  const weights=new Map([...postings].map(([w,l])=>[w,1+Math.log((1+questions.length)/(1+l.length))]));
  for(const q of questions)q.total=q.terms.reduce((n,w)=>n+weights.get(w),0);
  function rank(line,note){
    if(!Number.isInteger(line)||line<0||line>=lines.length)throw Error("Missing target question.");
    const target=mapped[line],values=new Float64Array(questions.length),taken=new Set(tokens(note));
    for(const w of taken)for(const n of postings.get(w)||[])values[n]+=weights.get(w);
    const score=n=>n<0?0:values[n]/Math.sqrt(questions[n].total);
    const match=score(target),coverage=target<0?0:values[target]/questions[target].total;
    let competitor=-1,best=0;
    for(let j=0;j<values.length;j++)if(j!==target&&score(j)>best){competitor=j;best=score(j)}
    const overlap=match>0,threshold=coverage>=.4;
    return {coverage,overlap,threshold,pass:threshold&&match>best+1e-10,match,best,
      runner:competitor<0?null:questions[competitor].line,distinct:questions.length,
      terms:target<0?[]:questions[target].terms.filter(w=>taken.has(w))}
  }
  return {rank,size:questions.length}
}
if(typeof module==="object"&&module.exports)module.exports={index,tokens};
else window.NoteCheck={index,tokens};
})();
