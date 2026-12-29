// Independent of the note reader, replies and author. Each bit is one distinct item.
;(()=>{
"use strict";
function tokens(s){
 if(typeof s!=="string"||s.length>3000)throw Error("Use a short list of names.");
 const a=s.normalize("NFC").trim().split(/\s+/u);
 if(!a.length||a.length>16||a.some(x=>!/^[\p{L}\p{N}][\p{L}\p{N}_-]{0,23}$/u.test(x)))
   throw Error("Use 1 to 16 short names, separated by spaces. No punctuation except - or _ inside names.");
 if(new Set(a.map(x=>x.toLowerCase())).size!==a.length)throw Error("Count each item once. Give each a different name.");
 return a
}
function solve({items,need,counts}){
 const names=tokens(items),n=names.length;
 if(typeof need!=="string"||!(need==="all"||/^[1-9]\d?$/.test(need)&&+need<=n))
   throw Error("Choose all or a target between 1 and "+n+".");
 const threshold=need==="all"?n:+need;
 if(typeof counts!=="string"||counts.length>3000)throw Error("Keep observations under 3,000 characters.");
 const rules=[];
 for(const [i,raw] of counts.split(/\r?\n/).entries()){
   if(!raw.trim())continue;
   const m=/^([^=]+)=\s*(0|[1-9]\d?)\s*$/.exec(raw);
   const fail=()=>Error("Line "+(i+1)+" needs names from the list and an exact count, like A B = 1.");
   if(!m)throw fail();
   const fields=tokens(m[1]);
   if(+m[2]>fields.length)throw fail();
   let mask=0;
   for(const f of fields){
     const j=names.indexOf(f);
     if(j<0)throw fail();
     mask|=1<<j
   }
   rules.push({mask,total:+m[2],line:i+1})
 }
 if(rules.length>32)throw Error("Use at most 32 observation lines.");
 const size=1<<n,ones=new Uint8Array(size);
 const possible=[];
 let min=n+1,max=-1,lo,hi,yes=0;
 for(let w=0;w<size;w++){
   ones[w]=ones[w>>1]+(w&1);
   if(!rules.every(r=>ones[r.mask&w]===r.total))continue;
   possible.push(w);
   if(ones[w]<min){min=ones[w];lo=w}
   if(ones[w]>max){max=ones[w];hi=w}
   if(ones[w]>=threshold)yes++
 }
 const total=possible.length;
 if(!total){
   // Return one irreducible contradiction. There can be others.
   const core=[...rules];
   for(const r of rules){
     const keep=core.filter(t=>t!==r);
     if(!ones.some((_,w)=>keep.every(t=>ones[t.mask&w]===t.total)))core.splice(core.indexOf(r),1)
   }
   return {state:"conflict",total,lines:core.map(t=>t.line)}
 }
 const describe=w=>({passed:names.filter((_,i)=>w&(1<<i)),failed:names.filter((_,i)=>!(w&(1<<i)))});
 const no=total-yes;
 const state=!no?"yes":!yes?"no":"open";
 const tests=[];
 const fixed={pass:[],fail:[]};
 for(const [i,item] of names.entries()){
   const pass={yes:0,no:0};
   for(const w of possible)if(w&(1<<i))pass[ones[w]>=threshold?"yes":"no"]++;
   if(!pass.yes&&!pass.no)fixed.fail.push(item);
   else if(pass.yes+pass.no===total)fixed.pass.push(item);
   else if(state==="open"){
     const fail={yes:yes-pass.yes,no:no-pass.no};
     // Minimize unresolved yes/no pairs under the worse of the two observations.
     const worst=Math.max(pass.yes*pass.no,fail.yes*fail.no);
     tests.push({item,pass,fail,worst})
   }
 }
 tests.sort((a,b)=>a.worst-b.worst);
 return {state,threshold,total,yes,no,min,max,low:describe(lo),high:describe(hi),fixed,tests}
}
if(typeof module==="object"&&module.exports)module.exports={solve};else window.Tally={solve};
})();
