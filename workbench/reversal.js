// Exact counts only. A bound of 160 per option keeps every product an exact integer.
;(()=>{
 "use strict";
 function requireThat(ok,why){if(!ok)throw Error(why)}
 const integer=(x,max)=>Number.isInteger(x)&&x>=0&&x<=max;
 function range(w,t,i){
   // Each subgroup has at least one success and at least one failure.
   return [Math.max(1,w-(t-i)+1),Math.min(i-1,w-1)]
 }
 function inspect(d){
   const {a,n,b,m,i,j,h=null}=d;
   requireThat(integer(n,160)&&n&&integer(m,160)&&m&&integer(a,n)&&integer(b,m),
     "Enter successes between zero and the total. Each total must be a whole number from 1 to 160.");
   const leader=a*m===b*n?"tie":a*m>b*n?"A":"B";
   const known=i!=null||j!=null;
   requireThat(!known||integer(i,n-2)&&i>=2&&integer(j,m-2)&&j>=2,
       "Enter both group sizes. Each option needs room for at least two cases in each group.");
   requireThat(h==null||known&&integer(h,i+j),"A pooled success count needs both group sizes. Check the count.");
   if(a<2||n-a<2||b<2||m-b<2)return {leader,known,checked:0,match:null};
   // For fixed A successes x, A beats B in both groups exactly for a range
   // of integer y. Strict inequalities require an offset at exact boundaries.
   function split(u,v){
     const [xmin,xmax]=range(a,n,u),[ymin,ymax]=range(b,m,v);
     const A={count:0},B={count:0};
     let feasible=0;
     function append(c,x,lo,hi){
       if(lo>hi)return;
       c.count+=hi-lo+1;
       c.example??={x,y:lo};
       c.min=Math.min(c.min??Infinity,x+lo);c.max=Math.max(c.max??-1,x+hi)
     }
     for(let x=xmin;x<=xmax;x++){
       const low=h==null?ymin:Math.max(ymin,h-x),high=h==null?ymax:Math.min(ymax,h-x);
       if(low>high)continue;
       feasible+=high-low+1;
       append(A,x,Math.max(low,b-Math.ceil((a-x)*(m-v)/(n-u))+1),Math.min(high,Math.ceil(x*v/u)-1));
       append(B,x,Math.max(low,Math.floor(x*v/u)+1),Math.min(high,b-Math.floor((a-x)*(m-v)/(n-u))-1))
     }
     return {i:u,j:v,A,B,feasible,mixed:feasible-A.count-B.count,imbalance:Math.abs(u*m-v*n)}
   }
   if(known)return {leader,known,checked:1,match:split(i,j)};
   let match=null,checked=0,reversals=0;
   for(let u=2;u<=n-2;u++)for(let v=2;v<=m-2;v++){
     const r=split(u,v);checked++;
     if(!r.A.count||!r.B.count)continue;
     reversals++;
     if(!match||r.imbalance<match.imbalance)match=r
   }
   return {leader,known,checked,reversals,match}
 }
 // Ordered pairs of archived independent initial replies. Never inspect a later answer.
 function strategies(rows,arm=3){
   const results=rows.map(r=>{
     const c=r.cells.map(t=>t[arm].byOrder);
     requireThat(c.length===2&&c.every(p=>p.length===2&&p.every(q=>q.length===3&&q[2]===0&&integer(q[0],5)&&integer(q[1],5)&&q[0]+q[1]===5)),"Missing starting choice");
     const diff=([x,y],[u,v])=>x*v+y*u;
     const repeat=c.map(([p,q])=>(diff(p,p)+diff(q,q))/40);
     const swap=c.map(([p,q])=>diff(p,q)/25);
     const other=(diff(c[0][0],c[1][0])+diff(c[0][1],c[1][1]))/50;
     const both=(diff(c[0][0],c[1][1])+diff(c[0][1],c[1][0]))/50;
     return [...repeat,...swap,other,both]
   });
   return {results,mean:results[0].map((_,j)=>results.reduce((sum,row)=>sum+row[j],0)/results.length)}
 }
 const api={inspect,strategies};
 if(typeof module==="object"&&module.exports)module.exports=api;else window.Reversal=api
})();
