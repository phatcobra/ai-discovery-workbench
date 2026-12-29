// Bounded expression interpreter for the browser and offline Node checks.
;(() => {
  "use strict";
  const MAX_TEXT = 16384, MAX_FORMULA = 256, MAX_NODES = 31;
  function requireThat(ok, message) {
    if (!ok) throw new Error(message);
  }

  // Each node builds a numeric function from a fixed list of operations.
  // Structure forgets the constants and the order of commutative arguments.
  const binary = {
    add:(a,b)=>a+b, sub:(a,b)=>a-b, mul:(a,b)=>a*b, min:Math.min, max:Math.max
  };
  function compile(source) {
    requireThat(typeof source === "string" && source.length <= MAX_FORMULA,
      "Use a formula of up to 256 characters.");
    let rest = source.trim(), nodes = 0;
    function take(token) {
      requireThat(rest.startsWith(token), "Expected “"+token+"” in the formula.");
      rest = rest.slice(token.length).trimStart();
    }
    function read() {
      requireThat(++nodes <= MAX_NODES, "Use at most 31 nodes in a formula.");
      const token = /^(?:x|[+-]?(?:0|[1-9][0-9]*)|abs|add|sub|mul|min|max)/.exec(rest);
      requireThat(token, "Use x, integers, abs, add, sub, mul, min or max.");
      const op = token[0];
      take(op);
      if (op === "x") return {shape:"x", run:x=>x};
      if (/^[+\-0-9]/.test(op)) {
        const n = Number(op);
        requireThat(Math.abs(n) <= 100, "Use integers from -100 to 100.");
        return {shape:"#", run:()=>n};
      }
      take("(");
      const a = read();
      if (op === "abs") {
        take(")");
        return {shape:"abs("+a.shape+")", run:x=>Math.abs(a.run(x))};
      }
      take(",");
      const b = read();
      take(")");
      const parts = [a.shape,b.shape];
      if (op !== "sub") parts.sort();
      return {shape:op+"("+parts.join(",")+")", run:x=>{
        const value = binary[op](a.run(x),b.run(x));
        requireThat(Number.isSafeInteger(value), "Unsafe intermediate integer at x="+x+".");
        return value;
      }};
    }
    const root = read();
    requireThat(rest.length === 0, "Remove the extra text after the formula.");
    return {...root,nodes};
  }

  function niche(values) {
    let direction = 0, turns = 0;
    for (let i=1; i<values.length; ++i) {
      if (values[i] === values[i-1]) continue;
      const next = values[i] > values[i-1] ? 1 : -1;
      if (direction && next !== direction) ++turns;
      direction = next;
    }
    if (turns > 1) return "Multiple turns";
    if (turns === 1) return direction > 0 ? "Valley" : "Peak";
    return direction === 0 ? "Flat" : direction > 0 ? "Rising" : "Falling";
  }

  function contract(spec) {
    requireThat(spec && typeof spec === "object", "Enter the rules first.");
    const {points,bans,limit} = spec;
    requireThat(Number.isInteger(limit) && limit >= 1 && limit <= MAX_NODES,
      "Choose a formula size from 1 to 31 nodes.");
    requireThat(Array.isArray(points) && points.length >= 3 && points.length <= 32,
      "Enter 3 to 32 input and output pairs.");
    const sorted = [];
    for (const pair of points) {
      requireThat(Array.isArray(pair) && pair.length === 2 &&
        [pair[0],pair[1]].every(n=>Number.isInteger(n) && Math.abs(n)<=10000),
        "Each pair needs two integers between -10000 and 10000.");
      sorted.push([pair[0],pair[1]]);
    }
    sorted.sort((a,b)=>a[0]-b[0]);
    requireThat(new Set(sorted.map(p=>p[0])).size === sorted.length, "Use each input x only once.");
    const probes = new Set(Array.from({length:65}, (_,i)=>i-32));
    for (const [x] of sorted) probes.add(x);
    const grid = [...probes].sort((a,b)=>a-b);
    requireThat(Array.isArray(bans) && bans.length >= 1 && bans.length <= 5,
      "Enter 1 to 5 banned formulas.");
    const excluded = [];
    for (const formula of bans) {
      try {
        const root = compile(formula);
        excluded.push({structure:root.shape,behavior:grid.map(root.run).join(",")});
      } catch (e) {
        throw new Error("Banned formula "+(excluded.length+1)+". "+e.message);
      }
    }
    return {spec:{points:sorted,bans:bans.map(s=>s.trim()),limit},grid,excluded};
  }

  // After JSON.parse validates the document, scan its tokens to detect duplicate
  // member names that JSON.parse would silently replace (including escaped keys).
  // Nested objects cannot satisfy either schema and are never traversed recursively.
  function parseBatch(text) {
    requireThat(typeof text === "string" && text.length <= MAX_TEXT,
      "Paste one JSON array of up to 16384 characters.");
    let proposals;
    try { proposals = JSON.parse(text); }
    catch { throw new Error("Paste the JSON array only. Remove headings and code fences."); }
    requireThat(Array.isArray(proposals) && proposals.length === 5, "Supply exactly five formulas in a JSON array.");
    let depth = 0, index = 0;
    const keys = new Set(), duplicates = new Set();
    for (const [t] of text.matchAll(/"(?:[^"\\]|\\.)*"\s*:?|[[\]{},]/g)) {
      if (t === "[" || t === "{") ++depth;
      else if (t === "]" || t === "}") --depth;
      else if (depth === 1 && t === ",") { ++index; keys.clear(); }
      else if (depth === 2 && t.endsWith(":")) {
        const key = JSON.parse(t.slice(0,-1));
        if (keys.has(key)) duplicates.add(index);
        keys.add(key);
      }
    }
    return {proposals,duplicates};
  }

  function check(spec,text,mode,historyGate) {
    requireThat(mode === "plain" || mode === "tail", "Use plain or tail mode.");
    const {spec:rules,grid,excluded} = contract(spec);
    const {proposals,duplicates} = parseBatch(text);
    const rows = [], tail = mode === "tail";
    function grade(item,i) {
      const record = item && typeof item === "object" && !Array.isArray(item);
      const supplied = record && Object.prototype.hasOwnProperty.call(item,"formula") && typeof item.formula === "string";
      const row = {formula:supplied ? item.formula.slice(0,MAX_FORMULA) : "",
        p:record && Number.isFinite(item.p) ? item.p : null,
        valid:false,eligible:false,nodes:null,structure:null,behavior:null,niche:null,
        misses:null,error:null,reason:"",trace:""};
      const reject = (reason,trace)=>({...row,reason,trace});
      if (duplicates.has(i)) return reject("Invalid fields","A field name appears twice.");
      if (!supplied || Object.keys(item).length !== (tail ? 2 : 1) ||
          (tail && !Object.prototype.hasOwnProperty.call(item,"p"))) {
        return reject("Invalid fields",tail ? "Use only formula and p." : "Use only formula.");
      }
      let root, values;
      try { root = compile(item.formula); }
      catch (e) { return reject("Invalid formula",e.message); }
      row.nodes = root.nodes;
      row.structure = root.shape;
      if (root.nodes > rules.limit)
        return reject("Too large",root.nodes+" nodes exceed the limit of "+rules.limit+".");
      try { values = grid.map(root.run); }
      catch (e) { return reject("Unsafe arithmetic",e.message); }
      row.behavior = values.join(",");
      row.niche = niche(values);
      const failures = [];
      let error = 0;
      for (const [x,y] of rules.points) {
        const actual = values[grid.indexOf(x)];
        if (actual === y) continue;
        failures.push("x="+x+" gave "+actual+", expected "+y);
        error += Math.abs(actual-y);
      }
      row.misses = failures.length;
      if (!Number.isSafeInteger(error)) return reject("Unsafe arithmetic","Total absolute error exceeds the safe integer range.");
      row.error = error;
      if (tail && !(row.p > 0 && row.p < 0.1))
        return reject("Invalid probability","Use a numeric estimate strictly between 0 and 0.10.");
      for (const [peers,action,label] of [[excluded,"Banned","baseline"],[rows,"Repeated","passing proposal"]]) {
        for (const field of ["structure","behavior"]) {
          const j = peers.findIndex(peer=>peer.valid !== false && peer[field] === row[field]);
          if (j >= 0) return reject(action+" "+field,"Same "+field+" as "+label+" "+(j+1)+".");
        }
      }
      row.eligible = true;
      if (failures.length) return reject("Missed examples",
        row.misses+" of "+rules.points.length+" missed. Total absolute error "+error+". "+failures.slice(0,3).join(". ")+".");
      return {...row,valid:true,reason:"Passed",trace:"Matched all "+rules.points.length+" supplied examples."};
    }
    // Only proposals that also survive the caller's prior-round constraints
    // may reserve their structure and behavior for the rest of this batch.
    proposals.forEach((item,i)=>{
      const row = grade(item,i);
      rows.push(historyGate ? historyGate(row) : row);
    });
    return {rows};
  }

  const api = Object.freeze({prepare:spec=>contract(spec).spec,check});
  if (typeof module === "object" && module.exports) module.exports = api;
  else window.SearchEngine = api;
})();
