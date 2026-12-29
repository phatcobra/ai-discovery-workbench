// Only pass evidence enters the solver. The columns are possible changes.
// Each size-k shortlist is evaluated before any identical vectors are merged.
;(()=>{
 "use strict";
 const guard=(ok,message="Invalid schedule or certificate.")=>{if(!ok)throw Error(message)};
 function dimensions(passes,k){
   guard(Array.isArray(passes)&&passes.length>=1&&passes.length<=30,"Use 1 to 30 options.");
   const m=passes[0]?.length;
   guard(Number.isInteger(m)&&m>=1&&m<=22&&Array.from(passes).every(t=>typeof t==="string"&&t.length===m&&!/[^01?!]/.test(t)),
     "Provide one mark per situation. Use 1, 0, ? or ! for up to 22 situations.");
   guard(Number.isInteger(k)&&k>=1&&k<=3&&k<=passes.length,"Choose one to three available options.");
   return m
 }
 const hits=(p,ids,j)=>ids.some(i=>p[i][j]==="1");
 function evaluate(passes,k){
   const m=dimensions(passes,k),rows=[],ids=[];
   function build(i){
     if(ids.length===k){
       const bits=Array.from({length:m},(_,j)=>Number(hits(passes,ids,j)));
       rows.push({ids:ids.slice(),bits,covered:bits.reduce((x,y)=>x+y,0)});return
     }
     for(let j=i;j<=passes.length-k+ids.length;j++){
       ids.push(j);build(j+1);ids.pop()
     }
   }
   build(0);
   return rows
 }
 const safe=x=>{const v=Number(x);guard(Number.isSafeInteger(v),"Exact weights exceed the supported size.");return v};
 const positive=x=>Number.isSafeInteger(x)&&x>0;
 const gcd=(a,b)=>{while(b)[a,b]=[b,a%b];return a};
 function unique(rows){
   const keep=new Map();
   for(const r of rows){
     const pattern=r.bits.join("");
     if(!keep.has(pattern))keep.set(pattern,r)
   }
   return [...keep.values()]
 }
 // Solve max sum(y) subject to each checklist covering at most 1 weight of
 // situations y. A dictionary keeps only the nonbasic columns, including
 // slacks which leave the basis. All entries share the positive divisor d.
 function optimize(rows,m){
   const n=rows.length,cols=Array.from({length:m},(_,i)=>i);
   const basis=rows.map((_,i)=>m+i);
   const A=rows.map(r=>[...r.bits.map(BigInt),1n]);
   A.push([...Array(m).fill(-1n),0n]);
   let d=1n,work=0;
   for(;;){
     let e=-1,l=-1;
     for(let j=0;j<m;j++)if(A[n][j]<0n&&(e<0||cols[j]<cols[e]))e=j;
     if(e<0)break;
     for(let i=0;i<n;i++)if(A[i][e]>0n){
       const t=l<0?-1n:A[i][m]*A[l][e]-A[l][m]*A[i][e];
       if(t<0n||t===0n&&basis[i]<basis[l])l=i
     }
     guard(l>=0);
     const pivot=A[l][e];
     work+=(n+1)*(m+1);
     guard(work<=5000000,"Search limit reached. Reduce the number of situations. No optimum certified.");
     for(let i=0;i<=n;i++){
       if(i===l)continue;
       const b=A[i][e];
       if(b===0n&&pivot===d)continue;
       for(let j=0;j<=m;j++){
         if(j===e)continue;
         const a=A[i][j]*pivot-A[l][j]*b;
         guard(a%d===0n);A[i][j]=a/d
       }
       A[i][e]=-b
     }
     A[l][e]=d;d=pivot;
     [cols[e],basis[l]]=[basis[l],cols[e]]
   }
   const x=rows.map(()=>0n),y=cols.map(()=>0n);
   for(let i=0;i<n;i++)if(basis[i]<m)y[basis[i]]=A[i][m];
   for(let j=0;j<m;j++)if(cols[j]>=m)x[cols[j]-m]=A[n][j];
   const g=[...x,...y,d].reduce(gcd);
   return {numerator:safe(d/g),denominator:safe(A[n][m]/g),
     plans:x.flatMap((v,i)=>v?[{ids:rows[i].ids,weight:safe(v/g)}]:[]),
     scenarios:y.map(v=>safe(v/g))}
 }

 function verify(passes,k,solution){
   const rows=evaluate(passes,k),m=passes[0].length;
   const {plans,scenarios,numerator,denominator}=solution;
   guard(positive(denominator)&&(positive(numerator)||numerator===0)&&numerator<=denominator);
   guard(Array.isArray(scenarios)&&scenarios.length===m&&Array.from(scenarios).every(x=>x===0||positive(x)));
   guard(Array.isArray(plans)&&plans.length>0&&plans.length<=rows.length);
   const sum=values=>values.reduce((a,b)=>a+BigInt(b),0n);
   guard(sum(scenarios)===BigInt(denominator));
   const valid=new Set(rows.map(r=>r.ids.join(",")));
   for(const {ids,weight} of plans){
     guard(positive(weight)&&Array.isArray(ids)&&ids.length===k&&Array.from(ids).every(Number.isInteger)&&valid.delete(ids.join(",")))
   }
   guard(sum(plans.map(t=>t.weight))===BigInt(denominator));
   const achieved=scenarios.map((_,j)=>plans.reduce((a,b)=>a+(hits(passes,b.ids,j)?b.weight:0),0));
   const upper=rows.map(r=>scenarios.reduce((a,b,j)=>a+b*r.bits[j],0));
   guard(Math.min(...achieved)===numerator&&Math.max(...upper)===numerator,
     "The proposed schedule and upper bound disagree.");
   return {achieved,upper}
 }
 function solve(passes,k){
   const rows=evaluate(passes,k),m=passes[0].length;
   const all=rows.find(r=>r.covered===m);
   const missing=Array.from({length:m},(_,j)=>j).find(j=>!passes.some(p=>p[j]==="1"));
   let solution;
   if(all||missing!==undefined){
     const first=all||rows.reduce((a,b)=>a.covered>=b.covered?a:b);
     solution={numerator:all?1:0,denominator:1,plans:[{ids:first.ids,weight:1}],
       scenarios:first.bits.map((_,i)=>Number(i===(missing??0)))}
   }else solution=optimize(unique(rows),m);
   verify(passes,k,solution);
   return solution
 }
 // Count equal-sized multisets of behaviors with repetition, ignoring order.
 function scarcity(rows,n,threshold){
   const patterns=unique(rows).map(r=>r.bits),b=patterns.length,m=patterns[0].length;
   const known={length:n,patterns:b};
   if(n>40||b>600)return {...known,limited:true};
   let all=1;
   for(let j=1;j<=n;j++){
     all=all*(b+j-1)/j;
     if(all>150000)return {...known,limited:true}
   }
   if(n*m*all>24000000)return {...known,limited:true};
   let checked=0,optimal=0;
   const coverage=Array(m).fill(0);
   function visit(left,first){
     if(!left){checked++;if(coverage.every(x=>x>=threshold))optimal++;return}
     for(let i=first;i<b;i++){
       const v=patterns[i];
       for(let j=0;j<m;j++)coverage[j]+=v[j];
       visit(left-1,i);
       for(let j=0;j<m;j++)coverage[j]-=v[j]
     }
   }
   visit(n,0);guard(checked===all&&optimal>0);
   return {...known,optimal,all}
 }
 function analyze(passes,k){
   const rows=evaluate(passes,k);
   const solution=solve(passes,k);
   const {ids,covered}=rows.reduce((a,b)=>a.covered>=b.covered?a:b);
   const counts=rows[0].bits.map((_,j)=>rows.reduce((a,b)=>a+b.bits[j],0));
   const optimistic=passes.some(s=>/[?!]/.test(s))?solve(passes.map(s=>s.replace(/[?!]/g,"1")),k):null;
   const uniform={numerator:Math.min(...counts),denominator:rows.length};
   const rarity=scarcity(rows,solution.denominator,solution.numerator);
   return {solution,uniform,fixed:{ids,covered},optimistic,rarity}
 }
 const api=Object.freeze({solve,verify,analyze,evaluate});
 if(typeof module==="object"&&module.exports)module.exports=api;else window.Rotation=api
})();
