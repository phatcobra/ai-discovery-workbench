// Reprice the selected graph with no opportunity to choose different actions.
;(()=>{
 "use strict";
 function cost(plan,prices){
   const cache=new Map();
   function run(id){
     if(cache.has(id))return cache.get(id);
     const {op,next}=plan.steps[id];
     const total=op===-1?0:(op===-2?prices.at(-1):prices[op])+Math.max(...next.map(run));
     cache.set(id,total);return total
   }
   return run(0)
 }
 function vary(result,chosen,comparison){
   const base=result.d.moves.map(m=>m.cost).concat(result.price),limit=result.d.base.limit;
   const choices=base.map((v,i)=>[v-1,v,v+1].filter(x=>x<61&&x>=(i===base.length-1?0:1)));
   const count=choices.reduce((n,v)=>n*v.length,1)-1;
   if(count>512||count*(chosen.steps.length+comparison.steps.length)>250000)return null;
   if(cost(chosen,base)!==chosen.cost||cost(comparison,base)!==comparison.cost)throw Error("Plan cost changed.");
   const a={base,limit,cheaper:0,dearer:0,tie:0,both:0,either:0,only:0,lost:0,neither:0,cases:[]};
   function check(prices){
     const i=prices.length;
     if(i<base.length){
       for(const n of choices[i])check(prices.concat(n));return
     }
     if(prices.every((p,j)=>p===base[j]))return;
     const left=cost(chosen,prices),right=cost(comparison,prices);
     const key=left<=limit?right<=limit?"both":"only":right<=limit?"lost":"neither";
     a[key]++;a[left<right?"cheaper":left>right?"dearer":"tie"]++;
     if(key!=="neither")a.either++;
     a.cases.push({prices,left,right,key})
   }
   check([]);return a
 }
 const api=Object.freeze({cost,vary});
 if(typeof module==="object"&&module.exports)module.exports=api;else window.IndicatorPrices=api
})();
