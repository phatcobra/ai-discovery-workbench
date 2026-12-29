// Exploratory. First challenge only. Never use unexamined marks to choose or break ties.
const A=require("./pressure-path.js"),P=require("./profiles.js"),T=require("./tests/pressure_adaptive_archive.cjs");
const {follow}=require("./pressure_replay.cjs"),repair=require("./pressure-rival.js");
const index=x=>parseInt(x.join(""),2);
function replay(inline,hit){
 const items=[];
 for(const g of T.panels(T.loadRows(inline))){
   const values=g.map(q=>q.pair.includes("?")?null:Number(q.pair===hit));
   const {asked,marks,fit}=follow(values);
   if(!fit)continue;
   const probe=A.challenge(4,asked,marks,fit),y=values[index(probe.x)];
   if(y===null)continue;
   const seen=[...asked,probe.x],answers=[...marks,y];
   const result=repair(seen,answers,fit);
   if(!result)continue;
   const item={first:g[0].slot,last:g[15].slot,base:fit.id,count:result.count,other:result.rule?.id,
     unseen:0,missing:0,oldErrors:0,newErrors:0,remainingHits:0,caught:0,exceptions:result.rule?.wrong.length};
   items.push(item);
   if(!result.rule)continue;
   for(const x of P.cube(4)){
      if(seen.some(t=>index(t)===index(x)))continue;
      const mark=values[index(x)];
      if(mark===null){item.missing++;continue}
      item.unseen++;
      item.oldErrors+=Number(mark!==P.apply(fit,x));
      item.newErrors+=Number(mark!==P.apply(result.rule,x));
      item.remainingHits+=mark;
      item.caught+=mark*P.apply(result.rule,x)
   }
 }
 return items
}
module.exports=replay;
if(require.main===module)for(const inline of [false,true])for(const hit of ["BA","AB"]){
 const all=replay(inline,hit),use=all.filter(i=>i.count===1);
 console.log(inline,hit,all.length,use.length);
 for(const i of use)console.log(i.first,i.last,i.base,i.other,i.exceptions,i.unseen,i.missing,i.oldErrors,i.newErrors,i.caught,i.remainingHits)
}
