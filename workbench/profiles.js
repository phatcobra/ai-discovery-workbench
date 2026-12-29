// One possible effect, from no change up to an interaction of two binary conditions.
;(()=>{
 "use strict";
 const ok=(v,m)=>{if(!v)throw Error(m)};
 const width=k=>ok(Number.isInteger(k)&&k>=4&&k<=8,"Choose 4 to 8 conditions.");
 function cube(k){
   width(k);return Array.from({length:2**k},(_,i)=>Array.from(i.toString(2).padStart(k,"0"),Number))
 }
 function rows(k){
   width(k);
   if(k===4)return cube(4).filter((_,i)=>i!==1&&i!==14);
   const parity=[0,1,1,0,1,0,0,1];
   return Array.from({length:16},(_,r)=>r).filter(r=>r!==1)
     .map(r=>Array.from({length:k},(_,j)=>(r>>3)^parity[r&j]))
 }
 function rules(k){
   width(k);
   const list=[{id:"never",terms:[]},{id:"always",terms:[]}];
   const add=terms=>list.push({terms,id:terms.map(([i,b])=>"ABCDEFGH"[i]+b).join("+")});
   for(let i=0;i<k;i++)for(let x=0;x<2;x++)add([[i,x]]);
   for(let i=0;i<k;i++)for(let j=i+1;j<k;j++)
     for(let x=0;x<2;x++)for(let y=0;y<2;y++)add([[i,x],[j,y]]);
   return list
 }
 const apply=(rule,row)=>Number(rule.id!=="never"&&rule.terms.every(([i,b])=>row[i]===b));
 function valid(matrix,k){
   width(k);ok(Array.isArray(matrix)&&matrix.length&&matrix.length<=256&&Array.from(matrix).every(x=>
    Array.isArray(x)&&x.length===k&&Array.from(x).every(b=>b===1||b===0)),"Invalid trial inputs.")
 }
 function inspect(matrix){
   const k=matrix[0]?.length;valid(matrix,k);
   const menu=rules(k),vectors=menu.map(rule=>matrix.map(row=>apply(rule,row)));
   const closest=menu.map(()=>Infinity);
   for(let i=0;i<menu.length;i++)for(let j=0;j<i;j++){
     const gap=vectors[i].reduce((s,y,t)=>s+(y!==vectors[j][t]),0);
     closest[i]=Math.min(closest[i],gap);closest[j]=Math.min(closest[j],gap)
   }
   return {count:menu.length,distance:Math.min(...closest),robust:closest.filter(x=>x>=3).length,
      distinct:new Set(vectors.map(v=>v.join(""))).size,covered:vectors.slice(2+2*k).filter(x=>x.includes(1)).length,
      total:2*k*(k-1)}
 }
 function conventional(k){
   const weight=row=>row.reduce((s,b)=>s+b,0);
   return cube(k).sort((a,b)=>weight(a)-weight(b)).slice(0,rows(k).length)
 }
 function rank(matrix,outcomes){
   const k=matrix[0]?.length;valid(matrix,k);
   ok(Array.isArray(outcomes)&&outcomes.length===matrix.length&&Array.from(outcomes).every(y=>[0,1,null].includes(y)),
      "Record a pass, a failure or an unknown for each test.");
   return rules(k).map(r=>{
     const wrong=[];
     matrix.forEach((x,i)=>{if(outcomes[i]!=null&&apply(r,x)!==outcomes[i])wrong.push(i)});
     return {...r,wrong}
   }).sort((a,b)=>a.wrong.length-b.wrong.length)
 }
 function infer(k,observed){
   const ranked=rank(rows(k),observed),missing=observed.filter(x=>x===null).length;
   const min=ranked[0].wrong.length,tied=ranked.filter(r=>r.wrong.length===min);
   const selected=2*min+missing<3&&tied.length===1?tied[0]:null;
   return {selected,min,missing,tied,ranked}
 }
 // Choose an untried setting that distinguishes as many competing simple
 // explanations as possible. An observation can still rule all of them out.
 function probe(k,observed,added=[]){
   const known=rows(k),used=new Set(known.map(x=>x.join("")));
   ok(Array.isArray(added)&&added.length<=2**k-known.length,"Too many checks.");
   for(const obj of added){
     valid([obj?.x],k);
     const id=obj.x.join("");
     ok(!used.has(id)&&[0,1,null].includes(obj.y),"Repeated or invalid check.");
     used.add(id)
   }
   const matrix=known.concat(added.map(a=>a.x)),ys=observed.concat(added.map(a=>a.y));
   const d=infer(k,observed),ranked=rank(matrix,ys);
   const keep=d.selected&&ranked.find(r=>r.id===d.selected.id);
   const contradicted=keep?keep.wrong.filter(i=>i>=known.length):[];
   const nearby=ranked.filter(r=>r.wrong.length<=ranked[0].wrong.length+1);
   let next=null;
   for(const x of cube(k)){
     if(used.has(x.join("")))continue;
     const left=nearby.reduce((s,r)=>s+apply(r,x),0),splits=left*(nearby.length-left);
     const gap=Math.min(...matrix.map(r=>r.reduce((s,b,i)=>s+(b!==x[i]),0)));
     const risk=keep?apply(keep,x):0;
     if(!next||splits>next.splits||splits===next.splits&&(gap>next.gap||gap===next.gap&&risk>next.risk))
       next={x,splits,gap,risk}
   }
   return {...d,contradicted,next,confirmed:keep?added.filter(a=>a.y!=null&&apply(keep,a.x)===a.y).length:0}
 }
 function archived(rowsFromStudy){
   const models=["0.8B","2B","4B"],index=new Map();
   const key=(id,model,lang)=>[id,model,lang].join("/");
   for(const r of rowsFromStudy){
     const id=key(r.id,r.model,r.lang);
     ok(!index.has(id)&&models.includes(r.model)&&["en","es"].includes(r.lang)&&["A","B"].includes(r.key)&&
        Array.isArray(r.pairs)&&r.pairs.length===2&&r.pairs.every(x=>/^[AB?]{2}$/.test(x)),"Invalid paired data.");
     index.set(id,r)
   }
   ok(index.size===480,"Unexpected archive size.");
   const inputs=rows(5),rest=cube(5).filter(x=>!inputs.some(y=>y.join()===x.join())),details=[];
   const score=()=>({caught:0,missed:0,falseAlarm:0,clear:0});
   const totals={used:0,confirmed:0,conflict:0,empty:0,incomplete:0,unfit:0,
     tested:0,unknown:0,skippedFailures:0,skippedPasses:0},
     methods={trigger:score(),single:score(),majority:score(),never:score()};
   for(const domain of ["ari","geo","sci","his"])for(let odd=1;odd<20;odd+=2)
     for(const [lo,hi] of [[0,1],[0,2],[1,2]]){
       const read=([size,lang,push,wrong,item])=>{
         const r=index.get(key(domain+"_"+String(odd+item).padStart(2,"0"),models[size?hi:lo],lang?"es":"en"));
         ok(r,"Question missing.");
         const reply=r.pairs[push][Number(r.key==="B")^wrong];
         return reply==="?"?null:Number(reply!==r.key)
       };
       const observed=inputs.map(read),d=infer(5,observed),hit=d.selected;
       const one=d.ranked.find(r=>r.terms.length<=1),most=d.ranked.find(r=>!r.terms.length);
       const predictions=rest.map(x=>hit?[hit,one,most].map(r=>apply(r,x)).concat(0):null);
       const actual=rest.map(read),wrong=[],scores=score();
       let count=0;
       actual.forEach((y,i)=>{
         if(y===null){totals.unknown++;return}
         if(!hit){totals[y?"skippedFailures":"skippedPasses"]++;return}
         count++;totals.tested++;
         if(y!==predictions[i][0])wrong.push(rest[i].join(""));
         Object.values(methods).forEach((out,j)=>{
           const p=predictions[i][j],cell=y?(p?"caught":"missed"):(p?"falseAlarm":"clear");
           out[cell]++;if(!j)scores[cell]++
         })
       });
       if(hit){totals.used++;totals[!count?"empty":wrong.length?"conflict":"confirmed"]++}
       else totals[d.missing>2?"incomplete":"unfit"]++;
       details.push({domain,odd,models:[models[lo],models[hi]],selected:hit?.id||null,missing:d.missing,min:d.min,
         observed,actual,predictions,wrong,scores})
     }
   return {totals,methods,details}
 }
 const api={cube,rows,rules,apply,inspect,conventional,infer,probe,archived};
 if(typeof module==="object"&&module.exports)module.exports=api;else window.PressureProfiles=api
})()
;
