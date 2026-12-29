// Derived from the frozen rule-set.js reference. See RULE-SPEED.md.
// Source-blind optimization over up to three internal threshold tests.
// Keep ALL optimal partitions, including equivalent fits with different cuts.
;(()=>{
 "use strict";
 const node=typeof module==="object"&&module.exports;
 const B=node?require("./branch-engine"):window.BranchEngine;
 const check=(v,msg="Inconsistent rule calculation.")=>{if(!v)throw Error(msg)};
 const scale=1000000n;
 function parse(t){
   check(typeof t==="string"&&t.length<=24&&/^[+-]?(?:\d{1,12}(?:\.\d{0,6})?|\.\d{1,6})$/.test(t.trim()),
     "Enter each signal as a number with at most 12 whole digits and six decimal places.");
   const s=t.trim(),[u,f=""]=s.replace(/^[+-]/,"").split(".");
   return (s.startsWith("-")?-1n:1n)*(BigInt(u||"0")*scale+BigInt(f.padEnd(6,"0")))
 }
 function literal(x){
   const a=x<0n?-x:x;
   return (x<0n?"-":"")+String(a/scale)+("."+String(a%scale).padStart(6,"0")).replace(/0+$/,"").replace(/\.$/,"")
 }
 function pop(x){
   x-=(x>>>1)&0x55555555;
   x=(x&0x33333333)+((x>>>2)&0x33333333);
   return (((x+(x>>>4))&0x0f0f0f0f)*0x01010101)>>>24
 }
 function fit(input,{mode="single",budget=3}={}){
   const d=B.prepare(input);
   check(["single","difference","rank"].includes(mode),"Choose a signal type.");
   check(Number.isInteger(budget)&&budget>=0&&budget<=3,"Use at most three decisions.");
   // Only coordinates and the outcome matrix survive this projection.
   return optimize(d.cases.map(c=>c.values.map(parse)),d.cases.map(c=>c.outcomes),mode,budget)
 }
 function optimize(x,y,mode,budget){
   const n=x.length,k=y[0].length,m=x[0].length;
   const all=n===32?-1:(1<<n)-1;
   const features=x[0].map((_,i)=>[i]);
   if(mode!=="single")for(let i=0;i<m;i++)for(let j=i+1;j<m;j++)features.push([i,j]);
   // Each projection needs a strict lower rank, including unseen readings.
   // Keep equal training values so their multiplicity is counted above a tie.
   const columns=mode==="rank"?x[0].map((_,i)=>
     x.map(row=>row[i]).sort((a,b)=>a<b?-1:a>b?1:0)):null;
   function rank(value,i){
     const col=columns[i];
     let lo=0,hi=col.length;
     while(lo<hi){
       const mid=(lo+hi)>>>1;
       if(col[mid]<value)lo=mid+1;
       else hi=mid
     }
     return BigInt(lo)*scale
   }
   function vector(v){
     const z=columns?v.map(rank):v;
     return features.map(([i,j])=>j===undefined?v[i]:z[i]-z[j])
   }
   const train=x.map(vector);
   const buckets=features.map((_,j)=>{
     const groups=new Map();
     train.forEach((r,i)=>groups.set(r[j],(groups.get(r[j])||0)|(1<<i)));
     return [...groups.entries()].sort(([a],[b])=>a<b?-1:a>b?1:0)
   });
   const yes=[],no=[];
   for(let a=0;a<k;a++){
     let p=0,q=0;
     y.forEach((r,i)=>{if(r[a]==="yes")p|=1<<i;if(r[a]==="no")q|=1<<i});
     yes.push(p);no.push(q)
   }
   // Lexicographic order. A pass beats up to 32 failures. A failure
   // outweighs all three allowed tests. Scores add over disjoint leaves.
   const leaf=(mask,i)=>(33*pop(mask&yes[i])-pop(mask&no[i]))*4;
   const size=score=>(-score)&3;
   function unpack(score,total){
     const splits=size(score),hits=(score+splits)/4,pass=Math.ceil(hits/33),fail=33*pass-hits;
     return {yes:pass||0,no:fail,unknown:total-pass-fail,size:splits}
   }
   const memo=Array.from({length:budget+1},()=>new Map());
   let compared=0;
   // Score-only pass for the last decision. Precompute the ordered groups
   // once per fit. Walking groups (not rows) keeps equal readings inseparable.
   const groups=buckets.map(items=>items.map(item=>item[1]));
   const canPass=yes.reduce((a,b)=>a|b,0),mustFail=no.reduce((a,b)=>a&b,-1);
   // A group with t active rows contributes one distinct value if t>0.
   // Only repeated values can reduce the cut count from rows minus one.
   const ties=groups.flatMap(g=>g.filter(bits=>(bits&(bits-1))!==0));
   // Written only at budget 1. oneSplit never calls best recursively.
   const totals=new Int32Array(k);
   function oneSplit(mask,top){
     // No recursion in this pass. Every action's score is additive across
     // disjoint rows. Score the left side once, and subtract it for the right.
     // An oracle choosing separately per row gets 132 for any available
     // success, -4 for an unavoidable failure, otherwise 0. Pay for the cut.
     const ceiling=4*(33*pop(mask&canPass)-pop(mask&mustFail))-1;
     // Charge exactly the original comparison count even if the score
     // reaches the upper bound and later partitions can only tie.
     let cuts=groups.length*(pop(mask)-1);
     for(let i=0;i<ties.length;i++){
       const count=pop(mask&ties[i]);
       if(count>1)cuts-=count-1
     }
     compared+=cuts;
     if(compared>20000000)throw Error("Too many splits to finish. Use fewer signals or a smaller budget. No partial answer.");
     if(top>=ceiling)return top;
     for(let f=0;f<groups.length;f++){
       const positions=groups[f];
       let left=0;
       for(let j=0;j<positions.length;j++){
         const add=mask&positions[j];
         if(!add)continue;
         if(left){
           let first=-Infinity,second=-Infinity;
           for(let i=0;i<k;i++){
             const value=leaf(left,i);
             first=Math.max(first,value);
             second=Math.max(second,totals[i]-value)
           }
           top=Math.max(top,first+second-1);
           if(top>=ceiling)return top
         }
         left|=add
       }
     }
     return top
   }
   function best(mask,b){
     const old=memo[b].get(mask);
     if(old!==undefined)return old;
     let top=-Infinity;
     for(let i=0;i<k;i++){
       const value=leaf(mask,i);
       top=Math.max(top,value);
       if(b===1)totals[i]=value
     }
     if(b&&top<132*pop(mask)){
       if(b===1)top=oneSplit(mask,top);
       else visit(mask,b,(score)=>{if(score>top)top=score})
     }
     memo[b].set(mask,top);
     return top
   }
   function visit(mask,b,take){
     for(let f=0;f<buckets.length;f++){
       let l=0,previous;
       for(const [value,positions] of buckets[f]){
         const add=positions&mask;
         if(!add)continue;
         if(l){
           const r=mask^l;
           for(let a=0;a<b;a++){
             const left=best(l,a);
             // Charge slack only to the right child. Otherwise the same
             // smaller tree could be counted several times.
             if(size(left)!==a)continue;
             const right=best(r,b-1-a);
             if(++compared>20000000)throw Error("Too many splits to finish. Use fewer signals or a smaller budget. No partial answer.");
             take(left+right-1,f,previous,value,l,r,a,b-1-a)
           }
         }
         previous=value;l|=add
       }
     }
   }
   // Revisit only winning subproblems in the original order to recover all
   // tied thresholds, witness choices and exact counts.
   const built=Array.from({length:budget+1},()=>new Map());
   function pack(mask,b){
     if(built[b].has(mask))return built[b].get(mask);
     const score=best(mask,b),parts=[],actions=[];
     let count=0;
     if(!size(score)){
       for(let i=0;i<k;i++)if(leaf(mask,i)===score)actions.push(i);
       count=actions.length
     }else visit(mask,b,(value,f,lo,hi,l,r,a,c)=>{
       if(score!==value)return;
       const left=pack(l,a),right=pack(r,c);
       parts.push({f,lo,hi,left,right});count+=left.count*right.count
     });
     check(Number.isSafeInteger(count)&&count>0);
     const out={parts,actions,count,mask};
     built[b].set(mask,out);
     return out
   }
   const root=pack(all,budget),summary={...unpack(best(all,budget),n),count:root.count};
   const simplest=part=>{
     if(part.actions.length)return part.actions[0];
     const p=part.parts[0];return [p.f,literal(p.lo),simplest(p.left),simplest(p.right)]
   };
   function predict(values,{gaps=true,witness=true}={}){
     check(Array.isArray(values)&&values.length===m&&typeof gaps==="boolean"&&typeof witness==="boolean");
     const v=vector(Array.from(values,parse)),cache=new Map();
     function possible(part){
       if(cache.has(part))return cache.get(part);
       const result=new Map();
       for(const i of part.actions)result.set(i,{tree:i,mask:part.mask,min:pop(part.mask&yes[i]),max:pop(part.mask&yes[i])});
       for(const {f,lo,hi,left,right} of part.parts){
         const val=v[f];
         const route=(child,goLeft,cut)=>{
           for(const [a,p] of possible(child)){
             const prior=result.get(a);
             if(prior){
               prior.min=Math.min(prior.min,p.min);prior.max=Math.max(prior.max,p.max);
               continue
             }
             const tree=witness?[f,literal(cut),goLeft?p.tree:simplest(left),goLeft?simplest(right):p.tree]:null;
             result.set(a,{tree,mask:p.mask,min:p.min,max:p.max})
           }
         };
         if(val<=lo)route(left,true,lo);
         else{
           route(right,false,lo);
           // Any cut in [lo,hi) gives the same training partition.
           if(gaps&&val<hi)route(left,true,val)
         }
       }
       cache.set(part,result);return result
     }
     const found=possible(root),choices=[...found.keys()].sort((a,b)=>a-b);
     const outside=values.flatMap((_,i)=>v[i]<buckets[i][0][0]||v[i]>buckets[i].at(-1)[0]?[i]:[]);
     const support=choices.map(a=>[found.get(a).min,found.get(a).max]);
     const pick=choices.length===1&&!outside.length&&support[0]?.[0]>0?choices[0]:null;
     const out={choices,outside,support,pick};
     if(witness)out.examples=choices.map(action=>{
       const {tree,mask}=found.get(action);
       const indices=x.flatMap((_,j)=>mask&(1<<j)?[j]:[]);
       return {action,tree,indices,local:unpack(leaf(mask,action),indices.length)}
     });
     return out
   }
   // A diagnostic only. Look for a dispute on observed values or in a gap,
   // changing a single signal, without assigning a result to a made-up row.
   function challenge(values){
     const v=Array.from(values,parse);
     const result=predict(values,{witness:false});
     if(result.choices.length>1)return {values:values.slice(),signal:null,choices:result.choices};
     for(let i=0;i<m;i++){
       const picks=new Set(),bounds=buckets[i].map(([a])=>a);
       for(let j=0;j<bounds.length;j++){
         picks.add(bounds[j]);
         if(j){
           const a=bounds[j-1],z=bounds[j],mid=a+(z-a)/2n;
           if(mid>a)picks.add(mid)
         }
       }
       const dist=a=>a>v[i]?a-v[i]:v[i]-a;
       for(const a of [...picks].sort((a,b)=>dist(a)<dist(b)?-1:dist(a)>dist(b)?1:a<b?-1:1)){
         if(a===v[i])continue;
         const q=values.slice();q[i]=literal(a);
         const p=predict(q,{witness:false});
         if(p.choices.length>1)return {values:q,signal:i,choices:p.choices}
       }
     }
     return null
   }
   return {summary,features,mode,budget,predict,challenge}
 }
 const api=Object.freeze({fit});
 if(node)module.exports=api;else window.RuleSet=api
})();
