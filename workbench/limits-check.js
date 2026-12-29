// Later variation check. Never use these outcomes to select representatives.
;(()=>{
 "use strict";
 const L=typeof module==="object"&&module.exports?require("./limits"):window.SearchLimits;
 const key=x=>JSON.stringify([x.start,x.min,x.limit]);
 function pearson(a,b){
   const n=a.length,x=a.filter(Boolean).length,y=b.filter(Boolean).length;
   if(!x||!y||x===n||y===n)return null;
   const both=a.filter((v,i)=>v&&b[i]).length;
   return (n*both-x*y)/Math.sqrt(x*(n-x)*y*(n-y))
 }
 function compare(a,history=[]){
   const {d,search}=a;
   if(!search)return null;
   const excluded=new Set([d.base,...history,...search.probes,...search.validation].map(key));
   const near=q=>{
     const all=[q.slice()];
     for(const [j,c] of d.cap.entries())for(const delta of [-1,1]){
       const v=q.slice();v[j]+=delta;
       if(v[j]>=0&&v[j]<=c)all.push(v)
     }
     return all
   };
   const cases=[],starts=near(d.base.start),targets=near(d.base.min);
   for(let limit=Math.max(0,d.base.limit-1);limit<=Math.min(60,d.base.limit+1);limit++){
     for(const start of starts)for(const min of targets){
       const s={start,min,limit};
       if(!excluded.has(key(s)))cases.push(s)
     }
   }
   const rows=[],chosen=[search.rows[0],...search.rows.filter(x=>x.rank).sort((x,y)=>x.rank-y.rank)];
   for(const x of chosen){
     const vector=cases.map(s=>+L.test(d,x.word,s).pass);
     const wins=vector.filter(Boolean).length,base=rows[0]?.vector||vector;
     const gains=vector.filter((v,i)=>v&&!base[i]).length;
     const losses=vector.filter((v,i)=>!v&&base[i]).length;
     const correlations=rows.map(y=>({id:y.id,r:pearson(y.vector,vector)}));
     const status=!x.rank?"reference":!cases.length?"missing":!wins?"failed":!gains?"no-rescue":
       correlations.some(y=>y.r===null)?"undefined":correlations.some(y=>Math.abs(y.r)>.20)?"correlated":"passed";
     rows.push({id:x.id,vector,wins,gains,losses,correlations,status})
   }
   return {cases,rows}
 }
 const api={compare,pearson};
 if(typeof module==="object"&&module.exports)module.exports=api;else window.LimitsCheck=api
})();
