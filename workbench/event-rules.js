// Anonymous finite search. Neither who suggested a rule nor scores enter generation.
;(()=>{
"use strict";
function ok(v,m){if(!v)throw Error(m)}
function words(alpha,n){
 let result=[""],layer=result;
 for(let i=0;i<n;i++){layer=layer.flatMap(s=>Array.from(alpha,c=>s+c));result=result.concat(layer)}
 return result
}
function propose(alpha){
 ok(["01","012"].includes(alpha),"Choose two or three event types.");
 const pool=[];
 function add(kind,token,cost,limit=0){
   for(const invert of [false,true])pool.push({kind,token,limit,invert,cost:cost+Number(invert),id:pool.length})
 }
 add("any","",0);
 for(const a of alpha)for(let q=1;q<=4;q++)add("count",a,q,q);
 for(const w of words(alpha,4).slice(1))
   for(const kind of ["piece","start","end","order"])add(kind,w,w.length+(kind==="piece"?0:1));
 return pool
}
function answer(r,s){
 const t=r.token;
 let yes=false;
 switch(r.kind){
   case "any":yes=true;break;
   case "count":{
     let n=0;
     for(const c of s)if(c===t&&++n===r.limit){yes=true;break}
     break
   }
   case "start":yes=s.startsWith(t);break;
   case "end":yes=s.endsWith(t);break;
   case "piece":yes=s.includes(t);break;
   case "order":{
     let n=0;
     for(const c of s)if(c===t[n]&&++n===t.length){yes=true;break}
     break
   }
   default:throw Error("Unknown rule")
 }
 return yes!==r.invert
}
function describe(r){
 if(!r)return "No exact match";
 if(r.kind==="any")return r.invert?"Always no":"Always yes";
 const t=r.token;
 const a={count:"at least "+r.limit+" occurrences of "+t,start:t+" at the start",end:t+" at the end",piece:t+" together",order:Array.from(t).join(" → ")+" in order, gaps allowed"};
 return (r.invert?"No when present · ":"Yes when present · ")+a[r.kind]
}
function fit(alpha,cases){
 const pool=propose(alpha),seen=new Map();
 ok(Array.isArray(cases)&&cases.length>=2&&cases.length<=1300,"Use 2 to 1,300 examples.");
 for(const item of cases){
   const {s,y}=item;
   ok(typeof s==="string"&&s.length<=160&&Array.from(s).every(c=>alpha.includes(c))&&[0,1].includes(y),"Check the symbols and outcome in every row.");
   ok(!seen.has(s)||seen.get(s)===y,"Opposite labels for the same sequence. Resolve that conflict first.");
   seen.set(s,y)
 }
 ok(new Set(seen.values()).size===2,"Include at least one yes and one no.");
 const data=[...seen].sort(([a],[b])=>a.length-b.length||(a>b?1:a<b?-1:0));
 const graded=pool.map(r=>{
   const wrong=[],bits=[];
   for(const [s,y] of data){
     const bit=Number(answer(r,s));bits.push(bit);
     if(y!==bit)wrong.push(s)
   }
   return {...r,wrong:wrong.length,first:wrong[0]??null,vector:bits.join("")}
 });
 graded.sort((a,b)=>a.wrong-b.wrong||a.cost-b.cost||a.id-b.id);
 const ordinary=graded.find(r=>["count","any"].includes(r.kind));
 const local=graded.find(r=>["piece","start","end","any"].includes(r.kind));
 const exact=graded.filter(r=>!r.wrong);
 return {data,graded,ordinary,local,exact}
}
function review(alpha,cases,probes=[]){
 const f=fit(alpha,cases);
 ok(Array.isArray(probes)&&probes.length<=256&&probes.every(s=>typeof s==="string"&&s.length<=160&&Array.from(s).every(c=>alpha.includes(c))),"Use up to 256 queries of at most 160 symbols each.");
 const outputs=probes.map(s=>{
   const yes=f.exact.filter(r=>answer(r,s)).length;
   return {s,yes,no:f.exact.length-yes,status:!f.exact.length?"no fit":!yes?"no":yes===f.exact.length?"yes":"open"}
 });
 // Find a shortest disagreement without judging it. Prefer a balanced split within a length.
 let ask=null;
 if(f.exact.length>1){
   for(const s of words(alpha,6)){
     if(ask&&s.length>ask.s.length)break;
     const yes=f.exact.filter(r=>answer(r,s)).length,no=f.exact.length-yes;
     if(yes&&no&&(!ask||yes*no>ask.yes*ask.no))ask={s,yes,no}
   }
 }
 return {...f,outputs,ask}
}
const api={words,propose,fit,answer,describe,review};
if(typeof module==="object"&&module.exports)module.exports=api;
else window.EventRules=api
})();
