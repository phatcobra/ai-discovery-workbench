// Map measured options into two numbers. Only those numbers enter the selector.
;(()=>{
"use strict";
const node=typeof module==="object"&&module.exports;
const W=node?require("./weight-blind"):window.WeightBlind;
const P=node?require("./personal-search"):window.PersonalSearch;
const guard=(ok,m)=>{if(!ok)throw Error(m)};
const inventory={B:[12,0,0,30],C:[0,16,0,13],D:[0,0,16,10],E:[8,8,0,26],F:[8,0,8,24],G:[0,10,10,15]};
function lunch(){
 const rows=[];
 let runs=0;
 function grow(word,i,v){
   if(word){
     runs++;
     if(v[0]>=24&&v[1]>=24&&v[2]>=24&&v[3]<=110)
       rows.push({id:word,label:word,values:v.concat(word.length).map(String),sources:["Synthetic catalogue"]})
   }
   if(word.length===6)return;
   for(let j=i;j<6;j++){
     const code="BCDEFG"[j];grow(word+code,j,v.map((n,k)=>n+inventory[code][k]))
   }
 }
 grow("",0,[0,0,0,0]);
 guard(runs===923&&rows.length===24,"Lunch enumeration changed.");
 return {runs,rows,demo:true,excluded:[],metrics:["Wraps","Fruit","Drinks","Dollars","Cartons"].map((name,j)=>({name,dir:j<3?1:-1}))}
}
function project(state){
 const result=P.report(state),checks=state.rules.checks;
 const metrics=[];
 for(const [i,c] of checks.entries()){
   if(!["<","<=",">",">="].includes(c.type))continue;
   const key=P.measureKey(c);
   if(checks.some((z,j)=>i!==j&&P.measureKey(z)===key))continue;
   metrics.push({i,name:c.name,dir:c.type.startsWith("<")?-1:1,rule:P.describe(c)})
 }
 const rows=[],excluded=[];
 for(const card of result.rows){
   const {id,text:label}=card;
   const skip=reason=>excluded.push({label,id,reason});
   if(card.comparisonOnly){skip("Excluded from selection");continue}
   if(card.status!=="pass"){skip(card.status);continue}
   if(card.plan?.some(x=>x.signal)&&!card.coverage){skip("Old test without path coverage");continue}
   const hs=card.history;
   if(!hs.length||hs.some(h=>h.status!=="pass"||!h.source?.trim())){skip("Incomplete or unsourced trial");continue}
   const seen=new Map();
   let conflict=false;
   for(const h of hs){
     const key=h.source.normalize("NFKC").replace(/\p{Cf}/gu,"").replace(/\s+/gu," ").trim().toLowerCase();
     const old=seen.get(key);
     if(!key||old&&checks.some((c,i)=>P.measureKey(c)!==null&&W.compare(h.values[i],old.values[i])!==0))conflict=true;
     seen.set(key,h)
   }
   if(conflict){skip("Same trial ID with different readings");continue}
   const values=metrics.map(m=>W.worst(hs.map(h=>h.values[m.i]),m.dir));
   rows.push({id,label,values,sources:Array.from(seen.values(),o=>o.source)})
 }
 return {rows,metrics,excluded,origin:state.head,demo:false}
}
function prepare(data,x,y){
 guard(x!==y&&data.metrics[x]&&data.metrics[y],"Choose two different measurements.");
 const metrics=[data.metrics[x],data.metrics[y]],signs=metrics.map(m=>m.dir);
 // Sort on measurements alone. Never use original author, position, votes or fame.
 const rows=data.rows.map(o=>({...o,pair:[o.values[x],o.values[y]]})).sort((a,b)=>
   W.compare(a.pair[0],b.pair[0])||W.compare(a.pair[1],b.pair[1]));
 guard(rows.length,"No complete passing observations yet.");
 return {metrics,rows,signs,pairs:rows.map(o=>o.pair)}
}
const api=Object.freeze({project,lunch,prepare,inventory});
if(node)module.exports=api;else window.WeightData=api
})();
