// Five aligned nonnegative failure magnitudes, measured in the same units.
;(()=>{
 "use strict";
 const requireIt=(ok,msg="Supply start, min, limit and five finite nonnegative miss values for each history row.")=>{if(!ok)throw Error(msg)};
 function select(d,rows){
   requireIt(Array.isArray(rows)&&rows.length<=2000,"Supply at most 2,000 aligned historical rows.");
   const seen=new Set(),pool=[],vectors=[];
   const vec=v=>Array.isArray(v)&&v.length===d.cap.length&&d.cap.every((x,i)=>Number.isInteger(v[i])&&v[i]>=0&&v[i]<=x);
   const all=Array.from(rows,(r,index)=>{
     requireIt(r&&Object.keys(r).sort().join()==="limit,min,miss,start"&&vec(r.start)&&vec(r.min)&&Number.isInteger(r.limit)&&r.limit>=0&&r.limit<=60);
     requireIt(Array.isArray(r.miss)&&r.miss.length===5&&Array.from(r.miss).every(x=>Number.isFinite(x)&&x>=0));
     const s={start:r.start.slice(),min:r.min.slice(),limit:r.limit};
     const code=JSON.stringify(s);
     requireIt(!seen.has(code),"Use one history row per distinct input. Aggregate repeated situations first.");
     seen.add(code);vectors.push(s.start.concat(s.min,s.limit));
     const value=Math.min(...r.miss);
     if(value>0)pool.push({s,value,index,code});
     return s
   });
   pool.sort((a,b)=>b.value-a.value||(a.code<b.code?-1:1));
   const top=pool.slice(0,Math.ceil(rows.length/100)),chosen=new Set(top.map(a=>a.index));
   // Of all bounds on one axis retaining the positives, the tightest excludes
   // the most negatives. Check all singles, then all pairs, before giving up.
   function separate(){
     if(!top.length||top.length===rows.length)return null;
     const cuts=[];
     for(let j=0;j<vectors[0].length;j++){
       const v=top.map(a=>vectors[a.index][j]);
       cuts.push({index:j,op:">=",value:Math.min(...v)},{index:j,op:"<=",value:Math.max(...v)})
     }
     const keep=(v,c)=>c.op===">="?v[c.index]>=c.value:v[c.index]<=c.value;
     const exact=cs=>vectors.every((v,i)=>chosen.has(i)===cs.every(c=>keep(v,c)));
     for(const c of cuts)if(exact([c]))return [c];
     for(let i=0;i<cuts.length;i++)for(let j=i+1;j<cuts.length;j++)if(exact([cuts[i],cuts[j]]))return [cuts[i],cuts[j]];
     return null
   }
   return {n:all.length,joint:pool.length,cases:top.map(a=>a.s),indices:top.map(a=>a.index),severity:top.map(a=>a.value),rule:separate(),all}
 }
 const api={select};if(typeof module==="object"&&module.exports)module.exports=api;else window.FlowResidual=api
})();
