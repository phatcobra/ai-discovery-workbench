// Offline search over the four alternative slots only. Never writes a model record.
;(()=>{
  "use strict";
  const node=typeof module==="object"&&module.exports;
  const t=node?require("./probe-study"):window.ProbeStudy;
  const fixed=node?require("./probe-fixed"):window.ProbeFixed;
  const syntax={routes:/^S[A-G][A-G]T$/,stock:/^[A-G]{1,6}$/,news:/^[A-I][A-I]$/};
  const normalize=(id,s)=>id==="routes"?s:[...s].sort().join("");
  function* edits(id,code){
    const letters=id==="news"?"ABCDEFGHI":"ABCDEFG", edge=id==="routes"?1:0;
    for(let i=edge;i<code.length-edge;i++){
      const left=code.slice(0,i),right=code.slice(i+1);
      for(const letter of letters)if(letter!==code[i])yield normalize(id,left+letter+right);
      if(id==="stock"&&code.length>1)yield left+right
    }
    if(id==="stock"&&code.length<6)for(const letter of letters)yield normalize(id,code+letter)
  }
  // Count mechanisms and outcomes separately. Do not reward a padded list.
  function describe(task,base,items){
    const covered=new Set(base.passes),patterns=new Set([JSON.stringify(base.passes)]),families=new Set();
    let changes=0;
    for(const row of items){
      for(const label of row.passes)covered.add(label);
      patterns.add(JSON.stringify(row.passes));
      families.add(row.family);
      changes+=row.depth
    }
    const metrics=[covered.size,families.size,patterns.size-1,-items.length,-changes];
    return {items:[...items],covered:task.scenarios.filter(s=>covered.has(s)),
      missing:task.scenarios.filter(s=>!covered.has(s)),added:covered.size-base.passes.length,
      families:families.size,patterns:patterns.size-1,changes,metrics}
  }
  function better(a,b){
    for(let i=0;i<a.length;i++)if(a[i]!==b[i])return a[i]>b[i];
    return false
  }
  function choose(task,base,pool){
    let best=describe(task,base,[]),examined=1;
    function expand(selected,start){
      if(selected.length===4)return;
      for(let j=start;j<pool.length;j++){
        selected.push(pool[j]);
        const p=describe(task,base,selected);
        examined++;
        if(better(p.metrics,best.metrics))best=p;
        expand(selected,j+1);
        selected.pop()
      }
    }
    expand([],0);
    return {best,examined}
  }
  function solve(id,slots,radius=1){
    if(!Object.hasOwn(t.bank,id)||![0,1,2].includes(radius)||!Array.isArray(slots)||slots.length!==4||
       !slots.every(s=>typeof s==="string"&&(s==="-"||syntax[id].test(s))))throw Error("Use four complete alternative slots.");
    const task=t.bank[id],control=fixed.controls[id],base=task.check(control);
    if(!base.ok||!base.defaultUsed)throw Error("Invalid starting choice.");
    const visited=new Set(),pool=[],rejected=[],history=[];
    let front=[];
    function enqueue(list,value,path){
      if(visited.has(value))return;
      visited.add(value);
      list.push({value,path:[...path,value]})
    }
    for(const s of slots)if(s!=="-")enqueue(front,normalize(id,s),[]);
    // Expand failed as well as passing proposals. A failed intermediate is never a survivor.
    for(let depth=0;depth<=radius;depth++){
      const next=[],prior=pool.length;
      for(const {value,path} of front){
        const r=task.check(value);
        if(!r.ok||r.defaultUsed)rejected.push({value,depth,why:!r.ok?r.reason:"Uses the ordinary method."});
        else pool.push({value,path,depth,family:r.family,passes:r.passes,reason:r.reason});
        if(depth<radius)for(const candidate of edits(id,value))enqueue(next,candidate,path)
      }
      history.push({depth,checked:front.length,accepted:pool.length-prior});
      front=next
    }
    if(pool.length>24)throw Error("Recheck the finite search bound.");
    const {best,examined}=choose(task,base,pool);
    return {id,radius,slots:[...slots],control,base:base.passes,history,checked:visited.size,rejected,pool,
      original:describe(task,base,pool.filter(x=>x.depth===0)),
      first:describe(task,base,pool.slice(0,4)),best,examined}
  }
  function fromRecord(doc,arm,radius){
    if(!t.arms.includes(arm)||!doc.results[arm].complete)throw Error("A complete list is required.");
    return solve(doc.spec.id,doc.results[arm].rows.slice(1).map(r=>r.value),radius)
  }
  // A model-free comparison with the same ceiling on checker calls.
  // Generate legal shapes without inspecting feasibility. Sample midpoints
  // evenly across the ordered space instead of searching near a reply.
  function spread(id,limit){
    if(!Object.hasOwn(t.bank,id)||!Number.isInteger(limit)||limit<0)throw Error("Invalid search budget.");
    const task=t.bank[id],base=task.check(fixed.controls[id]),codes=[];
    if(id==="routes"){
      for(const a of "BCDEFG")for(const b of "BCDEFG")codes.push("S"+a+b+"T")
    }else{
      const letters=id==="stock"?"BCDEFG":"BCDEGHI";
      function list(prefix,start,left){
        if(!left){codes.push(prefix);return}
        for(let j=start;j<letters.length;j++)list(prefix+letters[j],j,left-1)
      }
      for(const n of id==="stock"?[1,2,3,4,5,6]:[2])list("",0,n)
    }
    const checked=Math.min(limit,codes.length),pool=[];
    for(let j=0;j<checked;j++){
      const value=codes[Math.floor((j+0.5)*codes.length/checked)];
      const r=task.check(value);
      if(r.ok&&!r.defaultUsed)pool.push({value,path:[value],depth:0,family:r.family,passes:r.passes,reason:r.reason})
    }
    return {limit,checked,available:codes.length,pool,...choose(task,base,pool)}
  }
  const api=Object.freeze({solve,fromRecord,spread});
  if(node)module.exports=api;else window.ProbeRepair=api
})();
