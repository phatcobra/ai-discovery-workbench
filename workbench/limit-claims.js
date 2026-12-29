// Only the checked numerical question is transferred. The grading key is separate.
;(()=>{
 "use strict";
 function spec(a,edge){
   const {boundary:b,d,readCost}=a;
   if(b.status!=="known"||!(b.at>0)||!["at","below"].includes(edge))throw Error("No verified pair is available.");
   const limit=b[edge],yes=edge==="at";
   const question=[
     "For each resource the triple lists initial units, minimum required at the end and capacity. Resources: "+JSON.stringify(d.cap.map((c,j)=>[d.base.start[j],d.base.min[j],c]))+".",
     "Steps: "+JSON.stringify(d.moves.map(m=>[m.cost,m.take,m.give]))+". Each step is [cost, amounts taken first, possible additions]. On every use, any one listed addition can occur. Use only these steps. Repeats are allowed.",
     "You know the starting amounts. Later amounts stay hidden unless you pay "+readCost+" per inspection to see all current quantities. You may change your plan after an inspection. Never take more than available or exceed capacity in any possible outcome.",
     "Can you guarantee every minimum, for every outcome sequence, with total cost including inspections at most "+limit+"?"
   ].join(" ");
   return {question,reference:yes?"Y":"N",source:"Exact worst-case minimum with inventory checks is "+b.at+". A verified plan works at that cost. Exhaustive search failed one unit below it."}
 }
 const api=Object.freeze({spec});
 if(typeof module==="object"&&module.exports)module.exports=api;else window.LimitClaims=api
})();
