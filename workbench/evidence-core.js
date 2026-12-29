// Deterministic checks of user-recorded measurements. No retrieval or code execution.
;(() => {
  "use strict";
  const ops = ["<","<=","=",">=",">"];
  function requireThat(ok, message) {
    if (!ok) throw new Error(message);
  }
  function label(raw) {
    requireThat(typeof raw === "string","Use text labels.");
    // Strip invisible format characters before normalizing spaces and case.
    return raw.normalize("NFKC").replace(/\p{Cf}/gu,"").trim().replace(/\s+/gu," ");
  }
  function key(raw) { return label(raw).toLowerCase(); }
  function decimal(raw,field,optional=false) {
    requireThat(typeof raw === "string",field+" must be decimal text.");
    const text = raw.trim();
    if (optional && !text) return null;
    requireThat(text.length <= 64 && /^[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)$/.test(text),
      field+" needs a decimal number up to 64 characters. Use a decimal point and no units or exponents.");
    return text;
  }
  function scaled(text) {
    // The input cap makes a fixed scale sufficient for every accepted decimal.
    const [whole,fraction=""] = text.replace(/^[+-]/,"").split(".");
    const magnitude = BigInt((whole || "0")+fraction.padEnd(64,"0"));
    return text.startsWith("-") ? -magnitude : magnitude;
  }
  function meets(a,op,b) {
    switch (op) {
      case "<": return a < b;
      case "<=": return a <= b;
      case "=": return a === b;
      case ">=": return a >= b;
      case ">": return a > b;
    }
  }
  function prepare(metrics) {
    requireThat(Array.isArray(metrics) && metrics.length >= 1 && metrics.length <= 4,
      "Set between one and four measurement rules.");
    const seen = new Set();
    return Array.from(metrics,(m,i)=>{
      const field = "Rule "+(i+1);
      requireThat(m && typeof m === "object" && !Array.isArray(m),field+" needs a name, comparison and target.");
      const name = label(m.name);
      requireThat(name && !seen.has(key(name)),field+" needs a unique measurement name.");
      seen.add(key(name));
      requireThat(ops.includes(m.op),field+" has an unknown comparison.");
      return {name,op:m.op,target:decimal(m.target,field+" target")};
    });
  }
  function assess(metrics,values,source) {
    const rules = prepare(metrics);
    requireThat(Array.isArray(values) && values.length === rules.length,
      "Enter one measurement per rule. Leave an unknown measurement blank.");
    requireThat(typeof source === "string","Use a text source or leave the source blank.");
    const sourced = !!label(source);
    const checks = rules.map(({name,op,target},i)=>{
      const value = decimal(values[i],"Measurement "+(i+1),true);
      if (!sourced) return {status:"missing",detail:name+" has no observation source."};
      if (value === null) return {status:"missing",detail:name+" has no recorded value."};
      const ok = meets(scaled(value),op,scaled(target));
      return {status:ok?"pass":"fail",detail:name+" measured "+value+". Required "+op+" "+target+"."};
    });
    const failures = checks.filter(c=>c.status==="fail").length;
    const missing = checks.filter(c=>c.status==="missing").length;
    const status = failures ? "fail" : missing ? "missing" : "pass";
    const detail = !sourced ? "Add a source for the observation." :
      status === "pass" ? "All "+checks.length+" recorded checks passed." :
      failures+" failed, "+missing+" missing out of "+checks.length+".";
    return {status,checks,detail};
  }
  function summarize(metrics,entries,arms) {
    const rules = prepare(metrics);
    requireThat(Array.isArray(arms) && arms.length>0 && Array.isArray(entries),
      "Supply comparison groups and a list of observations.");
    const groups = new Map(), ids = new Set(), flags = new Map(), warnings = [];
    for (const arm of arms) {
      requireThat(key(arm) && !groups.has(arm),"Group IDs must be nonempty and unique.");
      groups.set(arm,{arm,total:0,pass:0,fail:0,missing:0,eligiblePass:0,families:new Set()});
    }
    const rows = Array.from(entries,entry=>{
      requireThat(entry && typeof entry === "object" && !Array.isArray(entry),"Each observation needs a record.");
      const {id,arm,excluded,source,values} = entry;
      requireThat(key(id) && !ids.has(id),"Observation IDs must be nonempty and unique.");
      ids.add(id);
      requireThat(groups.has(arm),"An observation refers to an unknown group.");
      requireThat(typeof excluded === "boolean","Choose whether this mechanism is excluded.");
      const family = key(entry.family);
      if (family) {
        if (!flags.has(family)) flags.set(family,new Set());
        flags.get(family).add(excluded);
      }
      const result = assess(rules,values,source);
      return {id,arm,family,excluded,eligible:false,...result};
    });
    if (rows.some(r=>!r.family)) warnings.push("Unnamed mechanisms do not count toward family diversity.");
    for (const [family,choices] of flags) {
      if (choices.size > 1) warnings.push("Conflicting exclusion flags for “"+family+"”. Omitted from family counts in every group.");
    }
    // Resolve conflicts across the full run before allocating any diversity credit.
    const counts = new Map();
    for (const row of rows) {
      const group = groups.get(row.arm);
      ++group.total;
      ++group[row.status];
      if (row.status !== "pass" || !row.family || row.excluded || flags.get(row.family).size > 1) continue;
      row.eligible = true;
      ++group.eligiblePass;
      if (!group.families.has(row.family)) counts.set(row.family,(counts.get(row.family)||0)+1);
      group.families.add(row.family);
    }
    const baseline = groups.get(arms[0]).families;
    const summaries = Array.from(groups.values(),group=>{
      const families = [...group.families].sort();
      return {...group,families,shared:families.filter(f=>counts.get(f)>1),novel:families.filter(f=>!baseline.has(f))};
    });
    return {groups:summaries,rows,warnings};
  }
  // A target can be a hard limit only. Never infer what the user wants to
  // optimize from the direction of an inequality.
  function reference(metrics,raw) {
    const rules=prepare(metrics);
    requireThat(raw && typeof raw==="object" && Array.isArray(raw.measures) &&
      raw.measures.length===rules.length,"Record your usual result for every requirement.");
    const name=label(raw.name), source=label(raw.source);
    requireThat(name && name.length<=110 && source && source.length<=300,
      "Name your usual method and give a source for its measurements.");
    const measures=Array.from(raw.measures,(m,i)=>{
      const field=rules[i].name;
      requireThat(m && ["lower","higher","limit"].includes(m.prefer),"Choose how to compare "+field+".");
      const value=decimal(m.value,field+" usual result");
      const minimum=decimal(m.minimum,field+" minimum improvement");
      requireThat(scaled(minimum)>=0n && (m.prefer!=="limit" || scaled(minimum)===0n),
        "Use a nonnegative minimum and zero for limits.");
      requireThat(rules[i].op!=="="||m.prefer==="limit","Use limit only for an exact requirement.");
      return {value,prefer:m.prefer,minimum};
    });
    const check=assess(rules,measures.map(m=>m.value),source);
    requireThat(check.status==="fail"||measures.some(m=>m.prefer!=="limit"),
      "Your usual method already passes. Choose a measure to improve.");
    return {name,source,measures};
  }
  function compare(metrics,raw,values,source) {
    const rules=prepare(metrics), ref=reference(rules,raw);
    const usual=assess(rules,ref.measures.map(m=>m.value),ref.source);
    const checked=assess(rules,values,source);
    const changes=ref.measures.map(({value,prefer,minimum},i)=>{
      const name=rules[i].name;
      if(checked.checks[i].status==="missing")return {name,kind:"unknown"};
      const next=values[i].trim();
      let kind="limit";
      if(prefer!=="limit"){
        const delta=(scaled(next)-scaled(value))*(prefer==="lower"?-1n:1n);
        kind=delta<0n?"worse":delta===0n?"same":delta<scaled(minimum)?"small":"better";
      }
      return {name,kind,from:value,to:next};
    });
    const has=kind=>changes.some(c=>c.kind===kind);
    const fixes=usual.status==="fail" && checked.status==="pass";
    let status=checked.status;
    if(status==="pass"){
      if(has("worse"))status=fixes||has("better")||has("small")?"tradeoff":"worse";
      else status=fixes?"fix":has("better")?"improved":has("small")?"small":"tie";
    }
    return {usual:usual.status,status,changes};
  }
  const api = Object.freeze({prepare,assess,summarize,reference,compare});
  if (typeof module === "object" && module.exports) module.exports=api;
  else window.EvidenceCore=api;
})();
