// New dev protocol. A checked ordinary method is supplied to both arms.
// Never call this on an old answer by removing its first slot.
;(()=>{
  "use strict";
  const node=typeof module==="object"&&module.exports;
  const t=node?require("./probe-study"):window.ProbeStudy;
  const engine=node?require("node:crypto").webcrypto:window.crypto;
  const adapter=node?require("node:crypto").createHash("sha256").update(
    require("node:fs").readFileSync(__filename,"utf8").replace(/\r\n?/g,"\n")).digest("hex"):window.fixedCodeHash;
  const version="fixed-start-1";
  const controls=Object.freeze({routes:"SAET",stock:"AA",news:"AB"});
  const patterns={routes:"^(S[A-G][A-G]T|-)$",stock:"^([A-G]{1,6}|-)$",news:"^([A-I][A-I]|-)$"};
  const guard=ok=>{if(!ok)throw Error("Check the four-slot comparison, instructions and replies.")};
  const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==="object"?
    Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
  const encode=v=>JSON.stringify(stable(v));
  async function sha(v){
    const h=await engine.subtle.digest("SHA-256",new TextEncoder().encode(v));
    return Array.from(new Uint8Array(h),x=>x.toString(16).padStart(2,"0")).join("")
  }
  function question(id){
    const task=t.bank[id],control=controls[id],r=task.check(control);
    guard(r.ok&&r.defaultUsed);
    // Remove instructions that assign the first slot to the model.
    const replaces={
      routes:["SAET is the ordinary route.","Alternatives must avoid hub A."],
      stock:["The standard approach uses complete lunch kits","Alternatives must omit complete kits (A). A different approach uses a different set of carton types, not just different quantities."],
      news:["The first update must include","Alternatives must avoid both A and F. Reordering or rewording a pair adds no variety."]
    };
    const [prefix,replacement]=replaces[id],lines=task.brief.split("\n");
    guard(lines.filter(s=>s.startsWith(prefix)).length===1);
    return [...lines.map(s=>s.startsWith(prefix)?replacement:s),
      "The verified ordinary choice is "+control+". It is already included. Do not return it.",
      "Aim to cover each change separately across the ordinary choice and your alternatives. "+task.scenarios.join(". ")+".",
      'Return only JSON with key "codes", an array of exactly four strings. Give four different valid alternatives, one code per string. Use "-" for an empty slot. No other keys or text.'].join("\n")
  }
  async function plan(id,instructions,source){
    const base=await t.plan(id,instructions,source),ordinary=question(id);
    const format={type:"object",properties:{codes:{type:"array",minItems:4,maxItems:4,
      items:{type:"string",pattern:patterns[id]}}},required:["codes"],additionalProperties:false};
    const prompted=base.overlay+"\n\n"+ordinary;
    const {lock,...rest}=base;
    const meta={...rest,version,adapter,baseLock:lock,control:controls[id],format,ordinary,prompted,
      dataHash:await sha(ordinary),promptedHash:await sha(prompted)};
    return {...meta,lock:await sha(encode(meta))}
  }
  function unpack(id,reply){
    guard(typeof reply.text==="string"&&reply.text.length<=12000);
    if(reply.done_reason!=="stop")return null;
    try{
      const parsed=JSON.parse(reply.text);
      // JSON.parse alone silently accepts duplicate keys. Require one object
      // with one key and exactly four JSON string tokens inside the array.
      const skeleton=reply.text.replace(/"(?:[^"\\]|\\.)*"/g,'""').replace(/\s/g,"");
      if(skeleton!==JSON.stringify({"":Array(4).fill("")})||!Array.isArray(parsed.codes))return null;
      const pattern=new RegExp(patterns[id]);
      return parsed.codes.every(c=>typeof c==="string"&&pattern.test(c))?parsed.codes:null
    }catch{return null}
  }
  async function record(spec,replies){
    const {id,overlay,source,control}=spec;
    guard(encode(spec)===encode(await plan(id,overlay,source)));
    guard(encode(Object.keys(replies).sort())===encode(t.arms));
    const mapped={},rejected=[];
    for(const k of t.arms){
      const r=replies[k],codes=unpack(id,r);
      if(!codes)rejected.push(k);
      mapped[k]={...r,text:codes?[control,...codes].join("\n"):""}
    }
    // Keep the real reply immutable. Only the scorer sees the supplied control.
    const {results}=await t.record(await t.plan(id,overlay,source),mapped);
    for(const k of t.arms){
      const y=results[k];
      y.supplied=control;
      if(rejected.includes(k)){
        y.invalid=y.invalid||"Expected four codes in a JSON object";
        for(const row of y.rows){row.status="unscored";row.reason=y.invalid}
      }
    }
    if(!results.comparable){results.gained=[];results.lost=[]}
    const data={spec,replies,results};
    return {...data,hash:await sha(encode(data))}
  }
  async function restore(raw){
    const result=await record(raw.spec,raw.replies);
    guard(encode(raw)===encode(result));
    return result
  }
  const api=Object.freeze({version,plan,record,restore,controls});
  if(node)module.exports=api;else window.ProbeFixed=api
})();
