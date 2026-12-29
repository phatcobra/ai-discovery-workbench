// Read-only sensitivity analysis of a completed, verified FlowLoop run.
// No source fields, user wording or task labels enter the comparison.
;(()=>{
 "use strict";
 const node=typeof module==="object"&&module.exports;
 const R=node?require("./rotation"):window.Rotation;
 const K=node?require("./flow-kernel"):window.FlowKernel;
 const check=(v,msg="Incomplete discovery round.")=>{if(!v)throw Error(msg)};
 function compare(run,index,k){
   check(Number.isInteger(k)&&k>=1&&k<=3&&Number.isInteger(index)&&index>=0&&index<run.rounds.length);
   const r=run.rounds[index],m=r.validation.length;
   check(m>=1&&m<=12);
   const eligible=[],missingPrior=[];
   function include(x,bits,admitted){
     check(bits.length===m&&Array.from(bits).every(v=>v===0||v===1));
     const sum=bits.reduce((a,b)=>a+b,0);
     if(!sum||sum/m<r.settings.minimum)return false;
     eligible.push({id:x.id,admitted,pattern:bits.join("")});
     return true
   }
   // Earlier admissions are rechecked in BOTH arms, never with their old scores.
   for(const earlier of run.rounds.slice(0,index))for(const x of earlier.rows){
     if(x.decision!=="accepted")continue;
     const bits=r.validation.map(s=>+K.verify(r.d,x.program,s).pass);
     if(!include(x,bits,true))missingPrior.push(x.id)
   }
   for(const x of r.rows){
     if(x.cheap)continue;
     check(x.checked===m+r.probes.length);
     if(!x.pass)continue;
     const admitted=x.decision==="accepted";
     if(include(x,x.validation,admitted))check(admitted||["duplicate","correlated","mechanism"].includes(x.decision));
   }
   const columns=Array.from({length:m},(_,j)=>j);
   function assess(rows){
     // Equivalent columns of evidence per program are interchangeable for OR coverage.
     const patterns=new Map();
     for(const x of rows)if(!patterns.has(x.pattern))patterns.set(x.pattern,x.id);
     const passes=[...patterns.keys()],codes=[...patterns.values()];
     const covered=columns.filter(j=>passes.some(bits=>bits[j]==="1"));
     const result={codes,passes,covered};
     if(!passes.length)return {...result,fixed:[],hits:0,floor:null};
     if(passes.length>30)return {...result,limited:true};
     const size=Math.min(k,passes.length);
     const list=R.evaluate(passes,size).reduce((a,b)=>a.covered>=b.covered?a:b);
     const floor=R.solve(passes,size);
     return {...result,fixed:list.ids.map(i=>codes[i]),hits:list.covered,floor}
   }
   const kept=eligible.filter(x=>x.admitted);
   const archive=assess(kept),all=assess([...kept,...eligible.filter(x=>!x.admitted)]);
   const lost=all.covered.filter(j=>!archive.covered.includes(j)).map(j=>({
     caseIndex:j,witness:all.codes[all.passes.findIndex(bits=>bits[j]==="1")]
   }));
   return {archive,all,lost,missingPrior,absent:columns.filter(j=>!all.covered.includes(j))}
 }
 const api=Object.freeze({compare});
 if(node)module.exports=api;else window.DiversityCost=api
})();
