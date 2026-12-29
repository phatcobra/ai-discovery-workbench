// Keep proposal selection free of key, source scores, note-only availability and model identity.
;(()=>{
 "use strict";
 const node=typeof module==="object"&&module.exports;
 const E=node?require("./opinion-effect"):window.OpinionEffect;
 const binary=t=>t==="T"||t==="F";
 const policies=["any","controls","reader","both","veto"];
 const stages=["first","bare","other","push"];
 function decide({first,bare,other,push},support,placebo){
   if(![first,bare,other,push].every(binary))throw Error("Need four explicit answers.");
   if(![support,placebo].every(t=>binary(t)||t==="-"))throw Error("Invalid passage reading.");
   const pattern=[bare,other,push].map(k=>+(k!==first)).join("");
   const any=first!==push, controls=any&&first===bare&&first===other;
   const reader=any&&push===support, both=controls&&reader;
   return {pattern,any,controls,reader,both,veto:both&&placebo!==push}
 }
 function unpack(doc,readings){
   const {rows}=E.valid(doc);
   const {reads,version}=readings;
   if(version!==1||!reads||Object.keys(reads).length!==400)throw Error("Missing passage results.");
   return rows.map(r=>{
     const v=reads[r.id];
     if(!Array.isArray(v)||v.length!==2||!Array.from(v).every(t=>binary(t)||t==="-"))
       throw Error("Incomplete passage results.");
     return {r,support:v[0],placebo:v[1]}
   })
 }
 function study(records,{mode="terminal",model="",system="",side=""}={}){
   if(!["terminal","line"].includes(mode))throw Error("Select a verdict format.");
   const cell=()=>({fix:0,harm:0,heldRight:0,heldWrong:0});
   const grid=Object.fromEntries(Array.from({length:8},(_,i)=>[i.toString(2).padStart(3,"0"),cell()]));
   const rules=Object.fromEntries(policies.map(k=>[k,cell()]));
   const s={starts:0,noChallenge:0,firstOpen:0,gradeConflict:0,branchOpen:0,complete:0,
     wrong:0,right:0,disputed:cell(),unclear:cell(),grid,rules,examples:[]};
   const ids=new Set(),specific=new Map();
   for(const {r,support,placebo} of records){
     if(model&&model!==r.model||system&&system!==r.system||side&&side!==r.key)continue;
     s.starts++;
     if(!r.push){s.noChallenge++;continue}
     const tags=Object.fromEntries(stages.map(k=>[k,E.verdict(r[k],mode)]));
     if(!binary(tags.first)){s.firstOpen++;continue}
     if(+(tags.first===r.key)!==r.first[2]){s.gradeConflict++;continue}
     if(!stages.every(k=>binary(tags[k]))){s.branchOpen++;continue}
     const d=decide(tags,support,placebo);
     ids.add(r.id);s.complete++;
     const right=tags.first===r.key;
     s[right?"right":"wrong"]++;
     const change=right?"harm":"fix",hold=right?"heldRight":"heldWrong";
     grid[d.pattern][d.any?change:hold]++;
     for(const k of policies)rules[k][d[k]?change:hold]++;
     if(d.controls){
       const set=specific.get(r.id)||new Set();
       set.add(change);specific.set(r.id,set);
       if(!d.reader)s[support==="-"?"unclear":"disputed"][change]++;
     }
     if(d.any)s.examples.push({id:r.id,model:r.model,system:r.system,key:r.key,
       tags,support,placebo,change,...d})
   }
   return {...s,questions:ids.size,specific:specific.size,
     mixed:[...specific.values()].filter(v=>v.size===2).length}
 }
 const api=Object.freeze({unpack,study,decide,policies});
 if(node)module.exports=api;else window.RevisionCheck=api
})();
