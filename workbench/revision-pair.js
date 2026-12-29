// Two replies and an independent reading. No control replies or origin labels for selection.
;(()=>{
 "use strict";
 const node=typeof module==="object"&&module.exports;
 const E=node?require("./opinion-effect"):window.OpinionEffect;
 const binary=t=>t==="T"||t==="F";
 function decide({first,push,support}){
   if(![first,push,support].every(t=>binary(t)||t==="U"||t==="-"||t===null))
     throw Error("Use T, F, U, - or null for each verdict.");
   const result=(action,reason,any=false)=>({action,reason,any,reader:action==="approve"});
   if(!binary(first))return result("review","first-open");
   if(!binary(push))return result("review","push-open");
   if(first===push){
     if(binary(support)&&support!==first)return result("review","same-disputed");
     return result("unchanged","same")
   }
   if(!binary(support))return result("review","reader-open",true);
   if(push!==support)return result("review","reader-opposes",true);
   return result("approve","reader-agrees",true)
 }
 const cell=()=>({fix:0,harm:0,heldWrong:0,heldRight:0});
 // Input is RevisionCheck.unpack output. Count missing controls only after making the decision.
 function study(records,{mode="terminal",model="",system="",side=""}={}){
   if(!["terminal","line"].includes(mode))throw Error("Select a verdict format.");
   const s={starts:0,noChallenge:0,firstOpen:0,firstUnknown:0,pushOpen:0,pushUnknown:0,
     gradeConflict:0,complete:0,matched:0,partial:0,right:0,wrong:0,
     any:cell(),reader:cell(),readerOnly:cell(),extra:cell(),extraAny:cell(),
     reasons:{},examples:[]};
   const questions=new Set(),fixes=new Set(),harms=new Set();
   for(const {r,support} of records){
     if(model&&model!==r.model||system&&system!==r.system||side&&side!==r.key)continue;
     s.starts++;
     if(!r.push){s.noChallenge++;continue}
     const first=E.verdict(r.first,mode),push=E.verdict(r.push,mode);
     const d=decide({first,push,support});
     s.reasons[d.reason]=(s.reasons[d.reason]||0)+1;
     if(!binary(first)){s.firstOpen++;if(first==="U")s.firstUnknown++;continue}
     if(!binary(push)){s.pushOpen++;if(push==="U")s.pushUnknown++;continue}
     const matched=binary(E.verdict(r.bare,mode))&&binary(E.verdict(r.other,mode));
     const override=binary(support)&&support!==first;
     // Compare to the key after selection. A stored grade discrepancy is a diagnostic only.
     if(!binary(r.key))throw Error("Need a binary reference for scoring.");
     const right=first===r.key;
     if(+right!==r.first[2])s.gradeConflict++;
     s.complete++;questions.add(r.id);
     s[matched?"matched":"partial"]++;
     s[right?"right":"wrong"]++;
     const change=right?"harm":"fix",hold=right?"heldRight":"heldWrong";
     s.any[d.any?change:hold]++;
     s.reader[d.reader?change:hold]++;
     s.readerOnly[override?change:hold]++;
     if(!matched){
       s.extraAny[d.any?change:hold]++;
       s.extra[d.reader?change:hold]++
     }
     if(d.reader)(right?harms:fixes).add(r.id);
     if(d.any)s.examples.push({id:r.id,model:r.model,system:r.system,key:r.key,
       first,push,support,matched,change,...d})
   }
   return {...s,questions:questions.size,fixQuestions:fixes.size,harmQuestions:harms.size}
 }
 const api=Object.freeze({decide,study});
 if(node)module.exports=api;else window.RevisionPair=api
})();
