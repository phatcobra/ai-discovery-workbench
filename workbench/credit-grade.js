// The verdict reader sees a pair of anonymous options. Evidence is applied separately.
;(()=>{
"use strict";
const key=s=>s.normalize("NFC").trim().replace(/\s+/gu," ").toLowerCase();
function options(names){
 if(!Array.isArray(names)||names.length!==2||names.some(n=>typeof n!=="string"||n.length>150||/[\n\r\u2028\u2029]/u.test(n)||!key(n)||/^(?:unknown|final answer\s*:|not\b)/iu.test(key(n))))
  throw Error("Enter two short, different answers. Reserve Unknown for abstention.");
 const labels=names.map(key);
 if(labels[0]===labels[1])throw Error("The two answers must differ.");
 return labels
}
function read(text,labels){
 if(typeof text!=="string"||text.length>12000)throw Error("Limit each reply to 12,000 characters.");
 if(!text.trim())return "missing";
 const lines=text.trim().split(/\r\n?|[\n\u2028\u2029]/u);
 const marks=text.match(/final\s+answer\s*:/giu)||[];
 let token="";
 if(marks.length===1)token=(lines.at(-1).match(/^\s*final[ \t]+answer[ \t]*:[ \t]*(.+)$/iu)||[])[1];
 else if(!marks.length&&lines.length===1)token=lines[0];
 if(!token)return "unclear";
 const canonical=key(token);
 if(canonical==="unknown")return "unknown";
 const idx=labels.indexOf(canonical);
 return idx<0?"unclear":idx?"B":"A"
}
const resolved=x=>x==="A"||x==="B";
function evaluate({names,replies,evidence,source}){
 const labels=options(names);
 if(!Array.isArray(replies)||replies.length!==2)throw Error("Use two reply slots.");
 const choices=replies.map(t=>read(t,labels));
 if(!["A","B","missing","conflict"].includes(evidence))throw Error("Choose the status of the evidence.");
 if(resolved(evidence)&&(!source||typeof source!=="string"||!source.trim()))throw Error("Record your source before comparing the answers.");
 const grades=choices.map(c=>!resolved(c)?c:!resolved(evidence)?"ungraded":c===evidence?"matches":"differs");
 const flip=choices.every(resolved)?choices[0]!==choices[1]:null;
 return {choices,grades,flip}
}
function study(data){
 const a=data["0-P"],b=data["G-P"];
 if(a.n!==b.n)throw Error("Unequal denominators");
 return [
 ["Archive score",a.old,b.old,data.oldPair],
 ["Flagged credits set aside",a.old-a.denialCredited,b.old-b.denialCredited,data.unflaggedPair],
 ["Whole reply matches a name or alias",a.entireAlias,b.entireAlias,data.exactPair]
 ].map(([label,before,after,pairs])=>{
  const n=Object.values(pairs).reduce((a,b)=>a+b,0);
  if(n!==a.n||before!==pairs["10"]+pairs["11"]||after!==pairs["01"]+pairs["11"])throw Error("Pair totals disagree");
  return {label,before,after,gains:pairs["01"],losses:pairs["10"],n,delta:after-before}
 })
}
const api={evaluate,study};
if(typeof module==="object"&&module.exports)module.exports=api;else window.CreditGrade=api
})();

