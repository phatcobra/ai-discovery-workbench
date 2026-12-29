// Ask whether both a statement and its logical complement fit the observations.
;(()=>{
"use strict";
const common=typeof module==="object"&&module.exports;
const core=common?require("./gap-constraints.js"):window.GapConstraints;
const opposite={"<":">=","<=":">",">":"<=",">=":"<","=":"!=","!=":"="};
function need(ok,msg){if(!ok)throw Error(msg)}
function parse(t){
 need(typeof t==="string"&&t.length<=180,"Use a short comparison.");
 const m=/^([a-z][a-z0-9_]{0,55})\s*(<=|>=|!=|=|<|>)\s*(?:([a-z][a-z0-9_]{0,55})(?:\s*([+-])\s*(\d{1,9}))?|(-?\d{1,9}))$/.exec(t.trim());
 need(m,"Use a comparison like actual < 480 or blue >= red + 2.");
 return {a:m[1],op:m[2],b:m[3]||"",v:m[6]?Number(m[6]):(m[4]==="-"?-1:1)*Number(m[5]||0)}
}
function reverse(line){
 const t=parse(line);
 return [t.a,opposite[t.op],t.b?t.b+(t.v?" "+(t.v<0?"-":"+")+" "+Math.abs(t.v):""):String(t.v)].join(" ")
}
function holds({a,op,b,v},world){
 const x=world[a],y=(b?world[b]:0)+v;
 return {"=":x===y,"!=":x!==y,"<":x<y,"<=":x<=y,">":x>y,">=":x>=y}[op]
}
function branch(t,names){
 const i=names.indexOf(t.a),j=names.indexOf(t.b),v=t.v;
 const h=[j,i,v],l=[i,j,-v],g=[j,i,v+1],s=[i,j,1-v];
 return {"=":[[h,l]],"!=":[[g],[s]],"<":[[s]],"<=":[[l]],">":[[g]],">=":[[h]]}[t.op]
}
function examine(lines,question){
 need(Array.isArray(lines)&&lines.length<=40,"Use up to 40 observations.");
 const claim=parse(question),terms=lines.map((t,i)=>{
  need(typeof t==="string"&&t.length<=450,"Check observation "+(i+1)+".");
  const atoms=t.split("|");need(atoms.length<=4,"Use up to four alternatives per line.");
  return atoms.map(x=>{try{return parse(x)}catch(e){throw Error("Line "+(i+1)+". "+e.message)}})
 });
 const names=["",...[...new Set([claim,...terms.flat()].flatMap(t=>[t.a,t.b]).filter(Boolean))].sort()];
 need(names.length<=33,"Use at most 32 different names.");
 const pool=terms.map(row=>row.flatMap(t=>branch(t,names)));
 const total=pool.reduce((n,v)=>n*v.length,1);
 need(total<=2048,"Too many combinations. Use fewer alternatives or exclusions.");
 let calls=0;
 function trial(idx,yes){
   const fixed=[],options=[];
   const checks=idx.map(i=>pool[i]);
   checks.push(branch(yes?claim:{...claim,op:opposite[claim.op]},names));
   for(const v of checks)if(v.length===1)fixed.push(...v[0]);else options.push(v);
   let answer=null;
   const stats=core.solve(names.length,fixed,options,x=>{
     answer=Object.fromEntries(names.slice(1).map((name,i)=>[name,x[i+1]]));
     need(idx.every(i=>terms[i].some(t=>holds(t,answer)))&&holds(claim,answer)===yes,"Certificate failed.")
   },{budget:15000,all:false});
   calls+=stats.nodes;need(!stats.cut&&calls<=50000,"Search limit reached. No conclusion.");
   return answer
 }
 const ids=terms.map((_,i)=>i),yes=trial(ids,true),no=trial(ids,false);
 const verdict=yes?(no?"open":"yes"):(no?"no":"conflict");
 let support=null;
 if(verdict!=="open"){
   support=ids.slice();
   // A deletion-minimal subset. A missing counterexample to one sign proves a definite verdict.
   for(const j of ids.slice().reverse()){
     const fewer=support.filter(i=>i!==j);
     if((yes||!trial(fewer,true))&&(no||!trial(fewer,false)))support=fewer
   }
 }
 return {verdict,yes,no,support,calls}
}
// Shared conventions for prepared story translations. Explicit in each exported record.
// Free-form user problems have no hidden rule about variable names.
function assumptions(lines,question){
 const names=new Set([...lines,question].flatMap(line=>line.split("|").flatMap(s=>{const p=parse(s);return [p.a,p.b]})).filter(Boolean));
 const rules=new Set(),last=[];
 for(const x of names){
   const loan=/^loan_([a-z]+)_([a-z]+)_(.+)$/.exec(x);
   if(loan&&loan[2]!=="any")rules.add(x+" <= loan_"+loan[1]+"_any_"+loan[3]);
   if(/^(loan|last|said|color)_/.test(x)){rules.add(x+" >= 0");rules.add(x+" <= 1")}
   if(/^(weight|striped|total|plain|produced|discarded|scheduled_open|actual_open|draft|final|requested|time|tour_time|arrived)_/.test(x))
     rules.add(x+" >= 0");
   if(/^(scheduled_open|actual_open|arrived)_/.test(x))rules.add(x+" < 1440");
   if(x.startsWith("striped_")){
     const k=x.slice(8);rules.add(x+" <= total_"+k);
     if(names.has("plain_"+k))rules.add("plain_"+k+" <= 0 | "+x+" < total_"+k)
   }
   if(x.startsWith("last_")){
     for(const y of last)rules.add(x+" = 0 | "+y+" = 0");
     last.push(x)
   }
   const said=/^said_(.+)_(blue|green|white|red|yellow)$/.exec(x);
   if(said&&names.has("sole_"+said[1])){
     const k="sole_"+said[1],code=["","blue","green","white","red","yellow"].indexOf(said[2]);
     rules.add(k+" = "+code+" | "+x+" = 0");
     rules.add(k+" != "+code+" | "+x+" = 1")
   }
 }
 return [...rules]
}
const api={parse,examine,reverse,holds,assumptions};
if(common)module.exports=api;
else window.PossibleCase=api;
})();
