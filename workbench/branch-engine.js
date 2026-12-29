// Learn bounded conditional plans from observed outcomes. Programs are values, never source code.
;(()=>{
  "use strict";
  const version="observed-plan-1";
  const limits={signals:3,actions:5,cases:32,runs:8,changes:3,trials:2000,parents:16,shown:6};
  const demand=(ok,message="This saved plan is inconsistent.")=>{if(!ok)throw Error(message)};
  const exact=(obj,keys)=>demand(obj&&typeof obj==="object"&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k)));
  const key=x=>x.normalize("NFKC").replace(/\p{Cf}/gu,"").trim().replace(/\s+/gu," ").toLowerCase();
  function label(raw,n,field){
    demand(typeof raw==="string"&&raw.length<=n&&key(raw),"Enter "+field+" (up to "+n+" characters).");
    return raw.trim()
  }
  function names(xs,lo,hi,field){
    demand(Array.isArray(xs)&&xs.length>=lo&&xs.length<=hi,"Use "+lo+" to "+hi+" "+field+"s.");
    const ns=Array.from(xs,(v,i)=>label(v,600,field+" "+(i+1)));
    demand(new Set(ns.map(key)).size===ns.length,"Give each "+field+" a different name.");return ns
  }
  function values(xs,n,field){
    demand(Array.isArray(xs)&&xs.length===n,"One number per signal is required.");
    return Array.from(xs,(v,i)=>{
      demand(typeof v==="string"&&v.length<=24&&/^[+-]?(?:\d{1,12}(?:\.\d{0,6})?|\.\d{1,6})$/.test(v.trim()),
        field+", signal "+(i+1)+" needs a number with up to 12 whole digits and 6 decimal places.");
      return v.trim()
    })
  }
  function numeric(s){
    const [whole,part=""]=s.replace(/^[+-]/,"").split(".");
    return (s.startsWith("-")?-1n:1n)*BigInt((whole||"0")+part.padEnd(6,"0"))
  }
  function prepare(input){
    exact(input,["goal","signals","actions","cases"]);
    const goal=label(input.goal,1800,"a question");
    const signals=names(input.signals,1,limits.signals,"signal"),actions=names(input.actions,2,limits.actions,"choice");
    demand(Array.isArray(input.cases)&&input.cases.length>=2&&input.cases.length<=limits.cases,"Add 2 to "+limits.cases+" situations.");
    const cases=Array.from(input.cases,(c,i)=>{
      exact(c,["name","values","outcomes"]);
      const name=label(c.name,160,"a label or source for situation "+(i+1));
      demand(Array.isArray(c.outcomes)&&c.outcomes.length===actions.length&&Array.from(c.outcomes).every(x=>["yes","no","?"].includes(x)),"Choose worked, failed or unknown for every option.");
      return {name,values:values(c.values,signals.length,"Situation "+(i+1)),outcomes:c.outcomes.slice()}
    });
    demand(new Set(cases.map(c=>key(c.name))).size===cases.length,"Use distinct situation labels so you can trace each observation.");
    return {goal,signals,actions,cases}
  }

  // A leaf names an action by index. An internal node holds a measured signal,
  // a learned cut point, a lower subplan, and an upper subplan.
  const leaf=t=>Number.isInteger(t);
  const count=t=>leaf(t)?0:1+count(t[2])+count(t[3]);
  function format(task,t,prefix=""){
    if(leaf(t))return prefix+task.actions[t];
    return prefix+"If "+task.signals[t[0]]+" ≤ "+t[1]+"\n"+format(task,t[2],prefix+"   ")+"\n"+prefix+"Otherwise\n"+format(task,t[3],prefix+"   ")
  }
  function compile(t){
    if(leaf(t))return t;
    return [t[0],numeric(t[1]),compile(t[2]),compile(t[3])]
  }
  function run(compiled,x){
    while(!leaf(compiled))compiled=compiled[x[compiled[0]]<=compiled[1]?2:3];
    return compiled
  }
  function predict(task,t,raw){
    const inputs=values(raw,task.signals.length,"New situation"),x=inputs.map(numeric),trace=[];
    while(!leaf(t)){
      const [f,cut,left,right]=t,lower=x[f]<=numeric(cut);
      trace.push(task.signals[f]+" · "+inputs[f]+(lower?" ≤ ":" > ")+cut);
      t=lower?left:right
    }
    return {inputs,choice:task.actions[t],index:t,trace}
  }
  function change(tree,path,split){
    if(!path.length)return split;
    const [slot,...more]=path,next=tree.slice();next[slot]=change(tree[slot],more,split);
    return next
  }
  // Produce one additional condition per child, only where the parent still misses.
  // Cuts come from distinct observations reaching that leaf, excluding the maximum.
  function* mutations(parent,task,xs){
    const regions=new Map(),program=compile(parent.tree);
    xs.forEach((x,i)=>{
      let p=program;const path=[];
      while(!leaf(p)){const k=x[p[0]]<=p[1]?2:3;path.push(k);p=p[k]}
      const id=path.join("");
      if(!regions.has(id))regions.set(id,{path,all:[],misses:[]});
      const region=regions.get(id);region.all.push(i);
      if(parent.hits[i]!=="yes")region.misses.push(i)
    });
    const order=[...regions.values()].filter(r=>r.misses.length&&r.all.length>1).sort((a,b)=>b.misses.length-a.misses.length);
    const cuts=[];
    for(const {path,all,misses} of order)for(let f=0;f<task.signals.length;f++){
      const unique=[...new Map(all.map(i=>[xs[i][f],task.cases[i].values[f]])).entries()].sort((a,b)=>a[0]<b[0]?-1:1);
      for(const [,cut] of unique.slice(0,-1))cuts.push({path,misses,f,cut})
    }
    // Interleave combinations and cuts so no early cut consumes the entire budget.
    for(let a=0;a<task.actions.length;a++)for(let b=0;b<task.actions.length;b++)if(a!==b){
      for(const {path,misses,f,cut} of cuts){
        yield {tree:change(parent.tree,path,[f,cut,a,b]),from:parent.id,region:misses,
          edit:"Split on "+task.signals[f]+" ≤ "+cut}
      }
    }
  }
  const rank=(a,b)=>b.pass-a.pass||a.fail-b.fail||a.size-b.size||a.serial-b.serial;
  function diverse(candidates,limit){
    const sorted=candidates.slice().sort(rank),picks=[],seen=new Set();
    for(const row of sorted){
      const niche=row.hits.join("|");
      if(!seen.has(niche)){picks.push(row);seen.add(niche)}
      if(picks.length===limit)return picks
    }
    for(const row of sorted){
      if(!picks.includes(row))picks.push(row);
      if(picks.length===limit)break
    }
    return picks
  }
  const matching=(p,t)=>p&&p.goal===t.goal&&JSON.stringify(p.actions)===JSON.stringify(t.actions)&&JSON.stringify(p.signals)===JSON.stringify(t.signals);
  const verified=new WeakSet();
  function seal(x){
    if(x&&typeof x==="object"&&!Object.isFrozen(x)){Object.values(x).forEach(seal);Object.freeze(x)}
    return x
  }
  function solve(input,previous=null){
    demand(!previous||verified.has(previous));
    const task=prepare(input),xs=task.cases.map(c=>c.values.map(numeric));
    const reused=matching(previous?.task,task)?previous.kept.filter(s=>s.size):[];
    const all=new Map(),byId=new Map(),steps=[],retests=[];
    let serial=0;
    function test(tree,from="",edit="",region=[]){
      const program=compile(tree),decisions=xs.map(x=>run(program,x));
      const hits=decisions.map((a,i)=>task.cases[i].outcomes[a]);
      const pass=hits.filter(h=>h==="yes").length,fail=hits.filter(h=>h==="no").length;
      serial++;
      const row={id:"P"+serial,serial,tree,from,edit,region,decisions,hits,pass,fail,unknown:hits.length-pass-fail,size:count(tree)};
      const behavior=decisions.join(","),prior=all.get(behavior);
      if(!prior||rank(row,prior)<0){all.set(behavior,row);byId.set(row.id,row);return row}
      return null
    }
    const constants=task.actions.map((_,i)=>test(i,"","Always choose "+(i+1)));
    for(const old of reused){
      const row=test(old.tree,"","Rechecked from last run · "+old.id);
      if(row)retests.push(row)
    }
    function record(trials,capped,rows){
      const best=[...all.values()].sort(rank)[0];
      steps.push({trials,capped,distinct:all.size,best:best.id,pass:best.pass,fail:best.fail,unknown:best.unknown,
        parents:rows.map(r=>r.id),complete:[...all.values()].filter(x=>x.pass===xs.length).length})
    }
    let frontier=constants.concat(retests.filter(r=>r.size<limits.changes));
    record(serial,false,frontier);
    const hasWins=task.cases.some(c=>c.outcomes.includes("yes"));
    for(let n=1;hasWins&&n<=limits.changes&&frontier.length;n++){
      const before=serial,grown=[];
      const sources=frontier.map(row=>mutations(row,task,xs));
      let active=true;
      while(active&&serial-before<limits.trials){
        active=false;
        for(const source of sources){
          const proposal=source.next();
          if(proposal.done)continue;
          active=true;
          const {tree,from,edit,region}=proposal.value,row=test(tree,from,edit,region);
          if(row&&row.size<limits.changes)grown.push(row);
          if(serial-before>=limits.trials)break
        }
      }
      if(serial===before)break;
      frontier=diverse(grown.filter(x=>all.get(x.decisions.join(","))===x&&x.pass<xs.length),limits.parents);
      record(serial-before,serial-before===limits.trials,frontier)
    }
    const kept=hasWins?diverse([...all.values()].filter(x=>x.pass),limits.shown):[];
    const trace={};
    function keep(id){
      if(!id||trace[id])return;
      const row=byId.get(id);trace[id]=row;keep(row.from)
    }
    for(const row of kept)keep(row.id);
    for(const step of steps)keep(step.best);
    const result=seal({task,constants,retests,steps,kept,trace,checked:serial,distinct:all.size});
    verified.add(result);return result
  }
  // Only trusted in-memory results can be saved. Imported files reconstruct each run
  // from observations and compare it to the recorded decisions before reuse.
  function snapshot(s){
    demand(verified.has(s));return {task:s.task,steps:s.steps,kept:s.kept}
  }
  function save(runs){
    demand(Array.isArray(runs)&&runs.length&&runs.length<=limits.runs,"Save from 1 to 8 checked runs.");
    return JSON.stringify({version,runs:runs.map(snapshot)})
  }
  function restore(raw){
    demand(typeof raw==="string"&&raw.length<3000000);
    const doc=JSON.parse(raw);exact(doc,["version","runs"]);
    demand(doc.version===version&&Array.isArray(doc.runs)&&doc.runs.length&&doc.runs.length<=limits.runs);
    const runs=[];
    for(const saved of doc.runs){
      const run=solve(saved.task,runs.at(-1));
      demand(JSON.stringify(snapshot(run))===JSON.stringify(saved),"These choices or checks changed. Rebuild from the original observations.");
      runs.push(run)
    }
    return runs
  }
  const api=Object.freeze({limits:Object.freeze(limits),prepare,solve,format,predict,save,restore});
  if(typeof module==="object"&&module.exports)module.exports=api;else window.BranchEngine=api
})();

