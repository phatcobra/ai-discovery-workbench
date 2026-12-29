// Search combinations without receiving names, opinions or prior grades.
;(()=>{
"use strict";
function need(ok,s){if(!ok)throw Error(s)}
const number=x=>Number.isSafeInteger(x)&&x>=0&&x<=1000000;
const sorted=s=>Array.from(s).sort().join("");
function solve({items,min,budget,limit,seeds}){
  need(items&&typeof items==="object","Supply item quantities and prices.");
  const ids=Object.keys(items).sort();
  need(ids.length>=2&&ids.length<=6&&ids.every((x,i)=>x==="BCDEFG"[i]),"Use two to six item rows starting at B.");
  for(const id of ids){
    const a=items[id];
    need(Array.isArray(a)&&a.length===4&&Array.from(a).every(number),"Enter three whole quantities and a price from 0 to 1,000,000 for each item.")
  }
  need(Array.isArray(min)&&min.length===3&&Array.from(min).every(number)&&number(budget),"Use three whole targets and a budget from 0 to 1,000,000.");
  need(number(limit)&&limit>=1&&limit<=8,"Maximum items must be 1 to 8.");
  need(Array.isArray(seeds)&&seeds.length>0&&seeds.length<=250,"Enter 1 to 250 earlier attempts.");
  const given=new Set();
  for(const s of seeds){
    need(typeof s==="string"&&s.length>0&&s.length<=limit&&[...s].every(x=>ids.includes(x)),"Each attempt needs valid item letters within your item limit.");
    given.add(sorted(s))
  }
  need(given.size<=48,"Use at most 48 different earlier combinations.");
  function verify(code){
    const values=[0,0,0,0];
    for(const id of code)for(let n=0;n<4;n++)values[n]+=items[id][n];
    const pass=values[3]<=budget&&min.every((bound,n)=>values[n]>=bound);
    return {code,pass,values}
  }
  const prior=seeds.map(s=>verify(sorted(s)));
  const dead=[...new Set(prior.filter(p=>!p.pass).map(p=>p.code))].sort();
  const counts=dead.map(s=>ids.map(id=>s.split(id).length-1));
  const outputs=new Map(), edits=new Set();
  let tried=0,eligible=0;
  // Verify each eligible occurrence even when different triples yield the same word.
  function add(code,witness){
    const checked=verify(code);
    if(!outputs.has(code))outputs.set(code,{...checked,ways:0,witness:null});
    const r=outputs.get(code);
    if(witness){r.ways++;if(!r.witness)r.witness=witness}
    else edits.add(code)
  }
  for(let i=0;i<dead.length;i++){
    const a=dead[i];
    for(let pos=0;pos<a.length;pos++){
      const rest=a.slice(0,pos)+a.slice(pos+1);
      if(rest)add(rest);
      for(const id of ids)if(id!==a[pos])add(sorted(rest+id))
    }
    if(a.length<limit)for(const id of ids)add(sorted(a+id));
    for(let j=i+1;j<dead.length;j++)for(let k=0;k<dead.length;k++){
      if(i===k||j===k)continue;
      tried++;
      const qty=counts[i].map((x,n)=>x+counts[j][n]-counts[k][n]);
      const size=qty.reduce((x,y)=>x+y,0);
      if(qty.some(v=>v<0)||!size||size>limit)continue;
      eligible++;
      add(qty.map((v,n)=>ids[n].repeat(v)).join(""),[a,dead[j],dead[k]])
    }
  }
  // An exact census supplies a separate reference, never a suggestion to the search.
  const rows=[];
  function census(s,lo){
    if(s){
      const r=verify(s),trial=outputs.get(s);
      rows.push({...r,seed:given.has(s),edit:edits.has(s),ways:trial?.ways||0,witness:trial?.witness||null})
    }
    if(s.length<limit)for(let i=lo;i<ids.length;i++)census(s+ids[i],i)
  }
  census("",0);
  return {tried,eligible,rows}
}
if(typeof module==="object"&&module.exports)module.exports={solve};
else window.MissingMix={solve};
})();
