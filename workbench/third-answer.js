// Enumerate data-only arithmetic trees. No suggested answer is an input.
;(()=>{
 "use strict";
 const check=(p,m)=>{if(!p)throw Error(m)};
 const inside=y=>Number.isInteger(y)&&Math.abs(y)<=125000;
 const ops={
  "+":(a,b)=>a+b,"−":(a,b)=>a-b,"×":(a,b)=>a*b,
  "÷":(a,b)=>b&&a%b===0?a/b:null,min:Math.min,max:Math.max
 };
 function* trees(mask){
   if(!(mask&(mask-1))){
     const i=Math.log2(mask);
     yield {name:"ABC"[i],at:x=>x[i]};return
   }
   for(let i=1;i<mask;i++){
     if((mask&i)!==i)continue;
     const j=mask^i;
     for(const u of trees(i))for(const v of trees(j))for(const [op,apply] of Object.entries(ops)){
       if(i>j&&!["−","÷"].includes(op))continue;
       const name=op.length===1?"("+u.name+" "+op+" "+v.name+")":op+"("+u.name+", "+v.name+")";
       yield {name,at:x=>{
         const a=u.at(x),b=v.at(x);
         if(a===null||b===null)return null;
         const y=apply(a,b);return inside(y)?y||0:null
       }}
     }
   }
 }
 const programs=[null,null,[...trees(3)],[...trees(7)]];
 const sorted=s=>[...s].sort((a,b)=>a-b);
 function* probeInputs(n,x=[]){
   if(x.length===n){yield x;return}
   for(let i=1;i<=8;i++)yield* probeInputs(n,[...x,i])
 }
 function propose(fit,possible,rows,query){
   if(possible.length<2)return null;
   const seen=new Set([query,...rows.map(r=>r.x)].map(x=>x.join()));
   let best=null;
   for(const x of probeInputs(query.length)){
     if(seen.has(x.join()))continue;
     const outcomes=new Map();
     let ok=true;
     for(const [formula,y] of fit){
       const z=formula.at(x);
       if(z===null){ok=false;break}
       if(!outcomes.has(z))outcomes.set(z,new Set());
       outcomes.get(z).add(y)
     }
     if(!ok||outcomes.size<2)continue;
     const collisions=new Set();
     let worst=0;
     for(const ys of outcomes.values()){
       worst=Math.max(worst,ys.size);
       for(const y of ys)for(const other of ys)if(y<other)collisions.add(y+"/"+other)
     }
     // Prefer guarantees, then distinguish more pairs, then smaller test inputs.
     const tied=collisions.size;
     if(tied===possible.length*(possible.length-1)/2)continue;
     const total=x.reduce((a,b)=>a+b);
     if(best&&(worst>best.worst||worst===best.worst&&(tied>best.tied||tied===best.tied&&total>=best.total)))continue;
     best={x,tied,total,worst,outcomes:sorted(outcomes.keys()).map(z=>({z,answers:sorted(outcomes.get(z))}))}
   }
   return best
 }
 function solve({rows,query,allowOffset=false}){
   check(typeof allowOffset==="boolean","Choose whether a fixed adjustment is possible.");
   check(Array.isArray(query)&&[2,3].includes(query.length),"Give two or three inputs for the new case.");
   function validate(x){
     check(Array.isArray(x)&&x.length===query.length&&Array.from(x).every(a=>Number.isInteger(a)&&a>=0&&a<=50),
       "Give each example the same number of inputs, whole numbers from 0 to 50.")
   }
   validate(query);
   check(Array.isArray(rows)&&rows.length>0&&rows.length<=32,"Include 1 to 32 tested examples.");
   let conflict=null;
   const seen=new Map();
   for(const [i,r] of rows.entries()){
     validate(r?.x);check(inside(r.y),"Use whole results from −125000 to 125000.");
     const old=seen.get(r.x.join());
     if(old!=null&&rows[old].y!==r.y)conflict=[old+1,i+1];
     seen.set(r.x.join(),i)
   }
   const pool=programs[query.length],fit=[],byValue=new Map();
   let undefinedAtQuery=0;
   for(const base of pool){
     // A single common offset is determined exactly by the first measurement.
     const first=base.at(rows[0].x);
     if(first===null)continue;
     const delta=allowOffset?rows[0].y-first:0;
     const f=delta?{name:base.name+(delta<0?" − ":" + ")+Math.abs(delta),at:x=>{
       const raw=base.at(x);
       return raw===null||!inside(raw+delta)?null:raw+delta
     }}:base;
     if(!rows.every(r=>f.at(r.x)===r.y))continue;
     const y=f.at(query);
     if(y===null){undefinedAtQuery++;continue}
     fit.push([f,y]);
     if(!byValue.has(y))byValue.set(y,f.name)
   }
   const possible=sorted(byValue.keys());
   return {possible,conflict,undefinedAtQuery,observed:seen.has(query.join()),searched:pool.length,
     matching:fit.length,examples:possible.map(y=>({y,rule:byValue.get(y)})),
     test:propose(fit,possible,rows,query)}
 }
 // Broaden the explanation to a base rule plus any integer adjustment
 // indexed by one input. Repeated values have to have the same residual.
 function challenge(spec){
   const base=solve(spec),{query,rows}=spec,n=query.length;
   const known=new Map(),open=new Set(),family="ABC";
   let fits=0;
   for(const f of programs[n]){
     const y=f.at(query),values=rows.map(r=>f.at(r.x));
     if(y===null||values.includes(null))continue;
     for(let k=0;k<n;k++){
       const delta=new Map();
       if(!rows.every((r,i)=>{
         const u=r.x[k],diff=r.y-values[i];
         if(delta.has(u))return delta.get(u)===diff;
         delta.set(u,diff);return true
       }))continue;
       if(!delta.has(query[k])){open.add(family[k]);fits++;continue}
       const shift=delta.get(query[k]),prediction=y+shift;
       if(!inside(prediction))continue;
       fits++;
       if(!known.has(prediction))known.set(prediction,{rule:f.name,field:family[k],
         adjustment:shift,at:query[k],offsets:[...delta.entries()]})
     }
   }
   // Cross each requested input value with a contrasting value. Never
   // request the unknown target or silently turn a prediction into data.
   const anchor=query.map((t,i)=>rows[0].x[i]!==t?rows[0].x[i]:t===1?2:1);
   const seen=new Set(rows.map(r=>r.x.join())),plan=[];
   for(let mask=0;mask<(1<<n)-1;mask++){
     const x=query.map((v,i)=>mask&(1<<i)?v:anchor[i]);
     if(!seen.has(x.join()))plan.push(x)
   }
   const possible=sorted(known.keys()),settled=fits>0&&!open.size&&possible.length===1;
   return {base,possible,open:[...open],fits,settled,plan,
     examples:possible.map(y=>({y,...known.get(y)}))}
 }
 const api={solve,challenge};
 if(typeof module==="object"&&module.exports)module.exports=api;else window.ThirdAnswer=api
})();
