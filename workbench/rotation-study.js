// Fold membership and model names never enter Rotation.solve.
;(()=>{
 "use strict";
 const node=typeof module==="object"&&module.exports;
 const R=node?require("./rotation"):window.Rotation;
 const F=node?require("./family-engine"):window.FamilyStudy;
 const feed=node?require("./feedback-engine"):window.FeedbackSearch;
 const bank=(node?require("./probe-study"):window.ProbeStudy).bank;
 const tasks=["routes","stock","news"];
 function trials(passes,k,votes){
   const report=R.analyze(passes,k);
   if(!votes)return report;
   const ids=votes.map((_,i)=>i).sort((a,b)=>votes[b]-votes[a]||a-b).slice(0,k).sort((a,b)=>a-b);
   const covered=[...passes[0]].filter((_,j)=>ids.some(i=>passes[i][j]==="1")).length;
   return {...report,popular:{ids,covered}}
 }
 function catalogue(doc,id,scope){
   const task=id==="pairs"?"routes":id,t=bank[task];
   const raw=new Map(F.entries(doc,"pool",task).map(x=>[x.code,x.found.length]));
   const checked=feed.domain(task).map(code=>({code,test:t.check(code)}));
   const valid=checked.filter(x=>x.test.ok&&!x.test.defaultUsed).map(x=>x.code).sort();
   if([...raw.keys()].some(code=>!valid.includes(code)))throw Error("Archive contains an invalid option.");
   const codes=valid.filter(c=>scope==="full"||raw.has(c)),votes=codes.map(c=>raw.get(c)||0);
   const hubs=[..."BCDEFG"];
   const scenarios=id==="pairs"?hubs.flatMap((a,i)=>hubs.slice(i+1).map(b=>a+b+" closed")):t.scenarios.slice();
   const passes=codes.map(c=>scenarios.map(s=>+(
     id==="pairs"?!c.includes(s[0])&&!c.includes(s[1]):t.check(c).passes.includes(s)
   )).join(""));
   return {id,scope,codes,votes,passes,scenarios}
 }
 function table(doc,ids,rounds,omit=[]){
   const codes=Object.keys(doc.plan.models).sort();
   const vectors=codes.map(model=>{
     const found=new Set();
     for(const id of ids)for(const turn of rounds){
       for(const r of doc.runs[model][id][turn].rows){
         if(r.via!=="model"||!["valid","duplicate"].includes(r.status))continue;
         const test=bank[id].check(r.code);
         if(!test.ok||test.defaultUsed||JSON.stringify(test.passes)!==JSON.stringify(r.passes))
           throw Error("This proposal did not pass an independent recheck.");
         found.add(JSON.stringify([id,r.passes]))
       }
     }
     return found
   });
   const scenarios=[...new Set(vectors.flatMap(x=>[...x]))].filter(x=>!omit.includes(x)).sort();
   const passes=vectors.map(v=>scenarios.map(s=>+v.has(s)).join(""));
   const votes=vectors.map(v=>scenarios.filter(s=>v.has(s)).length);
   return {codes,votes,passes,scenarios}
 }
 function judge(passes,plans){
   if(!passes[0].length)return null;
   const counts=[...passes[0]].map((_,j)=>plans.reduce((s,t)=>s+(t.ids.some(i=>passes[i][j]==="1")?t.weight:0),0));
   return {counts,worst:Math.min(...counts),total:counts.reduce((x,y)=>x+y,0),
     denominator:plans.reduce((s,t)=>s+t.weight,0)}
 }
 function compare(training,target,k){
   const {solution,fixed,popular}=training;
   const one=p=>[{ids:p.ids,weight:1}];
   const grade=plans=>judge(target.passes,plans);
   return {schedule:grade(solution.plans),fixed:grade(one(fixed)),popular:grade(one(popular)),
     uniform:grade(R.evaluate(target.passes,k).map(({ids})=>({ids,weight:1})))}
 }
 function transfer(doc,excluded,k){
   const all=[0,1,2],later=excluded==="later";
   const train=table(doc,tasks.filter(t=>t!==excluded),later?[0]:all);
   const fit=trials(train.passes,k,train.votes);
   const target=table(doc,later?tasks:[excluded],later?[1,2]:all,train.scenarios);
   return {excluded,k,train,fit,target,scores:target.scenarios.length?compare(fit,target,k):null}
 }
 function study(doc,extra){
   const reports=[],folds=[];
   for(const k of [1,2,3]){
     for(const id of ["pairs",...tasks])for(const scope of ["archive","full"]){
       const data=catalogue(doc,id,scope);
       reports.push({...data,k,...trials(data.passes,k,data.votes)})
     }
     const data=table(doc,tasks,[0,1,2]);
     reports.push({...data,id:"team",scope:"archive",k,...trials(data.passes,k,data.votes)});
     for(const id of [...tasks,"later"])folds.push(transfer(doc,id,k));
     extra.forEach(({title,note,options,scenarios,passes},i)=>{
       if(options.length!==passes.length||passes[0].length!==scenarios.length)throw Error("Inconsistent example.");
       reports.push({id:"sample"+i,scope:"full",k,title,note,codes:options,scenarios,passes,...trials(passes,k)})
     })
   }
   return {reports,folds}
 }
 const api=Object.freeze({catalogue,table,trials,judge,transfer,study});
 if(node)module.exports=api;else window.RotationStudy=api
})();
