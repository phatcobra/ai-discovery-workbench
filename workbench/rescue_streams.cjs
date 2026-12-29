"use strict";
// Build anonymous training data independently of all archive cases.
const rules=require("./event-rules.js");
function* perms(a,path=[]){
 if(!a.length){yield path;return}
 for(const [i,x] of a.entries())yield* perms(a.slice(0,i).concat(a.slice(i+1)),path.concat(x))
}
function ring(a){return a.map((v,i)=>+(v<a[(i+a.length-1)%a.length])).join("")}
function rotation(a){
 if(!a.length)return 1;
 for(let i=0;i<a.length;i++){
  const b=a.slice(i).concat(a.slice(0,i));
  if(b.every((x,j)=>!j||b[j-1]<x))return 1
 }
 return 0
}
function brackets(s){
 for(let a=0;a<s.length;a++)if(s[a]==="0")
 for(let b=a+1;b<s.length;b++)if(s[b]==="0")
 for(let c=b+1;c<s.length;c++)if(s[c]==="1")
 for(let d=c+1;d<s.length;d++)if(s[d]==="1")return 1;
 return 0
}
function vowels(s){
 for(let i=1;i+1<s.length;i++)if(s[i]==="1"&&s[i-1]==="0"&&s[i+1]==="0")return 1;
 return 0
}
function* make(i){
 if(i===109){
  for(let n=0;n<=7;n++)for(const p of perms(Array.from({length:n},(_,j)=>j)))
    yield {s:ring(p),y:rotation(p),n};
 }else{
  for(const w of rules.words(i===134?"012":"01",i===134?8:10)){
   yield {s:i===134?"0"+w:w,n:w.length,
          y:i===118?vowels(w):i===132?brackets(w):+(w.split("0").pop()==="1")}
  }
 }
}
const project={
 109:ring,
 118:t=>Array.from(t,x=>/[aeiou]/i.test(x)?"1":"0").join(""),
 132:t=>t.replaceAll("[","0").replaceAll("]","1"),
 134:t=>"0"+Array.from(t,x=>x===" "?"0":/[a-z]/i.test(x)?"1":"2").join("")
};
function emit(i,r,s,t){
 if(i!==118)return rules.answer(r,s);
 if(!rules.answer(r,s))return "";
 // Only a contiguous three-symbol detector has an unambiguous marked centre here.
 if(r.kind!=="piece"||r.invert||r.token.length!==3)return null;
 return t[s.lastIndexOf(r.token)+1]
}
function train(i){
 const examples=Array.from(make(i)),train=examples.filter(x=>x.n<=6),long=examples.filter(x=>x.n>6);
 const f=rules.fit(i===134?"012":"01",train);
 const score=r=>({id:r.id,rule:rules.describe(r),miss:r.wrong,example:r.first,
                  long:long.filter(x=>Number(rules.answer(r,x.s))===x.y).length});
 const report={n:train.length,distinct:f.data.length,longN:long.length,total:f.graded.length,
               count:score(f.ordinary),local:score(f.local),fits:f.exact.map(score)};
 return rows=>{
  const seen=new Set(f.data.map(x=>x[0])),tests=rows.map(project[i]);
  return {...report,unseen:tests.map(s=>!seen.has(s)),
   answers:f.exact.map(r=>tests.map((s,j)=>emit(i,r,s,rows[j])))}
 }
}
if(require.main===module){
 const ids=[109,118,132,134],frozen=ids.map(train);
 const rows=JSON.parse(require("node:fs").readFileSync(0,"utf8"));
 process.stdout.write(JSON.stringify(Object.fromEntries(ids.map((i,j)=>[i,frozen[j](rows[i])]))))
}
module.exports={train,project,rotation,brackets,vowels,emit};

