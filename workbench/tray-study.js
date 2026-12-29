// Independent formula for this teaching example. The planner does not call this to pick a winner.
;(()=>{
 "use strict";
 const node=typeof module==="object"&&module.exports,P=node?require("./action-policy"):window.ActionPolicy;
 function predict(n,m,cap,fee,slow){
   const group=Math.floor(cap/m),fixed=n*slow,immediate=group?Math.min(fixed,n*(1+m+fee)):fixed;
   const costs=Array.from({length:n+1},(_,j)=>{
     if(!j)return fixed;
     return group?(n-j)*slow+j*(m+1)+fee*Math.ceil(j/group):Infinity
   });
   const best=Math.min(...costs);
   return {n,m,cap,fee,slow,group,costs,fixed,immediate,best,pure:costs[n],mixed:best<fixed&&best<costs[n]}
 }
 function sweep(){
   const rows=[];
   for(let n=2;n<=6;n++)for(let m=1;m<=3;m++)for(let cap=1;cap<=n*m;cap++)
     for(let fee=0;fee<=5;fee++)for(let slow=2;slow<=7;slow++)rows.push(predict(n,m,cap,fee,slow));
   return rows
 }
 function setup(v,limit=v.fixed){
   const {n,m,cap,fee,slow}=v,d=P.sample();
   d.goal="Serve "+(8*n)+" guests with "+n+" trays within "+limit+" ticks";
   d.limit=limit;d.readCost=fee;
   d.stocks[0].start=d.stocks[0].cap=n;
   d.stocks[1].cap=cap;
   d.stocks[2].min=d.stocks[2].cap=n*8;
   d.actions[2].give[1]=[0,m,8-m];d.actions[1].cost=slow;
   return d
 }
 const api={predict,sweep,setup};
 if(node)module.exports=api;else window.TrayStudy=api
})();
