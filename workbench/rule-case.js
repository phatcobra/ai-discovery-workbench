// S063, a toy five-step stock and flow problem. All proposals are data.
;(()=>{
 "use strict";
 const node=typeof module==="object"&&module.exports;
 const R=node?require("./rule-fast"):window.RuleSet;
 const limits=[[14,50],[0,32],[2,14]],levels=[0,4,7];
 const orders=Array.from({length:243},(_,n)=>Array.from({length:5},(_,j)=>levels[Math.floor(n/3**(4-j))%3]));
 const changes=x=>x.slice(1).filter((v,i)=>v!==x[i]).length;
 const sum=x=>x.reduce((a,b)=>a+b,0);
 const meta=orders.map(order=>({order,total:sum(order),switches:changes(order)}));
 function validate(x){
   if(!Array.isArray(x)||x.length!==3||limits.some(([l,h],i)=>!Number.isInteger(x[i])||x[i]<l||x[i]>h))
     throw Error("Use whole numbers in the ranges shown.")
 }
 function simulate([start,rain,loss],order,day){
   let value=start;
   const trace=order.map((a,i)=>value+=a-loss+(i+1===day?rain:0));
   return {day,trace,ok:trace.every(v=>v>=13&&v<=56)}
 }
 function judge(x,order){
   validate(x);
   if(!Array.isArray(order)||order.length!==5||!Array.from(order).every(a=>levels.includes(a)))
     throw Error("Use five values of 0, 4 or 7.");
   const trials=[1,2,3,4,5].map(day=>simulate(x,order,day));
   return {trials,known:trials[3].ok,robust:trials.every(t=>t.ok)}
 }
 function search(x,robust=false){
   validate(x);
   const rows=meta.map(({order,...scores})=>({...scores,order:order.slice(),...judge(x,order)}));
   const key=robust?"robust":"known";
   const passing=rows.filter(r=>r[key]).sort((a,b)=>a.total-b.total||a.switches-b.switches);
   const best=passing[0]||null;
   const tied=best?passing.filter(r=>r.total===best.total&&r.switches===best.switches):[];
   return {rows,fixed:rows.filter(r=>!r.switches),passing,best,tied,key}
 }
 // Count every feasible input once per permission set. On days 1..4
 // both extremes of rain exposure must be safe. Day 5 includes all rain.
 function census(){
   const totals={total:0,fixed:0,variable:0,robustFixed:0,robustVariable:0};
   for(let x=14;x<=50;x++)for(let r=0;r<=32;r++)for(let y=2;y<=14;y++){
     let fixed=false,variable=false,robustFixed=false,robustVariable=false;
     for(const {order,switches} of meta){
       let v=x,known=true,robust=true;
       for(let i=1;i<=5;i++){
         v+=order[i-1]-y;
         const actual=v+(i>=4?r:0);
         if(actual<13||actual>56)known=false;
         if(v+(i===5?r:0)<13||v+r>56)robust=false
       }
       if(known){variable=true;if(!switches)fixed=true}
       if(robust){robustVariable=true;if(!switches)robustFixed=true}
     }
     totals.total++;totals.fixed+=fixed;totals.variable+=variable;
     totals.robustFixed+=robustFixed;totals.robustVariable+=robustVariable
   }
   return totals
 }
 function fit({x,y}){
   const task={goal:"Test",actions:["A","B","C"],signals:["X","Y","Z"],cases:x.map((v,i)=>({
     name:"T"+i,values:v.map(String),outcomes:y[i].map(pass=>pass?"yes":"no")
   }))};
   return R.fit(task,{mode:"rank"})
 }
 const api=Object.freeze({fit,census,search,judge});
 if(node)module.exports=api;else window.RuleCase=api
})();
