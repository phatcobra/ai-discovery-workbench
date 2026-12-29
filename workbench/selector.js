// Fit only on observations. The caller supplies the two proposed action indices.
// No preference, identity, task source or test outcome enters a recommendation.
;(()=>{
 "use strict";
 const demand=(v,m)=>{if(!v)throw Error(m||"Malformed policy inputs")};
 const widths=[0.22,0.40,0.72], reg=0.20, gap=0.05;
 const median=v=>v.slice().sort((a,b)=>a-b)[1];
 const clean=v=>Math.round(v*1e10)/1e10;
 const dot=(a,b)=>a.reduce((s,t,j)=>s+t*b[j],0);
 function kernel(a,b,width) {
    let sum=0,parts=0;
    for(let j=0;j<a.length;j++){
      const distance=(a[j]-b[j])**2/(2*width*width);
      sum+=distance;parts+=Math.exp(-distance)
    }
    return 0.65+dot(a,b)+0.24*parts+0.60*Math.exp(-sum)
 }
 function vector(v,n){
   demand(Array.isArray(v)&&v.length===n&&v.every(x=>Number.isSafeInteger(x)&&Math.abs(x)<=1e9),
     "Use complete rows of safe whole-number measurements up to one billion.")
 }
 const center=(v,lo,hi)=>v.map((x,j)=>lo[j]===hi[j]?0:Math.min(1,Math.max(0,(x-lo[j])/(hi[j]-lo[j])))-.5);
 // Positive regularization makes the system symmetric positive definite.
 // Solve (K + reg I) A = Y - .5 by Cholesky with three right-hand sides.
 function solve(z,y,width) {
   const n=z.length, L=Array.from(z,()=>Array(n).fill(0));
   for(let i=0;i<n;i++)for(let j=0;j<=i;j++){
     let value=kernel(z[i],z[j],width)+(i===j?reg:0);
     for(let k=0;k<j;k++)value-=L[i][k]*L[j][k];
     L[i][j]=i===j?Math.sqrt(value):value/L[j][j]
   }
   return [0,1,2].map(a=>{
     const b=y.map(r=>Number(r[a])-.5);
     for(let i=0;i<n;i++){
       for(let j=0;j<i;j++)b[i]-=L[i][j]*b[j];
       b[i]/=L[i][i]
     }
     for(let i=n-1;i>=0;i--){
       for(let j=i+1;j<n;j++)b[i]-=L[j][i]*b[j];
       b[i]/=L[i][i]
     }
     return b.map(clean)
   })
 }
 function fit({x,y}) {
   demand(Array.isArray(x)&&Array.isArray(y)&&x.length===y.length&&x.length>=2&&x.length<=32,
     "Supply 2–32 matched training rows.");
   const d=x[0]?.length;
   demand(d===2||d===3,"Use two or three signals.");
   x.forEach(row=>vector(row,d));
   for(const r of y)demand(Array.isArray(r)&&r.length===3&&r.every(v=>typeof v==="boolean"),
     "Supply an observed result for every action. Do not convert unknowns to failures.");
   const lo=x[0].map((_,j)=>Math.min(...x.map(v=>v[j])));
   const hi=x[0].map((_,j)=>Math.max(...x.map(v=>v[j])));
   const z=x.map(v=>center(v,lo,hi).map(clean));
   return {lo,hi,z,alpha:widths.map(width=>solve(z,y,width)),
     wins:[0,1,2].map(a=>[0,1,2].map(b=>y.filter(t=>t[a]&&!t[b]).length))}
 }
 function choose(m,values,greedy,search) {
   vector(values,m.lo.length);
   demand([0,1,2].includes(greedy)&&[-1,0,1,2].includes(search));
   const q=center(values,m.lo,m.hi).map(clean);
   const support=widths.map((width,i)=>{
     const k=m.z.map(v=>kernel(v,q,width));
     return m.alpha[i].map(coeff=>clean(.5+dot(k,coeff)))
   });
   const scores=[0,1,2].map(a=>median(support.map(row=>row[a])));
   const direct=search<0?0:m.wins[search][greedy];
   const margin=search<0?null:median(support.map(row=>clean(row[search]-row[greedy])));
   const extrapolating=values.some((v,j)=>v<m.lo[j]||v>m.hi[j]);
   const change=direct>0&&margin>=gap&&!extrapolating;
   const reason=search<0?"no search plan":search===greedy?"same action":extrapolating?"outside observed ranges":
                !direct?"no observed advantage":change?"supported switch":"weak or contrary support";
   const ensemble=[greedy,0,1,2].reduce((a,b)=>scores[b]>scores[a]?b:a);
   return {selector:change?search:greedy,ensemble,support,margin,direct,reason}
 }
 const predict=(row,values,greedy,search)=>choose(fit(row),values,greedy,search);
 const api=Object.freeze({fit,choose,predict});
 if(typeof module==="object"&&module.exports)module.exports=api;else window.PolicySelector=api;
})();
