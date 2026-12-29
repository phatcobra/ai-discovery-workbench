// A numerical decision boundary. Labels return only in the caller's display layer.
;(()=>{
 "use strict";
 const node=typeof module==="object"&&module.exports;
 const Count=node?require("./route-count"):window.RouteCount,F=node?require("./flow-loop"):window.FlowLoop;
 const A=node?require("./action-policy"):window.ActionPolicy,S=node?require("./flow-select"):window.FlowSelect;
 const K=node?require("./flow-kernel"):window.FlowKernel;
 const check=(v,msg="The independent calculations disagree. No result was accepted.")=>{if(!v)throw Error(msg)};
 const key=JSON.stringify,copy=v=>JSON.parse(key(v));
 function project(raw,scenario){
   const {d,problem}=F.abstract(raw);
   if(scenario!==undefined){
     const valid=v=>Array.isArray(v)&&v.length===d.cap.length&&d.cap.every((c,i)=>Number.isInteger(v[i])&&v[i]>=0&&v[i]<=c);
     check(scenario&&Object.keys(scenario).sort().join()==="limit,min,start"&&valid(scenario.start)&&valid(scenario.min)&&Number.isInteger(scenario.limit)&&scenario.limit>=0&&scenario.limit<=60,"Check quantities and budget.");
     d.base={start:scenario.start.slice(),min:scenario.min.slice(),limit:scenario.limit}
   }
   return {d,readCost:problem.readCost}
 }
 function plan(d,readCost,limit){
   const {start,min}=d.base;
   if(limit===0){
     const ok=min.every((m,i)=>start[i]>=m);
     return {status:"complete",fixed:ok?0:null,best:ok?0:null,fast:ok?{cost:0,checks:0,mask:0,steps:[{possible:[start],action:-1,next:[]}]}:null}
   }
   if(!d.moves.length)return plan(d,readCost,0);
   const anonymous={goal:"G",unit:"u",limit,readCost,
     stocks:d.cap.map((cap,i)=>({name:"s"+i,cap,start:start[i],min:min[i]})),
     actions:d.moves.map((x,i)=>({name:"a"+i,...x}))};
   try{
     const {fixed,best,fast}=A.solve(anonymous);
     if(fast)A.verify(anonymous,fast);
     return {status:"complete",fixed,best,fast}
   }catch(err){
     if(!/device limit/.test(err.message))throw err;
     return {status:"unknown",reason:err.message}
   }
 }
 // Traverse extrema in a second implementation for all lengths, including 7..60.
 // Every move is total on the reachable set or the first violation ends the check.
 function test(d,word,s=d.base){
   check(Array.isArray(word)&&word.length<=60&&Array.from(word,x=>Number.isInteger(x)&&x>=0&&x<d.moves.length).every(Boolean),"Use up to 60 enabled steps.");
   const low=s.start.slice(),high=s.start.slice();let spent=0;
   for(const [i,k] of word.entries()){
     const m=d.moves[k];spent+=m.cost;
     if(spent>s.limit)return {pass:false,reason:"budget",at:i+1,gap:spent-s.limit};
     for(let j=0;j<low.length;j++){
       if(low[j]<m.take[j])return {pass:false,reason:"stock",at:i+1,axis:j,gap:m.take[j]-low[j]};
       const values=m.give.map(x=>x[j]);
       low[j]+=Math.min(...values)-m.take[j];high[j]+=Math.max(...values)-m.take[j];
       if(high[j]>d.cap[j])return {pass:false,reason:"capacity",at:i+1,axis:j,gap:high[j]-d.cap[j]}
     }
   }
   const axis=low.findIndex((v,i)=>v<s.min[i]);
   return axis<0?{pass:true,spent,low,high}:{pass:false,reason:"target",axis,gap:s.min[axis]-low[axis]}
 }
 function census(d,readCost){
   const fixed=Count.count(d),feedback=plan(d,readCost,d.base.limit);
   if(fixed.status==="complete"&&feedback.status==="complete")check(fixed.best===feedback.fixed);
   if(fixed.status==="complete")for(const g of fixed.groups){
     const x=test(d,g.word);
     check(x.pass&&x.spent===g.cost);
     if(g.word.length<=6)check(K.verify(d,K.compile(d,g.word),d.base).pass)
   }
   return {fixed,feedback}
 }
 function boundary(d,readCost,feedback){
   if(feedback.status!=="complete")return {status:"unknown"};
   const best=feedback.best;
   const expanded=best!==null||d.base.limit===60?feedback:plan(d,readCost,60);
   if(expanded.status!=="complete")return {status:"unknown"};
   if(expanded.best===null)return {status:"no-through-60"};
   const at=expanded.best;
   if(best===null)check(at>d.base.limit);
   const enough=plan(d,readCost,at),less=at?plan(d,readCost,at-1):null;
   if(enough.status!=="complete"||less?.status==="unknown")return {status:"unknown"};
   check(enough.best===at&&(!less||less.best===null));
   return {status:"known",at,below:at?at-1:null,extra:Math.max(0,at-d.base.limit),fast:enough.fast}
 }
 // The candidate list depends on the numerical contract only. Freeze it before
 // constructing any validation data. Keep cost and counts independent of names.
 const cmp=(a,b)=>a.cost-b.cost||a.word.length-b.word.length||(key(a.word)<key(b.word)?-1:key(a.word)>key(b.word)?1:0);
 function methods(d,fixed){
   const groups=new Map();
   for(const x of fixed.groups){
     const signature=S.signatures(d,x.word),code=key(signature),old=groups.get(code);
     const count=(BigInt(old?.count||0)+BigInt(x.count)).toString();
     const winner=old&&cmp(old,x)<0?old:x;
     groups.set(code,{signature,count,cost:winner.cost,word:winner.word.slice()})
   }
   return [...groups.values()].sort(cmp).map((x,i)=>Object.freeze({...x,id:"M"+String(i+1).padStart(3,"0"),
     word:Object.freeze(x.word),signature:Object.freeze(x.signature)}))
 }
 function settings(d){
   const probes=[],seen=new Set(),pool=[],base=d.base;
   function add(list,s){
     const k=key(s);
     if(!seen.has(k)){seen.add(k);list.push(s)}
   }
   for(const step of [0,1,2,4])add(probes,{...base,limit:Math.max(0,base.limit-step)});
   d.cap.forEach((cap,i)=>{
     for(const [k,a] of [["start",-1],["start",1],["min",1]]){
       const x=copy(base);x[k][i]+=a;
       if(x[k][i]>=0&&x[k][i]<=cap)add(probes,x)
     }
   });
   for(let radius=3;radius<=60&&pool.length<12;radius++){
     for(let limit=Math.max(0,base.limit-radius);limit<=Math.min(60,base.limit+radius);limit++){
       for(const [i,c] of d.cap.entries())for(const k of ["min","start"])for(const step of [0,1,-1,2,-2]){
         const s=copy(base);s[k][i]+=step;s.limit=limit;
         if(s[k][i]>=0&&s[k][i]<=c)add(pool,s)
       }
     }
   }
   // Fixed, reproducible evenly spaced coverage. These are selection examples.
   const validation=Array.from({length:12},(_,i)=>pool[Math.floor((i+.5)*pool.length/12)]);
   check(validation.every(Boolean)&&new Set([...probes,...validation].map(x=>key(x))).size===12+probes.length);
   return {probes,validation}
 }
 function explore(d,fixed){
   if(fixed.status!=="complete"||!fixed.groups.length)return null;
   const frozen=Object.freeze(methods(d,fixed)),{probes,validation}=settings(d);
   const run=(x,all)=>all.map(s=>+test(d,x.word,s).pass);
   const rows=frozen.map(x=>{
     const vector=run(x,probes),validationVector=run(x,validation);
     return {...x,pass:true,vector,validation:validationVector,
       validity:validationVector.filter(Boolean).length/validation.length}
   });
   const [anchor,...rest]=rows,eligible=[];
   anchor.decision="reference";
   const varies=x=>x.vector.includes(0)&&x.vector.includes(1);
   for(const x of rest){
     if(rows.some(y=>y.signature.length<x.signature.length&&y.signature.every(z=>x.signature.includes(z))))x.decision="superset";
     else if(x.signature.some(k=>anchor.signature.includes(k)))x.decision="mechanism";
     else if(!x.validity)x.decision="failed-validation";
     else if(!varies(x)||!varies(anchor))x.decision="undefined";
     else eligible.push(x)
   }
   const profile=({id,pass,signature,vector,validity})=>({id,pass,signature,vector,validity});
   const marks=S.select(eligible.map(profile),[profile(anchor)],.20);
   eligible.forEach((x,i)=>Object.assign(x,marks[i]));
   for(const x of rows)x.belowTenth=10n*BigInt(x.count)<BigInt(fixed.wins);
   return {probes,validation,rows}
 }
 function audit(raw,scenario){
   const {d,readCost}=project(raw,scenario),{fixed,feedback}=census(d,readCost);
   return {d,readCost,fixed,feedback,boundary:boundary(d,readCost,feedback),search:explore(d,fixed)}
 }
 const api=Object.freeze({project,plan,test,census,boundary,explore,audit});
 if(node)module.exports=api;else window.SearchLimits=api
})();
