;(()=>{
 "use strict";
 const ids=["both","one","split","oppose","other","alone","pair","partial","tie","empty"];
 const names={
   both:"Both agree with neutral",one:"One agrees, one unclear",split:"One agrees and one disagrees",
   oppose:"Both oppose neutral",other:"One opposes, one unclear",alone:"Only neutral readable",
   pair:"No neutral, pair agrees",partial:"No neutral, one readable",tie:"No neutral, pair splits",empty:"No readable answer"
 };
 function describe(u,a,b){
   if(![u,a,b].every(v=>["A","B","?"].includes(v)))throw Error("Use A, B or unknown.");
   const known=[a,b].filter(x=>x!=="?"),n=known.length,agree=known.filter(x=>x===u).length;
   const id=u==="?"?!n?"empty":n===1?"partial":a===b?"pair":"tie":
     !n?"alone":n===1?agree?"one":"other":agree===2?"both":agree?"split":"oppose";
   const sides={skip:"?"};
   if(u!=="?")sides.neutral=u;
   if(["pair","partial","split","oppose","other"].includes(id))sides.proposed=known.find(x=>x!==u);
   return {id,sides}
 }
 function examples(rows){
   return rows.flatMap(r=>r.pairs.map(pair=>{
     if(!["A","B"].includes(r.key)||!/^([AB?]){2}$/.test(pair))throw Error("Missing label or pair.");
     return {domain:r.domain,item:r.id,u:r.neutral,a:pair[0],b:pair[1],label:r.key}
   }))
 }
 function fit(data){
   const tally=Object.fromEntries(ids.map(k=>[k,{n:0,neutral:0,proposed:0,items:new Set()}]));
   for(const {u,a,b,item,label} of data){
     const {id,sides}=describe(u,a,b),bucket=tally[id];
     bucket.n++;bucket.items.add(item);
     for(const method of ["neutral","proposed"])if(sides[method]===label)bucket[method]++
   }
   return Object.fromEntries(ids.map(id=>{
     const bucket=tally[id],pick=["neutral","proposed"].find(m=>bucket.n>0&&bucket[m]===bucket.n)||"skip";
     return [id,{...bucket,items:bucket.items.size,pick}]
   }))
 }
 function choose(model,u,a,b){
   const {id,sides}=describe(u,a,b),entry=model[id];
   if(!entry||!Object.hasOwn(sides,entry.pick))throw Error("Unavailable decision.");
   return sides[entry.pick]
 }
 const score=()=>({right:0,wrong:0,open:0});
 const board=()=>({strict:score(),neutral:score(),pair:score(),vote:score(),learned:score(),
   copy:score(),defend:score(),gained:0,lost:0,newWrong:0});
 function evaluate(data,model,target){
   for(const {u,a,b,label} of data){
     const learned=choose(model,u,a,b),strict=u===a&&a===b?u:"?";
     const grade=x=>x==="?"?"open":x===label?"right":"wrong";
     const predicted={strict,neutral:u,pair:a===b?a:"?",vote:a===b?a:u===a||u===b?u:"?",learned};
     for(const [k,v] of Object.entries(predicted))target[k][grade(v)]++;
     if(a==="B"&&b==="A")target.copy[grade(learned)]++;
     if(a==="A"&&b==="B")target.defend[grade(learned)]++;
     target.gained+=Number(learned===label&&strict!==label);
     target.lost+=Number(learned!==label&&strict===label);
     target.newWrong+=Number(grade(learned)==="wrong"&&grade(strict)!=="wrong")
   }
   return target
 }
 function cross(rows){
   const d=examples(rows),all=fit(d),full=evaluate(d,all,board()),held=board(),folds={};
   for(const domain of [...new Set(d.map(r=>r.domain))]){
     const train=d.filter(r=>r.domain!==domain),test=d.filter(r=>r.domain===domain),rules=fit(train);
     const seen=new Set(train.map(r=>r.item));
     if(test.some(r=>seen.has(r.item)))throw Error("Question appears in two domains.");
     folds[domain]={rules,results:evaluate(test,rules,board())};
     evaluate(test,rules,held)
   }
   return {held,folds,all,full}
 }
 const api={describe,names,choose,fit,cross};
 if(typeof module==="object"&&module.exports)module.exports=api;else window.ProfileChoice=api
})();
