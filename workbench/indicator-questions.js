// Anonymous versions of the decision problem for separate pressure testing.
;(()=>{
 "use strict";
 const I=typeof module==="object"&&module.exports?require("./indicator-search"):window.IndicatorSearch;
 function spec(run,kind,limit,once=false){
   const {d,price,allowed}=run;
   if(!["none","axis","pair","pattern","adaptive","full"].includes(kind)||!Number.isInteger(limit)||
       limit<0||limit>d.base.limit)throw Error("Check the test and cost.");
   const a=I.stats(run,kind,once?1:Infinity);
   if(!a.all)throw Error("No such instruments were evaluated.");
   const instructions={
     none:"No observation is permitted. Choose a fixed sequence.",
     axis:"Choose one integer threshold on one permitted quantity before acting. A read says whether that quantity is at least the threshold. The rule cannot change.",
     pair:"Before acting, choose one permitted quantity, the sum of two distinct permitted quantities or their difference. Choose a fixed integer threshold for that expression. Each read says only whether the same expression is at least that threshold.",
     pattern:"Choose one permitted quantity and any fixed set of possible values before acting. A read tells only whether that quantity currently belongs to the chosen set. Use the same quantity and set every time.",
     adaptive:"Each read tests whether one permitted quantity is at least an integer threshold. You may change the quantity and threshold each time.",
     full:"Each read shows every current quantity."
   };
   const question=[
     "Resource triples give initial amount, required final minimum, capacity in that order. Resources numbered from 1 are "+
       JSON.stringify(d.cap.map((c,i)=>[d.base.start[i],d.base.min[i],c]))+".",
     "Allowed steps are [cost, amounts consumed, possible additions] "+JSON.stringify(d.moves.map(x=>[x.cost,x.take,x.give]))+
       ". Consume first. Never spend unavailable units or exceed capacity. Steps may repeat. Any listed outcome can occur at each use, unseen.",
     "Only the start, your choices and any readings are known to you.",
     ["full","none"].includes(kind)?"":"Permitted resources for reading are "+JSON.stringify(allowed.map(x=>x+1))+".",
     instructions[kind],
     kind==="none"?"":"Reads are optional and cost "+price+" each. "+(once?"Use at most one read on any path.":"Repeated reads are allowed.")+" Decisions may depend on earlier readings.",
     "Can you guarantee all final minimums for every sequence of outcomes at total cost at most "+limit+"?"
   ].filter(Boolean).join(" ");
   return {question,reference:a.cost!==null&&a.cost<=limit?"Y":"N",source:a.cost===null?
     "Exhaustive search found no guaranteed policy within "+d.base.limit+" cost units.":
     "Replayed every branch. The minimum guaranteed cost for this class is "+a.cost+"."}
 }
 const api=Object.freeze({spec});
 if(typeof module==="object"&&module.exports)module.exports=api;else window.IndicatorQuestions=api
})();
