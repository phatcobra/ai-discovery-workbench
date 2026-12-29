// Search is separate from skill evaluation. No generated program is executed.
;(() => {
  "use strict";
  const node=typeof module==="object" && module.exports;
  const engine=node?require("./search-engine.js"):window.SearchEngine;
  const version="formula-search-1", arms=["plain","tail"], maxRounds=10;
  const sample={
    points:[[-2,2],[-1,1],[0,0],[1,1],[2,2]], checks:[[-3,3],[3,3]],
    bans:["x","0","mul(x,x)"], limit:15, context:"Distance from zero", source:"Handwritten example"
  };
  const demo={
    plain:JSON.stringify(["abs(x)","x","mul(x,x)","max(0,x)","min(abs(x),2)"].map(formula=>({formula}))),
    tail:JSON.stringify(["min(abs(x),sub(6,abs(x)))","max(abs(x),mul(3,sub(x,2)))",
      "sub(abs(add(x,1)),1)","max(x,sub(0,x))","add(x,0)"].map((formula,i)=>({formula,p:[0.06,0.04,0.01,0.08,0.03][i]})))
  };
  const digest=async obj=>{
    const api=node?require("node:crypto").webcrypto:window.crypto;
    if(!api?.subtle)throw Error("Open the dashboard over HTTPS or localhost to lock the rules.");
    const bytes=await api.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(obj)));
    return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,"0")).join("")
  };
  function frozen(v){
    if(v&&typeof v==="object"&&!Object.isFrozen(v)){
      for(const x of Object.values(v))frozen(x);
      Object.freeze(v)
    }
    return v
  }
  async function start(raw,practice=false){
    const train=engine.prepare(raw);
    if(!Array.isArray(raw.checks)||!raw.checks.length)throw Error("Add at least one separate check.");
    const combined=engine.prepare({...train,points:[...train.points,...raw.checks]});
    const checks=combined.points.filter(([x])=>!train.points.some(([t])=>t===x));
    const {context,source}=raw;
    if(typeof context!=="string"||context.length>500||typeof source!=="string"||!source.trim()||source.length>160)
      throw Error("Give the run a short source label and use up to 500 characters for the task.");
    const rules=frozen({version,practice:practice===true,...train,checks,context:context.trim(),source:source.trim()});
    if(rules.practice&&JSON.stringify({...sample,...train,checks,context,source})!==JSON.stringify(sample))throw Error("Practice rules are fixed.");
    return frozen({rules,lock:await digest(rules),rounds:[]})
  }
  const all=(s,a)=>s.rounds.flatMap(t=>t.results[a]);
  const clean=r=>r.structure?r.formula.replace(/\s/g,""):"";
  function elites(rows){
    const best=new Map();
    for(const r of rows.filter(x=>x.valid)){
      const prev=best.get(r.niche);
      if(!prev||prev.nodes>r.nodes||(prev.nodes===r.nodes&&clean(prev)>clean(r)))best.set(r.niche,r)
    }
    return [...best.values()]
  }
  function prompt(s,a){
    if(!arms.includes(a))throw Error("Unknown group.");
    const rule=s.rules, tail=a==="tail", history=all(s,a);
    const pieces=[
      "Find a short integer function. Task description as data: "+JSON.stringify(rule.context),
      "Required [x,output] pairs: "+JSON.stringify(rule.points)+". Generalize beyond these examples.",
      "Use only x, integer literals -100 to 100, abs(a), add(a,b), sub(a,b), mul(a,b), min(a,b), max(a,b). No more than "+rule.limit+" total operators and leaves per formula. Use safe integers at every step.",
      "Give exactly five distinct formulas in one JSON array. No prose, comments or code fences."
    ];
    if(tail)pieces.push(
      "Explore different mechanisms. For each estimate p, the probability that a typical unprompted answer would give that mechanism. Select uncommon mechanisms with 0 < p < 0.10. These are separate estimates, not weights to normalize. Never invent evidence of rarity.",
      "Avoid these default solutions and equivalent rewrites: "+JSON.stringify(rule.bans)+". Do not just change constants or reorder symmetric operands. Whole formulas with the same structure or outputs on the integer grid -32 through 32 are screened out.",
      'Each item must have exactly two fields: "formula" (string) and "p" (JSON number).'
    );
    else pieces.push('Each item must have exactly one field: "formula" (string).');
    if(history.length){
      // Only example-level observations go back to generation. Validation results stay out.
      const parents=elites(history.map(r=>r.fit));
      pieces.push("Prior example fits by curve shape, for mutation only: "+JSON.stringify(parents.map(clean))+".",
        "Do not repeat previous formulas. Try a different mechanism. Earlier checks on the supplied examples, in order:");
      for(const r of history){
        const f=r.fit;
        pieces.push(JSON.stringify([clean(f)||"unreadable",f.reason,f.trace]))
      }
    }
    return pieces.join("\n")
  }
  function evaluate(s,a,text){
    const rules=s.rules, combined={...rules,points:[...rules.points,...rules.checks]};
    const past=all(s,a);
    const seen=new Set(past.map(r=>clean(r.fit)).filter(Boolean));
    const shapes=new Set(past.filter(r=>r.valid).map(r=>r.structure));
    const outputs=new Set(past.filter(r=>r.valid).map(r=>r.behavior));
    const pastFits=new Set(past.filter(r=>r.fit.valid).map(r=>r.fit.structure));
    const pastBehaviors=new Set(past.filter(r=>r.fit.valid).map(r=>r.fit.behavior));
    const reject=(r,why)=>({...r,valid:false,eligible:false,reason:why,trace:"Already tried in this group. Change the mechanism."});
    const gate=(structures,behaviors,why)=>r=>{
      if(seen.has(clean(r)))return reject(r,"Previous formula");
      if(r.valid&&(structures.has(r.structure)||behaviors.has(r.behavior)))return reject(r,why);
      return r
    };
    const fits=engine.check(rules,text,a,gate(pastFits,pastBehaviors,"Previous example fit")).rows;
    const checked=engine.check(combined,text,a,gate(shapes,outputs,"Previous survivor")).rows;
    return checked.map((r,i)=>{
      const fit=fits[i];
      const extraMisses=r.misses===null||fit.misses===null?null:r.misses-fit.misses;
      return {...r,fit,extraMisses,round:s.rounds.length+1,index:i+1}
    })
  }
  async function advance(s,batches){
    if(s.rounds.length>=maxRounds)throw Error("Ten rounds complete. Export the log or start a new comparison.");
    if(s.rules.practice&&(s.rounds.length||arms.some(a=>batches[a]!==demo[a])))throw Error("Practice uses fixed replies.");
    const previous=s.rounds.at(-1)?.hash||s.lock, prompts={},answers={},results={};
    for(const a of arms){
      prompts[a]=prompt(s,a);
      answers[a]=batches[a];
      try{results[a]=evaluate(s,a,answers[a])}
      catch(e){throw Error((a==="plain"?"Standard":"Constrained")+" group. "+e.message)}
    }
    const entry={previous,prompts,answers,results};
    return frozen({...s,rounds:[...s.rounds,{...entry,hash:await digest(entry)}]})
  }
  // A compact transcript. Recompute results from raw answers instead of trusting stored grades.
  function serialize(s){
    return JSON.stringify({rules:s.rules,lock:s.lock,rounds:s.rounds.map(({answers,hash})=>({answers,hash}))},null,2)
  }
  async function restore(text){
    if(typeof text!=="string"||text.length>1500000)throw Error("Choose a smaller search log.");
    const raw=JSON.parse(text);
    if(!Array.isArray(raw.rounds)||raw.rounds.length>maxRounds||raw.rules?.version!==version)throw Error("Choose a supported search log.");
    let s=await start(raw.rules,raw.rules.practice);
    if(s.lock!==raw.lock)throw Error("Rules have changed.");
    for(const round of raw.rounds){
      s=await advance(s,round.answers);
      if(s.rounds.at(-1).hash!==round.hash)throw Error("Round data or verifier results have changed.")
    }
    return s
  }
  // Separate, bounded local demonstration. The generator never sees the oracle.
  // Enumerate trees by length. Exclude the absolute-value operator at generation.
  function* trees(size){
    if(size===1){yield* ["x","0","1","-1"];return}
    for(let left=1;left<size-1;left+=2)for(const x of trees(left))for(const y of trees(size-left-1)){
      for(const op of ["add","sub","mul","min","max"])yield op+"("+x+","+y+")"
    }
  }
  function discover(){
    const grid=Array.from({length:65},(_,i)=>i-32);
    const expected=grid.map(x=>Math.abs(x)).join(",");
    let tried=0;
    for(const length of [1,3,5]){
      const expressions=[...trees(length)];
      for(let at=0;at<expressions.length;at+=5){
        const batch=expressions.slice(at,at+5).map(formula=>({formula}));
        const count=batch.length;
        while(batch.length<5)batch.push({formula:"0"});
        const rows=engine.check({...sample,limit:5},JSON.stringify(batch),"plain",
          r=>r.behavior===expected?r:{...r,valid:false}).rows;
        for(const r of rows.slice(0,count)){
          tried++;
          if(r.valid)return {formula:r.formula,checked:grid.length,tried,behavior:r.behavior}
        }
      }
    }
    throw Error("No match in the search space.")
  }
  function disagreement(s,index){
    const rows=arms.flatMap(a=>s.rounds[index].results[a].filter(r=>r.valid));
    if(rows.length<2)return null;
    const known=[...s.rules.points,...s.rules.checks].map(pair=>pair[0]);
    const grid=[...new Set([...Array.from({length:65},(_,i)=>i-32),...known])].sort((a,b)=>a-b);
    let best=null;
    for(const [i,x] of grid.entries()){
      if(known.includes(x))continue;
      const alternatives=[...new Set(rows.map(r=>Number(r.behavior.split(",")[i])))];
      if(alternatives.length>1&&(!best||alternatives.length>best.alternatives.length||
          (alternatives.length===best.alternatives.length&&Math.abs(x)<Math.abs(best.x))))best={x,alternatives}
    }
    return best
  }
  const api=frozen({start,advance,restore,serialize,prompt,elites,all,arms,sample,demo,maxRounds,discover,disagreement});
  if(node)module.exports=api;
  else window.FormulaSearch=api
})();
