// Evidence matching. Only two unordered pairs of plain texts enter the comparison.
;(()=>{
"use strict";
const sign=x=>x>0?1:x<0?-1:0;
const lowInfo=new Set("a an the and of for in to be as by that is has on was have at were are with had its from".split(" "));
const minus=new Set("no not none never without neither nor cannot unable less below lower fewer before under smaller decreased lost failed false denied".split(" "));
const plus=new Set("yes always with able more above higher after over larger increased won passed true confirmed".split(" "));
function parse(text){
 if(typeof text!=="string"||!text.trim()||text.length>12000)throw Error("Fill all four boxes with plain text up to 12,000 characters each.");
 const raw=text.normalize("NFC").toLowerCase().replace(/(\d),(?=\d{3}\b)/g,"$1").replace(/n[’']t\b/g," not")
   .match(/\d+(?:\.\d+)?|[\p{L}\p{N}]+/gu)||[];
 if(!raw.length||raw.length>1500)throw Error("Use excerpts with 1–1,500 words each.");
 const word=new Set(raw),pairs=new Set(),pieces=new Set(),values=new Set();
 let direction=0;
 for(let i=0;i<raw.length;i++){
   const s=raw[i];
   if(i)pairs.add(raw[i-1]+" "+s);
   if(minus.has(s))direction--;
   if(plus.has(s))direction++;
   if(/^\d+(?:\.\d+)?$/.test(s)){values.add(s);continue}
   if(s.length>=4&&!lowInfo.has(s)){
     const z="^"+s+"$";
     for(let j=0;j+4<=z.length;j++)pieces.add(z.slice(j,j+4))
   }
 }
 return {word,pairs,pieces,values,direction:sign(direction)}
}
function minusSet(a,b){return [...a].filter(x=>!b.has(x))}
function count(a,b){let n=0;for(const s of a)if(b.has(s))n++;return n}
function compare(a,b,c,d){
 const C=[parse(a),parse(b)],E=[parse(c),parse(d)];
 const raw=C.map(r=>E.map(t=>count(r.word,t.word)));
 const first=sign(raw[0][0]-raw[0][1]),second=sign(raw[1][1]-raw[1][0]);
 const independent=first===second?first:0;
 const detail={};
 for(const k of ["word","pairs","pieces","values"]){
   const x=minusSet(C[0][k],C[1][k]),y=minusSet(C[1][k],C[0][k]);
   const strength=z=>count(z,E[0][k])-count(z,E[1][k]);
   detail[k]=strength(x)-strength(y)
 }
 detail.direction=(C[0].direction-C[1].direction)*(E[0].direction-E[1].direction);
 const total=8*detail.word+4*detail.pairs+detail.pieces+16*detail.values+6*detail.direction;
 const words=[...C,...E].map(({word},i,z)=>minusSet(word,z[i^1].word));
 const overlap=C.map(q=>E.map(r=>count(q.word,r.word)));
 const display=words.map((xs,i)=>xs.filter(t=>!lowInfo.has(t)).map(t=>({t,
    side:[0,1].map(j=>words[(i<2?2:0)+j].includes(t)).indexOf(true)})));
 return {first,second,independent,simple:sign(detail.word),rich:sign(total),total,detail,display,overlap}
}
const api={compare,parse};
if(typeof module==="object"&&module.exports)module.exports=api;
else window.EditPairs=api;
})();
