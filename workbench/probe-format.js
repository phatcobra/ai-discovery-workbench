// A second wire format for the same locked tests. Only code syntax is constrained.
;(()=>{
  "use strict";
  const node=typeof module==="object"&&module.exports;
  const t=node?require("./probe-study"):window.ProbeStudy;
  const engine=node?require("node:crypto").webcrypto:window.crypto;
  const version="five-codes-1";
  const adapter=node?require("node:crypto").createHash("sha256").update(
    require("node:fs").readFileSync(__filename,"utf8").replace(/\r\n?/g,"\n")).digest("hex"):window.formatCodeHash;
  const patterns={routes:"^(S[A-G][A-G]T|-)$",stock:"^([A-G]{1,6}|-)$",news:"^([A-I][A-I]|-)$"};
  const guard=x=>{if(!x)throw Error("Invalid five-slot comparison.")};
  const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==="object"?
    Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
  const encode=x=>JSON.stringify(stable(x));
  async function sha(x){
    const digest=await engine.subtle.digest("SHA-256",new TextEncoder().encode(x));
    return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,"0")).join("")
  }
  async function plan(id,instructions,source){
    const base=await t.plan(id,instructions,source);
    const format={type:"object",properties:{codes:{type:"array",minItems:5,maxItems:5,
      items:{type:"string",pattern:patterns[id]}}},required:["codes"],additionalProperties:false};
    const last=base.ordinary.lastIndexOf("\n")+1;
    guard(base.ordinary.startsWith("Return exactly five lines.",last));
    const ordinary=base.ordinary.slice(0,last)+'Return only a JSON object with the key "codes" containing an array of exactly five short strings. Element 1 must be a valid ordinary choice using the standard approach (A or its stated equivalent). Elements 2 through 5 must each be a different valid alternative without that approach. Give just one code per element. Use "-" for an empty slot. No explanation, numbering, Markdown or extra keys.';
    const prompted=base.overlay+"\n\n"+ordinary;
    const {lock,...rest}=base;
    const meta={...rest,version,baseLock:lock,adapter,format,ordinary,prompted,
      dataHash:await sha(ordinary),promptedHash:await sha(prompted)};
    return {...meta,lock:await sha(encode(meta))}
  }
  function unpack(id,r){
    guard(typeof r.text==="string"&&r.text.length<=12000);
    if(r.done_reason!=="stop")return null;
    try{
      const data=JSON.parse(r.text);
      // Verify the exact token structure too, as JSON.parse accepts duplicate keys.
      const shape=r.text.replace(/"(?:[^"\\]|\\.)*"/g,'""').replace(/\s/g,"");
      if(shape!==JSON.stringify({"":Array(5).fill("")})||!Array.isArray(data.codes))return null;
      return data.codes.every(c=>typeof c==="string"&&new RegExp(patterns[id]).test(c))?data.codes:null
    }catch{return null}
  }
  async function record(spec,replies){
    const {id,overlay,source}=spec;
    guard(encode(spec)===encode(await plan(id,overlay,source)));
    guard(encode(Object.keys(replies).sort())===encode(t.arms));
    const mapped={},rejected=[];
    for(const k of t.arms){
      const r=replies[k],codes=unpack(id,r);
      if(!codes)rejected.push(k);
      mapped[k]={...r,text:codes?codes.join("\n"):""}
    }
    // The historical scorer validates reply metadata and scores the five slots.
    const {results}=await t.record(await t.plan(id,overlay,source),mapped);
    for(const k of rejected){
      const y=results[k];
      y.invalid=y.invalid||"Invalid five-slot JSON";
      for(const row of y.rows){row.status="unscored";row.reason=y.invalid}
    }
    const data={spec,replies,results};
    return {...data,hash:await sha(encode(data))}
  }
  async function restore(raw){
    const result=await record(raw.spec,raw.replies);
    guard(encode(raw)===encode(result));
    return result
  }
  const api=Object.freeze({version,plan,record,restore});
  if(node)module.exports=api;else window.ProbeFormat=api
})();
