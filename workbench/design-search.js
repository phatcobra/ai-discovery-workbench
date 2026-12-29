// Enumerate combinations of user-defined mechanisms, then plan the next measurements.
;(()=>{
  "use strict";
  const node=typeof module==="object"&&module.exports;
  const core=node?require("./evidence-core"):window.EvidenceCore;
  const crypto=node?require("node:crypto").webcrypto:window.crypto;
  const version="choice-search-1";
  function check(ok,msg="This search file or its rules changed."){if(!ok)throw Error(msg)}
  function exact(x,keys){
    check(x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k)))
  }
  function clean(x,n,field){
    check(typeof x==="string"&&x.length<=n,"Check "+field+" (up to "+n+" characters).");
    const s=x.normalize("NFKC").replace(/\p{Cf}/gu,"").replace(/\s+/g," ").trim();
    check(s&&s.length<=n,"Enter "+field+".");return s
  }
  function unique(items,lo,hi,field){
    check(Array.isArray(items)&&items.length>=lo&&items.length<=hi,"Enter "+lo+" to "+hi+" "+field+".");
    const list=Array.from(items,x=>clean(x,100,field));
    check(new Set(list.map(x=>x.toLowerCase())).size===list.length,"Remove duplicate "+field+".");
    return list
  }
  function prepare(input){
    exact(input,["task","test","metric","scenarios","axes","bans"]);
    const task=clean(input.task,3000,"the problem"),test=clean(input.test,2000,"the test procedure");
    const scenarios=unique(input.scenarios,1,4,"test conditions");
    exact(input.metric,["name","op","target"]);
    const [metric]=core.prepare([{...input.metric,name:clean(input.metric.name,80,"a measurement name")}]);
    check(Array.isArray(input.axes)&&input.axes.length>=2&&input.axes.length<=5,"Use 2 to 5 decisions.");
    const names=unique(input.axes.map(a=>a?.name),2,5,"decision names");
    const axes=input.axes.map((a,i)=>{
      exact(a,["name","options","change"]);
      check(typeof a.change==="boolean");
      return {name:names[i],options:unique(a.options,2,6,"choices for "+names[i]),change:a.change}
    });
    check(Array.isArray(input.bans)&&input.bans.length<=40,"Use at most 40 exclusions.");
    const bans=input.bans.map(b=>{
      check(Array.isArray(b)&&[1,2].includes(b.length),"Exclude a choice or a pair of choices.");
      const entries=Array.from(b,item=>{
        check(Array.isArray(item)&&item.length===2&&item.every(n=>Number.isInteger(n)&&n>=0));
        const [i,j]=item;
        check(i<axes.length&&j<axes[i].options.length,"Check excluded choices.");
        return [i,j]
      }).sort((a,b)=>a[0]-b[0]);
      check(entries.length===1||entries[0][0]!==entries[1][0],"A forbidden pair needs two different decisions.");
      return entries
    });
    check(new Set(bans.map(x=>JSON.stringify(x))).size===bans.length,"Remove a repeated exclusion.");
    return {task,test,metric,scenarios,axes,bans}
  }
  function freeze(x){
    if(x&&typeof x==="object"&&!Object.isFrozen(x)){
      for(const v of Object.values(x))freeze(v);
      Object.freeze(x)
    }
    return x
  }
  async function digest(v){
    check(crypto?.subtle,"Open the downloaded page, localhost or trusted HTTPS to lock this search.");
    const d=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(v)));
    return [...new Uint8Array(d)].map(n=>n.toString(16).padStart(2,"0")).join("")
  }
  const trusted=new WeakSet();
  function keep(s){trusted.add(s);return freeze(s)}
  async function start(raw){
    const rules=prepare(raw);
    const lock=await digest([version,rules]);
    return keep({version,rules,lock,head:lock,entries:[]})
  }
  function reason(r,indices){
    for(const b of r.bans)if(b.every(([i,j])=>indices[i]===j)){
      return "Forbidden · "+b.map(([i,j])=>r.axes[i].name+" = "+r.axes[i].options[j]).join(" + ")
    }
    if(indices.some(Boolean)){
      const i=r.axes.findIndex((a,i)=>a.change&&!indices[i]);
      if(i!==-1)return "Must change "+r.axes[i].name+"."
    }
    return ""
  }
  function observation(r,entry){
    const {id,scenario,value,source}=entry;
    check(typeof id==="string"&&/^[0-5](\.[0-5]){1,4}$/.test(id),"Choose a plan.");
    const indices=id.split(".").map(Number);
    check(indices.length===r.axes.length&&indices.every((v,i)=>v<r.axes[i].options.length)&&!reason(r,indices),
      "This plan is missing or excluded.");
    check(Number.isInteger(scenario)&&scenario>=0&&scenario<r.scenarios.length,"Choose a test condition.");
    const note=clean(source,500,"the observation source");
    check(typeof value==="string"&&value.trim(),"Enter a measurement.");
    const score=core.assess([r.metric],[value],note);
    check(score.status==="pass"||score.status==="fail");
    return {id,scenario,value:value.trim(),source:note,status:score.status}
  }
  async function append(s,entry){
    check(trusted.has(s)&&s.entries.length<1000,"Check the file or start a new search after 1,000 observations.");
    exact(entry,["id","scenario","value","source"]);
    const record=observation(s.rules,entry);
    const hash=await digest([s.head,record]);
    return keep({...s,head:hash,entries:[...s.entries,{...record,hash}]})
  }
  async function restore(raw){
    exact(raw,["version","rules","lock","head","entries"]);
    check(raw.version===version&&Array.isArray(raw.entries)&&raw.entries.length<=1000);
    let s=await start(raw.rules);
    check(raw.lock===s.lock&&JSON.stringify(raw.rules)===JSON.stringify(s.rules));
    for(const item of raw.entries){
      exact(item,["id","scenario","value","source","status","hash"]);
      const {id,scenario,value,source}=item;
      s=await append(s,{id,scenario,value,source});
      check(JSON.stringify(item)===JSON.stringify(s.entries.at(-1)))
    }
    check(raw.head===s.head);
    return s
  }
  function features(row){
    const f=[];
    row.indices.forEach((v,i)=>{
      f.push(i+"."+v);
      for(let j=0;j<i;j++)f.push(j+"."+row.indices[j]+"/"+i+"."+v)
    });
    return f
  }
  function coverage(rows){return new Set(rows.flatMap(features))}
  // One smallest set for each combination of conditions. Only explicitly
  // observed passes can cover a condition. At most 2^4 masks.
  function conditional(rows,scenarios){
    const ways=new Map([[0,[]]]);
    for(const row of rows){
      if(row.why||row.status==="conflict")continue;
      const passes=row.checks.reduce((v,status,i)=>status==="pass"?v|(1<<i):v,0);
      if(!passes)continue;
      for(const [covered,used] of [...ways]){
        const union=covered|passes,old=ways.get(union);
        if(!old||old.length>used.length+1)ways.set(union,[...used,row])
      }
    }
    const plans=ways.get((1<<scenarios.length)-1);
    if(!plans)return null;
    return {plans,byCondition:scenarios.map((_,i)=>plans.find(x=>x.checks[i]==="pass"))}
  }
  function analyze(s){
    check(trusted.has(s),"Reopen a saved search before using it.");
    const r=s.rules,measurements=new Map();
    for(const item of s.entries){
      if(!measurements.has(item.id))measurements.set(item.id,r.scenarios.map(()=>new Set()));
      measurements.get(item.id)[item.scenario].add(item.status)
    }
    let control;
    const eligible=[],blocked=[];
    function enumerate(indices){
      if(indices.length<r.axes.length){
        r.axes[indices.length].options.forEach((_,j)=>enumerate([...indices,j]));return
      }
      const id=indices.join("."),why=reason(r,indices);
      const values=indices.map((n,i)=>r.axes[i].options[n]);
      const checks=r.scenarios.map((_,i)=>{
        const observed=measurements.get(id)?.[i];
        return !observed?.size?"unknown":observed.size>1?"conflict":observed.has("fail")?"fail":"pass"
      });
      const status=why?"blocked":checks.includes("conflict")?"conflict":checks.includes("fail")?"fail":
        checks.every(x=>x==="pass")?"pass":checks.includes("pass")?"partial":"unknown";
      const row={id,values,status,indices,checks,why};
      if(!indices.some(Boolean))control=row;else (why?blocked:eligible).push(row)
    }
    enumerate([]);
    // Same test budget for a list-order comparison. Each mechanism choice and
    // cross-decision pair is a feature. Previously attempted plans remain seen.
    const tested=eligible.filter(x=>x.status!=="unknown");
    if(!control.why)tested.push(control);
    const unseen=eligible.filter(x=>x.status==="unknown");
    const before=coverage(tested),seen=new Set(before);
    const next=eligible.filter(x=>x.status==="partial").slice(0,4);
    const left=4-next.length;
    const first=unseen.slice(0,left);
    const firstGain=coverage([...tested,...first]).size-before.size;
    const candidates=unseen.map(row=>({row,keys:features(row)}));
    for(let i=0;i<left&&candidates.length;i++){
      let best=-1,gain=-1;
      candidates.forEach(({keys},j)=>{
        let n=0;for(const k of keys)if(!seen.has(k))n++;
        if(n>gain){gain=n;best=j}
      });
      const [{row,keys}]=candidates.splice(best,1);
      next.push(row);for(const k of keys)seen.add(k)
    }
    return {control,eligible,blocked,next,first,firstGain,gain:seen.size-before.size,
      conditional:conditional([control,...tested.filter(x=>x!==control)],r.scenarios),
      proven:eligible.filter(x=>x.status==="pass")}
  }
  const api=Object.freeze({start,append,restore,analyze,prepare});
  if(node)module.exports=api;else window.DesignSearch=api
})();
