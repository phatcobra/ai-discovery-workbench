// Plain signed literals. Each positive/negative pair occupies consecutive slots.
// Rules are one-way. Only recorded observations and rules enter inference.
;(()=>{
"use strict";
const requireInput=(ok,why)=>{if(!ok)throw Error(why)};
const lit=x=>Number.isInteger(x)&&x>0&&x<=512;
function prepare({facts,rules},watch){
  requireInput(Array.isArray(facts)&&facts.length<=512&&facts.every(lit),"Check the initial observations.");
  requireInput(Array.isArray(rules)&&rules.length<=256&&rules.every(r=>Array.isArray(r)&&r.length>=2&&r.length<=9&&r.every(lit)),"Check the rule inputs.");
  const opposite=x=>x%2?x+1:x-1;
  const atom=x=>x%2?x:x-1;
  function closure(extra,trace=false){
    const got=new Uint8Array(513);
    const via=trace?new Map():null;
    const conflicts=[];
    let change=false;
    function put(x,rule){
      if(got[x])return;
      if(got[opposite(x)])conflicts.push(atom(x));
      got[x]=1;change=true;
      if(trace)via.set(x,rule)
    }
    for(const f of facts)put(f,null);
    for(const x of extra)put(x,null);
    do{
      change=false;
      scan:for(const r of rules){
        const e=r[r.length-1];
        if(got[e])continue;
        for(let i=0;i<r.length-1;i++)if(!got[r[i]])continue scan;
        put(e,r)
      }
    }while(change);
    return {got,conflicts,via}
  }
  function verdict(state,x){
    if(state.conflicts.length)return "conflict";
    if(state.got[x])return "yes";
    if(state.got[opposite(x)])return "no";
    return "open"
  }
  const initial=closure([],true);
  const available=x=>!initial.got[x]&&!initial.got[opposite(x)]&&(!watch||watch.has(x));
  const candidates=[...new Set(rules.flatMap(r=>r.slice(0,-1)).map(atom))].filter(available).sort((a,b)=>a-b);
  const cache=new Map();
  function trials(a,b){
    const key=a*513+(b||0);
    if(!cache.has(key)){
      const changes=b?[[a,b],[a,b+1],[a+1,b],[a+1,b+1]]:[[a],[a+1]];
      cache.set(key,changes.map(extra=>({extra,state:closure(extra)})))
    }
    return cache.get(key)
  }
  function inspect(q){
    requireInput(lit(q),"Missing claim.");
    const base=verdict(initial,q);
    const result={base,probes:[],first:null};
    if(base!=="open")return result;
    const last=new Set(rules.filter(r=>atom(r[r.length-1])===atom(q)).flatMap(r=>r.slice(0,-1)).map(atom));
    const ids=candidates.filter(x=>x!==atom(q));
    const singles=new Map();
    const decisive=x=>x==="yes"||x==="no";
    function consider(a,b){
      const outcomes=trials(a,b).map(({extra,state})=>{
        const end=verdict(state,q);
        const minimal=decisive(end)&&(!b||(singles.get(extra[0])==="open"&&singles.get(extra[1])==="open"));
        if(!b)singles.set(extra[0],end);
        return {extra,end,minimal}
      });
      const sides=new Set(outcomes.map(z=>z.end));
      const separates=sides.size===2&&sides.has("yes")&&sides.has("no");
      const direct=last.has(a)&&(!b||last.has(b));
      const required=!b||[a,b].every(x=>new Set([singles.get(x),singles.get(x+1)]).size!==2||
        ![singles.get(x),singles.get(x+1)].every(decisive));
      const record={ids:b?[a,b]:[a],outcomes,direct,separates,proper:separates&&required};
      result.probes.push(record);
      if(!result.first&&record.proper)result.first=record
    }
    for(const x of ids)consider(x);
    for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++)consider(ids[i],ids[j]);
    return result
  }
  return {initial,verdict,inspect,closure,atom,opposite}
}
if(typeof module==="object"&&module.exports)module.exports={prepare};
else window.FactLab={prepare};
})();
