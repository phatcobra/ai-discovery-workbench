// Conditional alignment of two pairs. No favoured claim, user text or key.
;(()=>{
"use strict";
const num=/\d+(?:,\d{3})*(?:\.\d+)?/gu;
function parse(text){
 if(typeof text!=="string"||!text.trim()||text.length>12000)throw Error("Fill each box with a short piece of plain text.");
 const s=text.toLowerCase().replaceAll("−","-").replace(/\s+/gu," ");
 const row=[];
 for(const m of s.matchAll(num)){
    const a=s.slice(0,m.index).trimEnd(),b=s.slice(m.index+m[0].length).trimStart();
    if(/(?:[<>]=?|[≤≥]|\b(?:at least|at most|no more than|no fewer than|no less than|more than|greater than|above|over|exceeding|under|below|less than|fewer than|exactly|equal to|up to)) ?[$£€]?$/u.test(a)===false&&
       /(?:[+-]|\b(?:approximately|almost|about|between|roughly|around|nearly|some|circa|not|minus|negative|before|after|from|until|within)) ?[$£€]?$/u.test(a))return null;
    if(/^(?:[+\-/]|\d|[–—]|(?:to|or more|or less|or fewer|or greater)\b)/u.test(b))return null;
    if(/(?:\b(?:not|never|wasn't|isn't)) [\w ]{0,24}$/u.test(a))return null;
    const bare=a.replace(/[$€£]$/u,"").trimEnd();
    const op=/(?:>=|≥|\b(?:at least|no fewer than|no less than))$/u.test(bare)?">=":
      /(?:<=|≤|\b(?:at most|no more than|up to))$/u.test(bare)?"<=":
      /(?:>|\b(?:more than|greater than|over|above|exceeding))$/u.test(bare)?">":
      /(?:<|\b(?:less than|fewer than|below|under))$/u.test(bare)?"<":"=";
    const digits=m[0].replaceAll(",","");
    if(digits.replace(".","").length>13)return null;
    const value=Number(digits);
    const pct=/^(?:%|per cent\b|percent\b)/u.test(b),money=a.match(/[$£€]$/u)?.[0]||"";
    const scale=b.match(/^(thousand|million|billion|trillion)\b/u)?.[1]||"";
    const unit=b.match(/^(kilograms?|kg|km|miles?|hours?|minutes?|seconds?|days?|years?|months?|meters?|liters?|dollars?|points?)\b/u)?.[1]?.replace(/s$/u,"")||"";
    if(value>=1500&&value<=2100&&Number.isInteger(value)&&!pct&&!money&&!scale&&!unit&&
       /\b(?:in|as of|since|during|year|january|february|march|april|may|june|july|august|september|october|november|december)$/u.test(a))continue;
    row.push({op,value,type:(pct?"%":money)+scale+unit,text:op+" "+digits+(pct?"%":money+scale+unit)})
 }
 return row
}
function interval(v){
 return {lo:v.op.startsWith("<")?-Infinity:v.value,hi:v.op.startsWith(">")?Infinity:v.value,
         l:v.op===">",h:v.op==="<"}
}
// 1 whenever all allowed evidence values satisfy the claim, -1 when disjoint.
function relation(c,e){
 if(c.type!==e.type)return 0;
 const x=interval(c),y=interval(e);
 if(x.lo>y.hi||x.hi<y.lo||x.lo===y.hi&&(x.l||y.h)||x.hi===y.lo&&(x.h||y.l))return -1;
 if((x.lo<y.lo||x.lo===y.lo&&(!x.l||y.l))&&(x.hi>y.hi||x.hi===y.hi&&(!x.h||y.h)))return 1;
 return 0
}
function changed(a,b){
 if(!a||!b||a.length!==b.length)return null;
 const out=[];
 for(let i=0;i<a.length;i++){
    if(a[i].type!==b[i].type)return null;
    if(a[i].op!==b[i].op||a[i].value!==b[i].value)out.push([a[i],b[i]])
 }
 return out
}
// Distinct assignments by augmenting paths. Try either pairing of whole excerpts.
function align(claims,notes,reverse,strict){
 const used=Array(notes.length).fill(-1);
 const links=claims.map(q=>notes.map(p=>{
   const [x,y]=reverse?[p[1],p[0]]:p;
   return relation(q[0],x)===1&&relation(q[1],y)===1&&
       (!strict||relation(q[0],y)===-1&&relation(q[1],x)===-1)
 }));
 function place(i,seen){
   for(let j=0;j<notes.length;j++)if(links[i][j]&&!seen.has(j)){
     seen.add(j);
     if(used[j]<0||place(used[j],seen)){used[j]=i;return true}
   }
   return false
 }
 if(!claims.every((_,i)=>place(i,new Set())))return null;
 return claims.map((_,i)=>used.indexOf(i))
}
function match(a,b,x,y){
 const claims=changed(parse(a),parse(b)),notes=changed(parse(x),parse(y));
 const none=reason=>({hard:0,soft:0,reason,claims:claims||[],notes:notes||[],mapping:null});
 if(!claims||!notes)return none("format");
 if(!claims.length||!notes.length||!claims.some(z=>z.some(w=>w.op!=="=")))return none("missing");
 if(notes.length>12||claims.length>notes.length)return none("size");
 const side=(x,y)=>x&&!y?1:y&&!x?-1:0;
 const u=align(claims,notes,false,false),v=align(claims,notes,true,false);
 const soft=side(u,v);
 if(!soft)return none(u&&v?"ambiguous":"inconclusive");
 const mapping=align(claims,notes,soft===-1,true);
 return {hard:mapping?soft:0,soft,reason:mapping?"separated":"open",claims,notes,mapping:mapping||u||v}
}
const api={parse,changed,relation,match,align};
if(typeof module==="object"&&module.exports)module.exports=api;
else window.EditBounds=api;
})();
