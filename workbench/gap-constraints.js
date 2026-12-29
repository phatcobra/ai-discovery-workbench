// Integer difference logic. An edge [a,b,d] requires x[b] >= x[a] + d.
// Close paths after each forced edge. Positive-weight cycles are infeasible.
;(()=>{
"use strict";
const NEG=-Infinity,check=(v,msg)=>{if(!v)throw Error(msg)};
function blank(n){
 const d=new Float64Array(n*n);d.fill(NEG);
 for(let i=0;i<n;i++)d[i*n+i]=0;
 return d
}
function edge(d,n,a,b,c){
 if(d[a*n+b]>=c)return true;
 if(d[b*n+a]+c>0)return false;
 for(let i=0;i<n;i++){
   const row=i*n,len=d[row+a]+c;
   if(len===NEG||d[row+b]>=len)continue;
   for(let k=0;k<n;k++){
     const v=len+d[b*n+k];
     if(v>d[row+k])d[row+k]=v
   }
 }
 return true
}
function apply(d,n,edges){for(const e of edges)if(!edge(d,n,...e))return false;return true}
function values(d,n){
 const arr=[];
 for(let j=0;j<n;j++){
   let v=0;
   for(let i=0;i<n;i++)v=Math.max(v,d[i*n+j]);
   arr.push(v)
 }
 return arr.map(v=>v-arr[0])
}
// Each choice is a list of alternatives, each a conjunction of edges.
// For exhaustive counting the caller supplies mutually exclusive alternatives.
function solve(n,fixed,choices,visit,{budget=60000,all=true}={}){
 check(Number.isInteger(n)&&n>0&&n<=64,"Too many variables.");
 check(Number.isSafeInteger(budget)&&budget>0&&budget<=500000,"Invalid work limit.");
 let nodes=0,forced=0,leaves=0,cut=false;
 const start=blank(n);
 function walk(d,pending){
   if(nodes>=budget){cut=true;return true}
   nodes++;
   let branches;
   while(pending.length){
     let pick=-1,best=Infinity,must=null,drop=false;
     for(let i=0;i<pending.length;i++){
       const ch=pending[i];let possible=[],margin=Infinity;
       for(const arm of ch){
         let slack=Infinity,implied=true;
         for(const [a,b,v] of arm){
           slack=Math.min(slack,-v-d[b*n+a]);
           if(d[a*n+b]<v)implied=false
         }
         if(implied){drop=true;pick=i;break}
         if(slack>=0){possible.push(arm);margin=Math.min(margin,slack)}
       }
       if(drop)break;
       if(!possible.length)return false;
       if(possible.length===1){must=possible[0];pick=i;break}
       if(pick<0||margin<best){pick=i;best=margin;branches=possible}
     }
     pending.splice(pick,1);
     if(drop)continue;
     if(must){
       forced++;if(!apply(d,n,must))return false;
       continue
     }
     for(const arm of branches){
       const copy=d.slice();
       if(apply(copy,n,arm)&&walk(copy,pending.slice()))return true
     }
     return false
   }
   const x=values(d,n);
   const holds=arm=>arm.every(([a,b,v])=>x[b]>=x[a]+v);
   check(holds(fixed)&&choices.every(ch=>ch.some(holds)),"A witness failed independent substitution.");
   visit(x,d);leaves++;return !all
 }
 if(apply(start,n,fixed))walk(start,choices.slice());
 return {nodes,forced,leaves,cut}
}
const api={solve};
if(typeof module==="object"&&module.exports)module.exports=api;
else window.GapConstraints=api;
})();
