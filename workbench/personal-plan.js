// Integer quantities and additive measurements only. All decimals stay in base ten.
;(()=>{
  "use strict";
  const node=typeof module==="object" && module.exports;
  const core=node?require("./evidence-core"):window.EvidenceCore;
  const limits={metrics:5,items:8,blocks:40,space:50000,shown:6,rounds:12,scenarios:6};
  const version="personal-plan-1";
  function check(ok,message="Invalid plan file."){if(!ok)throw Error(message)}
  function exact(obj,keys){
    check(obj && typeof obj==="object" && !Array.isArray(obj) &&
      Object.keys(obj).length===keys.length && keys.every(k=>Object.hasOwn(obj,k)));
  }
  function name(s,field){
    check(typeof s==="string" && s.length<=80 && !/[\x00-\x1f]/.test(s),"Check "+field+" (up to 80 characters).");
    const n=s.normalize("NFKC").replace(/\p{Cf}/gu,"").trim().replace(/\s+/g," ");
    check(n && n.length<=80,"Enter "+field+".");return n
  }
  function decimal(s,field){
    check(typeof s==="string" && s.length<=24 && /^[+-]?(?:\d{1,12}(?:\.\d{0,9})?|\.\d{1,9})$/.test(s.trim()),
      field+" needs a number. Use up to 12 whole digits and 9 decimal places, with a decimal point and no units.");
    return s.trim()
  }
  function units(s){
    const [w,f=""]=s.replace(/^[+-]/,"").split(".");
    return BigInt((w||"0")+f.padEnd(9,"0"))*(s.startsWith("-")?-1n:1n)
  }
  function display(n){
    const s=(n<0n?-n:n).toString().padStart(10,"0");
    return (n<0n?"-":"")+s.slice(0,-9)+("."+s.slice(-9)).replace(/0+$/,"").replace(/\.$/,"")
  }
  function quantity(s,field){
    check(typeof s==="string" && /^\d{1,4}$/.test(s),field+" must be a whole number from 0 to 9999.");
    return String(Number(s))
  }
  function prepare(raw){
    exact(raw,["title","metrics","items","goal","direction","blocks"]);
    const title=raw.title===""?"":name(raw.title,"a plan name");
    check(Array.isArray(raw.metrics)&&raw.metrics.length&&raw.metrics.length<=limits.metrics,"Use 1–5 measurements.");
    const metrics=Array.from(raw.metrics,(m,j)=>{
      exact(m,["name","op","target"]);
      const label=name(m.name,"a name for measurement "+(j+1));
      check(["<=","=",">=",""].includes(m.op),"Choose a limit or No limit.");
      if(!m.op)check(m.target==="","Clear the unused target for "+label+".");
      return {name:label,op:m.op,target:m.op?decimal(m.target,label+" target"):""}
    });
    const {goal,direction}=raw;
    check(Number.isInteger(goal)&&goal>=0&&goal<metrics.length&&["min","max"].includes(direction),"Choose what to optimize.");
    check(Array.isArray(raw.items)&&raw.items.length&&raw.items.length<=limits.items,"Use 1–8 items.");
    const items=Array.from(raw.items,(a,i)=>{
      exact(a,["name","min","max","values"]);
      const label=name(a.name,"a name for item "+(i+1));
      const min=quantity(a.min,label+" minimum"),max=quantity(a.max,label+" maximum");
      check(+min<=+max,label+" minimum exceeds its maximum.");
      check(Array.isArray(a.values)&&a.values.length===metrics.length,"Fill every measurement for "+label+".");
      return {name:label,min,max,values:metrics.map((m,j)=>decimal(a.values[j],label+" · "+m.name))}
    });
    for(const list of [items,metrics])check(new Set(list.map(x=>x.name.toLowerCase())).size===list.length,"Give each item and each measurement a unique name.");
    check(Array.isArray(raw.blocks)&&raw.blocks.length<=limits.blocks,"Use at most 40 excluded mixes.");
    const blocks=Array.from(raw.blocks,q=>{
      check(Array.isArray(q)&&q.length===items.length&&Array.from(q).every(n=>Number.isInteger(n)&&n>=0&&n<=9999),"Check excluded quantities.");
      return q.slice()
    });
    check(new Set(blocks.map(q=>q.join())).size===blocks.length,"Remove duplicate exclusions.");
    const size=items.reduce((n,a)=>n*BigInt(+a.max-Number(a.min)+1),1n);
    check(size<=BigInt(limits.space),size+" mixes exceed the 50,000 limit. Narrow the quantity ranges and run again. No mixes were tested.");
    return {title,metrics,items,goal,direction,blocks}
  }
  // Rebuild each displayed witness independently of the incremental totals.
  function witness(plan,counts){
    const {items,metrics}=plan;
    check(Array.isArray(counts)&&counts.length===items.length&&items.every((a,i)=>Number.isInteger(counts[i])&&counts[i]>=+a.min&&counts[i]<=+a.max),"Quantities outside this plan.");
    const totals=metrics.map((_,j)=>display(items.reduce((sum,a,i)=>sum+BigInt(counts[i])*units(a.values[j]),0n)));
    const failed=metrics.flatMap((m,j)=>m.op&&core.assess([m],[totals[j]],"Recomputed totals").status!=="pass"?[j]:[]);
    const blocked=plan.blocks.some(q=>q.join()===counts.join());
    return {counts:counts.slice(),totals,failed,blocked,ok:!blocked&&!failed.length}
  }
  function solve(raw){
    const plan=prepare(raw),{metrics,items,goal,direction}=plan;
    const low=items.map(a=>+a.min),high=items.map(a=>+a.max),q=low.slice();
    const weights=items.map(a=>a.values.map(units));
    const totals=metrics.map((_,j)=>q.reduce((n,v,i)=>n+BigInt(v)*weights[i][j],0n));
    const reset=weights.map((row,i)=>row.map(v=>v*BigInt(low[i]-high[i])));
    const targets=metrics.map(m=>m.op?units(m.target):0n),exclusions=new Set(plan.blocks.map(c=>c.join()));
    const failures=metrics.map(()=>0),top=[],misses=metrics.map(()=>null);
    let tested=0,passed=0,blocked=0,tied=0;
    const better=(a,b)=>direction==="min"?a<b:a>b;
    for(;;){
      tested++;
      if(exclusions.size&&exclusions.has(q.join()))blocked++;
      else{
        let ok=true;
        for(let j=0;j<metrics.length;j++){
          const a=totals[j],b=targets[j],op=metrics[j].op;
          if(op==="<="?a>b:op===">="?a<b:op==="="?a!==b:false){
            ok=false;failures[j]++;
            const gap=a>b?a-b:b-a;
            if(!misses[j]||gap<misses[j].gap)misses[j]={gap,counts:q.slice(),values:totals.slice()}
          }
        }
        if(ok){
          passed++;
          const score=totals[goal];
          if(!top.length||better(score,top[0].score))tied=1;
          else if(score===top[0].score)tied++;
          let pos=top.length;
          while(pos&&better(score,top[pos-1].score))pos--;
          if(pos<limits.shown){
            top.splice(pos,0,{score,counts:q.slice(),values:totals.slice()});
            if(top.length>limits.shown)top.pop()
          }
        }
      }
      let i=q.length-1;
      for(;i>=0;i--){
        const wrap=q[i]===high[i],delta=wrap?reset[i]:weights[i];
        for(let j=0;j<totals.length;j++)totals[j]+=delta[j];
        q[i]=wrap?low[i]:q[i]+1;
        if(!wrap)break
      }
      if(i<0)break
    }
    check(tested===items.reduce((n,a)=>n*(+a.max-Number(a.min)+1),1),"Incomplete search.");
    function verify(row,j){
      if(!row)return null;
      const w=witness(plan,row.counts);
      check(!w.blocked && (j==null?w.ok:w.failed.includes(j)) && w.totals.every((v,k)=>v===display(row.values[k])),"Independent calculation failed.");
      return w
    }
    return {plan,tested,passed,blocked,tied,failures,best:top.map(row=>verify(row)),misses:misses.map(verify)}
  }
  function restore(file){
    exact(file,["version","runs"]);
    check(file.version===version&&Array.isArray(file.runs)&&file.runs.length&&file.runs.length<=limits.rounds,"Choose a saved numeric plan with 1–12 rounds.");
    return Array.from(file.runs,(run,i)=>{
      const fresh=solve(run.plan);
      check(JSON.stringify(fresh)===JSON.stringify(run),"Round "+(i+1)+" no longer matches its recalculated results.");
      return fresh
    })
  }
  // Stage one commits a sub-mix. Only the final quantities must meet each
  // condition. Every condition must have a completion without discarding units.
  function commit(raw,scenarios,prune=true){
    check(typeof prune==="boolean");
    const plan=prepare(raw),{items,metrics,goal,direction}=plan;
    check(Array.isArray(scenarios)&&scenarios.length>=1&&scenarios.length<=limits.scenarios,
      "Enter one to six possible changes.");
    const seen=new Set();
    const cases=[plan,...Array.from(scenarios,(row,k)=>{
      check(Array.isArray(row)&&row.length===metrics.length,"Fill one row per change.");
      let changed=false;
      const rules=metrics.map((m,j)=>{
        if(row[j]==="")return m;
        check([">=","<="].includes(m.op),"Change only a minimum or maximum.");
        const target=decimal(row[j],"Change "+(k+1)+" · "+m.name);
        const diff=units(target)-units(m.target);
        check(m.op===">="?diff>=0n:diff<=0n,"Change "+(k+1)+" relaxes "+m.name+". Keep the original limit or tighten it.");
        if(diff)changed=true;
        return {...m,target}
      });
      check(changed,"Tighten at least one limit in change "+(k+1)+" or remove it.");
      const id=rules.map(r=>r.op?String(units(r.target)):"").join();
      check(!seen.has(id),"Two changes have the same targets.");seen.add(id);
      return {...plan,metrics:rules}
    })];
    const lo=items.map(a=>+a.min),span=items.map((a,i)=>+a.max-lo[i]+1);
    let size=1;
    const stride=span.map(v=>{const n=size;size*=v;return n});
    const decode=n=>lo.map((v,i)=>v+Math.floor(n/stride[i])%span[i]);
    const weights=items.map(a=>a.values.map(units)),blocked=new Set(plan.blocks.map(x=>x.join()));
    const targets=cases.map(c=>c.metrics.map(m=>m.op?units(m.target):null));
    const lookup=cases.map(()=>new Int32Array(size).fill(-1));
    const cost=[],counts=new Int32Array(size),sign=direction==="min"?1n:-1n;
    for(let n=0;n<size;n++){
      const q=decode(n);
      counts[n]=q.reduce((s,x)=>s+x,0);
      if(blocked.size&&blocked.has(q.join()))continue;
      const sums=metrics.map((_,j)=>q.reduce((s,x,i)=>s+BigInt(x)*weights[i][j],0n));
      cost[n]=sums[goal]*sign;
      targets.forEach((t,k)=>{
        if(metrics.every((m,j)=>m.op===">="?sums[j]>=t[j]:m.op==="<="?sums[j]<=t[j]:m.op==="="?sums[j]===t[j]:true))lookup[k][n]=n
      })
    }
    // Reject padded finishes. If a proper sub-mix satisfies this same
    // situation at equal or better value then extra units buy nothing.
    // Propagate prefix minima through even infeasible/blocked grid points.
    if(prune)for(const arr of lookup){
      const best=arr.slice();
      for(let n=0;n<size;n++){
        let pick=-1;
        for(let i=0;i<span.length;i++){
          const h=stride[i];
          if(Math.floor(n/h)%span[i]===0)continue;
          const v=best[n-h];
          if(v>=0&&(pick<0||cost[v]<cost[pick]))pick=v
        }
        if(pick>=0&&(arr[n]<0||cost[pick]<=cost[n])){
          best[n]=pick;arr[n]=-1
        }
      }
    }
    // A multidimensional suffix minimum. The cheapest extension of q is q
    // itself or the cheapest extension of one of its immediate successors.
    for(let n=size-1;n>=0;n--)for(let i=0;i<span.length;i++){
      const h=stride[i];
      if(Math.floor(n/h)%span[i]===span[i]-1)continue;
      for(const arr of lookup){
        const a=arr[n],b=arr[n+h];
        if(b>=0&&(a<0||cost[b]<cost[a]||(cost[b]===cost[a]&&b<a)))arr[n]=b
      }
    }
    const infeasible=lookup.flatMap((arr,k)=>arr[0]===-1?[k]:[]);
    if(infeasible.length)return {infeasible,frontier:[],cases,optimal:[],tested:size};
    const optimal=lookup.map(arr=>display(sign*cost[arr[0]]));
    const best=new Map();
    for(let n=0;n<size;n++){
      let loss=0n,ok=true;
      for(const arr of lookup){
        if(arr[n]<0){ok=false;break}
        const penalty=cost[arr[n]]-cost[arr[0]];
        if(penalty>loss)loss=penalty
      }
      const prev=best.get(counts[n]);
      if(ok&&(!prev||prev.loss>loss))best.set(counts[n],{n,loss})
    }
    let last=null;
    const frontier=[];
    for(const [total,{n,loss}] of [...best].sort((a,b)=>b[0]-a[0])){
      if(last!==null&&loss>=last)continue;
      last=loss;
      const start=decode(n);
      const row={units:total,regret:display(loss),counts:start,
        // Large ranges can give thousands of trade-offs. Check the full
        // arithmetic only as each detail is opened or exported.
        get finals(){
          return lookup.map((arr,k)=>{
            const w=witness(cases[k],decode(arr[n]));
            check(w.ok&&w.counts.every((v,i)=>v>=start[i])&&units(w.totals[goal])*sign===cost[arr[n]],
              "A completion failed its independent calculation.");
            return w
          })
        }};
      frontier.push(row)
    }
    return {infeasible,frontier:frontier.reverse(),cases,optimal,tested:size}
  }
  function lunch(){
    // The budget alone excludes counts above these bounds. Up to six
    // cartons in total. Whole kits A stay excluded for alternative plans.
    const inventory=[[12,0,0,30],[0,16,0,13],[0,0,16,10],[8,8,0,26],[8,0,8,24],[0,10,10,15]];
    const plan={title:"Community lunch · alternatives",goal:3,direction:"min",blocks:[],
      metrics:["Wraps","Fruit portions","Drinks","Cost ($)","Cartons"].map((name,j)=>({
        name,op:j<3?">=":"<=",target:["24","24","24","110","6"][j]})),
      items:inventory.map((v,i)=>({name:"BCDEFG"[i],min:"0",max:String(Math.min(6,Math.floor(110/v[3]))),
        values:[...v,1].map(String)}))};
    const scenarios=["28","36","36","100","5"].map((value,i)=>plan.metrics.map((_,j)=>i===j?value:""));
    return {plan,scenarios}
  }
  const api=Object.freeze({limits:Object.freeze(limits),version,prepare,solve,restore,commit,lunch,verify:(raw,q)=>witness(prepare(raw),q)});
  if(node)module.exports=api;else window.PersonalPlan=api
})();
