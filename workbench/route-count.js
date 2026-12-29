// Exact terminal counts for fixed sequences of numeric moves. No source labels.
;(()=>{
 "use strict";
 const invalid=()=>{throw Error("Check the numeric amounts, capacities, positive step costs and budget.")};
 function integer(x,min,max){if(!Number.isInteger(x)||x<min||x>max)invalid()}
 function shape(obj,keys){
   if(!obj||typeof obj!=="object"||Array.isArray(obj)||Object.keys(obj).length!==keys.length||
      keys.some(k=>!Object.hasOwn(obj,k)))invalid()
 }
 function list(v,min,max){
   if(!Array.isArray(v))invalid();
   integer(v.length,min,max);
   if(Object.keys(v).length!==v.length)invalid();
   for(let i=0;i<v.length;i++)if(!Object.hasOwn(v,i))invalid()
 }
 function check(d,s){
   shape(d,["cap","moves","base"]);list(d.cap,1,8);list(d.moves,0,8);
   const n=d.cap.length;
   for(const v of d.cap)integer(v,1,99);
   for(const c of [d.base,s]){
     shape(c,["start","min","limit"]);integer(c.limit,0,60);
     for(const q of [c.start,c.min]){
       list(q,n,n);q.forEach((v,j)=>integer(v,0,d.cap[j]))
     }
   }
   for(const m of d.moves){
     shape(m,["cost","take","give"]);integer(m.cost,1,60);list(m.give,1,2);
     for(const q of [m.take,...m.give]){list(q,n,n);for(const x of q)integer(x,0,99)}
   }
 }
 // Each allowed outcome is possible after every earlier outcome. For a fixed
 // prefix, each coordinate's least and greatest amounts remain attainable.
 // They need not occur together. Availability, overflow and goal checks are
 // each universal coordinatewise inequalities, so no joint state is needed.
 function count(d,s=d?.base){
   check(d,s);
   const n=d.cap.length,moves=d.moves.map(({cost,take,give})=>({
     cost,take,
     lo:take.map((x,j)=>Math.min(...give.map(v=>v[j]))-x),
     hi:take.map((x,j)=>Math.max(...give.map(v=>v[j]))-x)
   }));
   const stats={states:1,transitions:0,peak:1};
   const unknown=()=>({status:"unknown",reason:"Too many route states or steps for this device. Reduce the budget or enabled actions. No partial counts reported."});
   let wins=0n,dead=0n,best=null,pending=1;
   const layers=Array.from({length:s.limit+1},()=>new Map()),groups=new Map();
   // Bounded bytes make an injective key: used mask, lower bounds, upper bounds.
   // Prefix digits encode canonical move indices 0..7 for a deterministic witness.
   layers[0].set(String.fromCharCode(0,...s.start,...s.start),{count:1n,word:""});
   const next=new Array(2*n);
   // Strictly positive costs give an acyclic traversal, even with no-op moves.
   // Aggregate prefix multiplicity before expansion. No early depth limit.
   for(const [spent,layer] of layers.entries()){
     for(const [key,prefix] of layer){
       layer.delete(key);pending--;
       const mask=key.charCodeAt(0);
       if(s.min.every((goal,j)=>key.charCodeAt(1+j)>=goal)){
         wins+=prefix.count;
         if(best===null)best=spent;
         const g=groups.get(mask);
         if(!g)groups.set(mask,{mask,count:prefix.count,cost:spent,word:prefix.word});
         else{
           g.count+=prefix.count;
           if(spent===g.cost&&prefix.word<g.word)g.word=prefix.word
         }
         continue
       }
       let live=false;
       for(let i=0;i<moves.length;i++){
         if(++stats.transitions>500000)return unknown();
         const m=moves[i],time=spent+m.cost;
         if(time>s.limit)continue;
         let safe=true;
         for(let j=0;j<n;j++){
           const low=key.charCodeAt(1+j),high=key.charCodeAt(1+n+j);
           if(low<m.take[j]||high+m.hi[j]>d.cap[j]){safe=false;break}
           next[j]=low+m.lo[j];next[j+n]=high+m.hi[j]
         }
         if(!safe)continue;
         live=true;
         const id=String.fromCharCode(mask|(1<<i),...next);
         const found=layers[time].get(id),word=prefix.word+i;
         if(found){
           found.count+=prefix.count;
           if(word<found.word)found.word=word
         }else{
           if(++stats.states>100000||++pending>20000)return unknown();
           stats.peak=Math.max(stats.peak,pending);
           layers[time].set(id,{count:prefix.count,word})
         }
       }
       if(!live)dead+=prefix.count
     }
   }
   const result=[...groups.values()].sort((a,b)=>a.mask-b.mask)
     .map(g=>({...g,count:g.count.toString(),word:Array.from(g.word,Number)}));
   return {status:"complete",wins:wins.toString(),dead:dead.toString(),best,groups:result,stats}
 }
 const api=Object.freeze({count});
 if(typeof module==="object"&&module.exports)module.exports=api;else window.RouteCount=api
})();
