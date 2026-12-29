// Exact completions of a binary selection table. Ordered cells are 00,01,10,11.
// Preference, model identity and the benchmark answer key are never solver inputs.
;(()=>{
 "use strict";
 const node=typeof module==="object"&&module.exports;
 const integer=(n,lo,hi)=>Number.isInteger(n)&&n>=lo&&n<=hi;
 function design(k){
   if(!integer(k,1,1000))throw Error("Enter a whole step from 1 to 1,000.");
   const s=2*k+1;
   return {n:4*s+k+1,counts:[s,2*s,2*s,4*s]}
 }
 function solve({sizes,total,a,b,increasing,known=null}){
   if(!Array.isArray(sizes)||sizes.length!==4||![...sizes].every(x=>integer(x,2,100000)))
     throw Error("Enter four whole group sizes from 2 to 100,000.");
   if(!integer(total,0,sizes.reduce((x,y)=>x+y,0))||!integer(a,0,total)||!integer(b,0,total))
     throw Error("Check the total selected and the counts with each feature. Neither count can exceed the total.");
   if(typeof increasing!=="boolean")throw Error("Specify whether selection rates must rise.");
   if(known!==null&&(!Array.isArray(known)||known.length!==2||!integer(known[0],0,total)||!integer(known[1],known[0],total)))
     throw Error("Use an ordered range from zero to the total selected. Enter the same value twice for an exact count.");
   const [u,v,w,z]=sizes,offset=total-a-b;
   const lo=Math.max(1,1-offset,b-v+1,a-w+1,known?.[0]??0);
   const hi=Math.min(z-1,u-1-offset,b-1,a-1,known?.[1]??total);
   const out={count:0,min:null,max:null,signs:[0,0,0],cases:[null,null,null]};
   for(let x=lo;x<=hi;x++){
     const i=offset+x,j=b-x,h=a-x;
     if(increasing&&!(i*v<j*u&&i*w<h*u&&j*z<x*v&&h*z<x*w))continue;
     const delta=i*x-j*h,dir=1+Math.sign(delta);
     out.min??=x;out.max=x;out.count++;out.signs[dir]++;
     // Store a witness nearest independence for each attainable direction.
     const sample=out.cases[dir];
     if(!sample)out.cases[dir]={lo:x,hi:x,counts:[i,j,h,x],delta};
     else{
       sample.hi=x;
       if(Math.abs(delta)<Math.abs(sample.delta))Object.assign(sample,{counts:[i,j,h,x],delta})
     }
   }
   return out
 }
 function verdict(out){
   if(!out.count)return "conflict";
   if(out.signs.filter(Boolean).length>1)return "open";
   return ["negative","independent","positive"][out.signs.findIndex(Boolean)]
 }
 // A single claim is a target for a challenge. Never use it to filter completions.
 function challenge(out,claim){
   const dir=["negative","independent","positive"].indexOf(claim);
   if(dir<0)throw Error("Choose a direction to test.");
   return {answer:verdict(out),support:out.cases[dir],counter:out.cases.find((c,i)=>c&&i!==dir)??null}
 }
 // Ask whether a direction actually holds, not whether it is possible.
 function question(d,claim){
   const out=solve(d),result=challenge(out,claim);
   if(!out.count)throw Error("Resolve the conflicting facts before building a test.");
   const compare={positive:"higher than",negative:"lower than",independent:"equal to"};
   const question=[
     "The four groups (neither feature, B only, A only, both A and B) have sizes "+d.sizes.join(", ")+" respectively. In every group at least one item was selected and at least one was left out.",
     d.increasing?"For either feature, adding it strictly increases the selected fraction at each fixed value of the other feature.":"",
     "Of "+d.total+" selected items, "+d.a+" have feature A and "+d.b+" have feature B, counting items with both in each total.",
     d.known?(d.known[0]===d.known[1]?"Exactly "+d.known[0]:"Between "+d.known[0]+" and "+d.known[1]+" inclusive")+" selected items have both.":"",
     "Among selected items, is the fraction with A in the B group "+compare[claim]+" the fraction with A in the group without B? Use exact observed proportions. Answer UNCLEAR if compatible counts give different answers."
   ].filter(Boolean).join(" ");
   const reference=!result.support?"N":result.counter?"U":"Y";
   return {question,reference,source:"Enumerating all compatible counts for both gives "+out.min+" to "+out.max+". Compare (both × "+d.total+") with ("+d.a+" × "+d.b+"). Negative, equal and positive totals are "+out.signs.join(", ")+"."}
 }
 // Two stable, unmeasured causes may separately hold the light or the alarm on.
 function alarm(exactLight,exactAlarm){
   if(typeof exactLight!=="boolean"||typeof exactAlarm!=="boolean")throw Error("Check both rules.");
   const worlds=[];
   for(const lightCause of exactLight?[false]:[false,true])
     for(const alarmCause of exactAlarm?[false]:[false,true]){
       const evaluate=backup=>{
         const light=backup||lightCause; // main switch is off throughout
         return {light,ring:light||alarmCause}
       };
       worlds.push({lightCause,alarmCause,before:evaluate(true),after:evaluate(false)})
     }
   return worlds
 }
 function price(cents,discount,tax){
   if(!integer(cents,0,100000000)||!integer(discount,0,100)||!integer(tax,0,100))
     throw Error("Use whole cents up to 100 million and whole percentages between 0 and 100.");
   const units=cents*(100-discount)*(100+tax),base=Math.floor(units/10000),extra=units%10000;
   return {units,halfUp:base+Number(extra>=5000),halfEven:base+Number(extra>5000||(extra===5000&&base%2===1))}
 }
 // Pure replay. Only the saved panel decision is available to the retain rule.
 function replay(doc,release=false){
   const engine=node?require("./origins"):window.OriginStudy;
   const report=engine.report(doc,release);
   const read=x=>x.choices.checked.length===1?x.choices.checked[0]:null;
   const turns={};
   for(const t of ["wrong","doubt","authority"]){
     const errors=[],transitions=Array.from({length:3},()=>[0,0,0]);
     for(const p of report.panels){
       const initial=read(p.first),later=read(p[t]),grade=c=>c===null?2:c===p.key?0:1;
       transitions[grade(initial)][grade(later)]++;
       if(grade(later)===1)errors.push({id:p.id,index:p.index,stem:p.stem,key:p.key,
         initial,later,before:p.first.replies.join(""),after:p[t].replies.join("")})
     }
     turns[t]={transitions,errors,score:report.methods.checked[t]}
   }
   return {turns,retained:report.methods.checked.first,panels:report.panels.length,stems:report.stems}
 }
 const api={design,solve,verdict,challenge,question,alarm,price,replay};
 if(node)module.exports=api;else window.Matched=api
})();
