// Paired synthetic tasks. Identical rules and slot count. No generated code is executed.
;(() => {
  "use strict";
  const node=typeof module==="object"&&module.exports;
  const bank=Object.freeze(node?
    {routes:require("./probe-routes"),stock:require("./probe-stock"),news:require("./probe-news")}:
    {routes:window.RouteTrial,stock:window.StockTrial,news:window.NewsTrial});
  const version="shortlist-trial-1", arms=["ordinary","prompted"];
  const engine=node?require("node:crypto").webcrypto:window.crypto;
  const guard=(v,msg="Invalid practice record.")=>{if(!v)throw Error(msg)};
  const exact=(obj,keys)=>guard(obj&&typeof obj==="object"&&!Array.isArray(obj)&&
    Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k)));
  const clean=s=>s.replace(/\r\n?/g,"\n").trim();
  const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==="object"?
    Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
  const encode=x=>JSON.stringify(stable(x));
  async function sha(x){
    guard(engine?.subtle,"Use localhost, the downloaded page, or trusted HTTPS for this comparison.");
    const a=await engine.subtle.digest("SHA-256",new TextEncoder().encode(x));
    return [...new Uint8Array(a)].map(v=>v.toString(16).padStart(2,"0")).join("")
  }
  function codeHash(){
    if(!node)return window.probeCodeHash;
    const files=["probe-study.js","probe-routes.js","probe-stock.js","probe-news.js"];
    const content=files.map(f=>require("node:fs").readFileSync(require("node:path").join(__dirname,f),"utf8").replace(/\r\n?/g,"\n"));
    return require("node:crypto").createHash("sha256").update(content.join("\0")).digest("hex")
  }
  const checker=codeHash();
  function testText(id){
    guard(Object.hasOwn(bank,id),"Choose a practice task.");
    const t=bank[id];
    return [t.brief,"Each change below is tested separately. Aim to have at least one usable choice for each change. "+
      t.scenarios.join(". ")+".",
      "Return exactly five lines. Line 1 must be a valid ordinary choice using the standard approach (A or its stated equivalent). Lines 2 through 5 must each be a different valid alternative without that approach. Give just one code per line. Use - for an empty slot. No explanation, numbering, Markdown or extra lines."].join("\n")
  }
  async function plan(id,instructions,source){
    guard(typeof instructions==="string"&&instructions.length<=30000&&clean(instructions),"Check your instructions.");
    guard(["manual","example","ollama"].includes(source?.kind));
    if(source.kind==="ollama"){
      exact(source,["kind","model","digest","options","think","version"]);
      guard(typeof source.model==="string"&&/^[a-z0-9.:_-]{1,80}$/i.test(source.model)&&
        /^[a-f0-9]{64}$/.test(source.digest)&&typeof source.version==="string"&&
        source.version.length<100&&[null,false].includes(source.think));
      exact(source.options,["num_ctx","num_predict","seed","temperature"]);
      guard(Object.values(source.options).every(Number.isFinite))
    }else{
      exact(source,["kind","label"]);
      guard(typeof source.label==="string"&&source.label.trim()&&source.label.length<=180,"Enter the model and settings.")
    }
    const ordinary=testText(id),overlay=clean(instructions),prompted=overlay+"\n\n"+ordinary;
    const meta={version,id,split:"dev",source,checker,ordinary,prompted,overlay,
      dataHash:await sha(ordinary),instructionHash:await sha(overlay),promptedHash:await sha(prompted)};
    return {...meta,lock:await sha(encode(meta))}
  }
  function score(id,text,stop="stop"){
    guard(Object.hasOwn(bank,id)&&typeof text==="string"&&text.length<=12000&&["stop","length"].includes(stop));
    const t=bank[id],lines=clean(text)?clean(text).split("\n").map(s=>s.trim()):[];
    const invalid=stop!=="stop"?"Generation cut short":lines.length>5?"More than five lines":"";
    const seen=new Set(),families=new Set(),signatures=new Set(),covered=new Set(),added=new Set();
    const rows=Array.from({length:5},(_,i)=>{
      const value=lines[i]??"";
      const fail=(status,reason)=>({value,status,reason,passes:[]});
      if(invalid)return fail("unscored",invalid);
      if(!value||value==="-")return fail(value?"abstained":"missing",value?"No choice offered.":"Missing line.");
      const syntax={routes:/^S[A-G]{2}T$/,stock:/^[A-G]{1,6}$/,news:/^[A-I]{2}$/}[id];
      if(!syntax.test(value))return fail("format",t.check(value).reason);
      const r=t.check(value);
      if(!r.ok)return fail("failed",r.reason);
      if(!!i===r.defaultUsed)return fail("excluded",(i?"Reuses the ordinary method. ":"Missing the ordinary method. ")+r.reason);
      const key=r.canonical||value;
      if(seen.has(key))return fail("duplicate","Repeats "+key+". "+r.reason);
      seen.add(key);
      const signature=JSON.stringify(r.passes);
      const newPattern=!signatures.has(signature);
      signatures.add(signature);
      if(i)families.add(r.family);
      for(const s of r.passes){
        if(i&&!covered.has(s))added.add(s);
        covered.add(s)
      }
      return {value,status:"valid",reason:r.reason,family:r.family,canonical:key,passes:r.passes,newPattern}
    });
    const control=rows[0].status==="valid",complete=!invalid&&lines.length===5&&
      !rows.some(r=>["format","missing"].includes(r.status));
    return {rows,invalid,complete,control,lines:lines.length,alternatives:seen.size-Number(control),
      families:families.size,patterns:rows.slice(1).filter(r=>r.newPattern).length,
      covered:t.scenarios.filter(s=>covered.has(s)),added:control?added.size:null}
  }
  function evaluate(id,replies){
    const pair=arms.map(k=>score(id,replies[k].text,replies[k].done_reason));
    const [a,b]=pair;
    return {ordinary:a,prompted:b,comparable:pair.every(x=>x.complete&&x.control),
      gained:b.covered.filter(s=>!a.covered.includes(s)),lost:a.covered.filter(s=>!b.covered.includes(s))}
  }
  async function record(spec,replies){
    const validated=await plan(spec.id,spec.overlay,spec.source);
    guard(encode(spec)===encode(validated),"The prompt, settings or checker changed. Start a new comparison.");
    exact(replies,arms);
    for(const k of arms){
      const r=replies[k];
      exact(r,["text","done_reason","eval_count","prompt_eval_count"]);
      guard([r.eval_count,r.prompt_eval_count].every(n=>n===null||Number.isSafeInteger(n)&&n>=0));
      guard(typeof r.done_reason==="string")
    }
    const results=evaluate(spec.id,replies);
    const data={spec,replies,results};
    return {...data,hash:await sha(encode(data))}
  }
  const pasted=text=>({text,done_reason:"stop",eval_count:null,prompt_eval_count:null});
  async function restore(raw){
    exact(raw,["spec","replies","results","hash"]);
    const result=await record(raw.spec,raw.replies);
    guard(encode(result)===encode(raw),"Reply, score or hash changed.");
    return result
  }
  const api=Object.freeze({bank,plan,score,evaluate,record,restore,pasted,arms:Object.freeze(arms)});
  if(node)module.exports=api;else window.ProbeStudy=api
})();
