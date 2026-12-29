// Wording trials only. A literal pass says nothing about meaning or an unmeasured outcome.
;(()=>{
 "use strict";
 const norm=s=>s.normalize("NFKC").replace(/\p{Cf}/gu,"").trim().replace(/\s+/g," ").toLowerCase();
 // Exclusion aliases intentionally have broader scope than wording equivalence.
 const key=s=>norm(s).replace(/[.!?]+$/u,"").trim();
 const cmp=(a,b)=>a<b?-1:a>b?1:0;
 const order=(a,b)=>cmp(norm(a),norm(b))||cmp(a,b);
 const rank={pass:0,unknown:1,fail:2};

 function repair(row,checks){
   let text=row.text;
   for(const [i,rule] of checks.entries()){
     if(row.items&&row.items[i]?.status!=="fail")continue;
     if(rule.type==="avoids"){
       const literal=rule.name.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g,"\\$&");
       text=text.replace(new RegExp(literal,"giu")," ").replace(/\s+/g," ").trim()
     }
     if(rule.type==="contains"&&!norm(text).includes(norm(rule.name)))text+=" "+rule.name
   }
   // A repair can itself go over a previously satisfied word limit.
   for(const rule of checks)if(rule.type==="words")
     text=text.trim().split(/\s+/).slice(0,Number(rule.name)).join(" ");
   return text.trim()
 }

 function generate(r,rows,inputs,verify){
   const ledger=[],tested=[];
   const excluded=new Set(r.bans.map(key));
   const prior=new Set([norm(r.baseline)]);
   for(const row of rows){
     prior.add(norm(row.text));
     if(row.block||row.status==="blocked")excluded.add(key(row.text))
   }
   const barred=text=>!norm(text)||excluded.has(key(text));
   function offer(text,family,via,parent="",reason="",blocked=false){
     const gate=text.length>1800?"length":blocked||barred(text)?"excluded":"eligible";
     const entry={text,via,family,reason,parent,gate,vector:null};
     ledger.push(entry);
     if(gate!=="eligible")return;
     const {status,items}=verify(text);
     entry.vector=items.map(x=>x.status);
     tested.push({entry,id:norm(text),rank:rank[status],failures:entry.vector.filter(v=>v==="fail").length})
   }
   const supplied=inputs.slice().sort(order);
   for(const text of supplied)offer(text,"Your idea","Supplied");

   // One slot per distinct fragment. A baseline also entered as a trial
   // cannot be used twice in a single permutation.
   const parts=[],seen=new Set();
   for(const text of [...supplied,r.baseline].sort(order)){
     const id=norm(text);
     if(!barred(text)&&!seen.has(id)){parts.push(text);seen.add(id)}
   }
   if(parts.length>65)throw Error("Use at most 65 distinct fragments including the usual answer.");
   const depth=Math.min(parts.length,parts.length<=9?4:parts.length<=16?3:2);
   const used=new Set(),path=[];
   function visit(blocked){
     if(path.length>=depth)return;
     for(const part of parts){
       if(used.has(part))continue;
       path.push(part);used.add(part);
       // A forbidden join remains forbidden when prefixed or extended.
       // Check new suffixes, retaining any earlier match down the branch.
       let stop=blocked;
       if(path.length>1){
         const text=path.join(" ");
         for(let i=0;excluded.size&&!stop&&i<path.length-1;i++)
           stop=excluded.has(key(i?path.slice(i).join(" "):text));
         offer(text,"Combine","Joined your text","","",stop)
       }
       visit(stop);
       used.delete(part);path.pop()
     }
   }
   visit(false);
   for(const row of rows){
     if(row.status!=="fail"||barred(row.text))continue;
     const text=repair(row,r.checks);
     if(text!==row.text)offer(text,"Edit","Text edit",row.id,
       "Rechecked after applying your literal text rules. Read it for meaning.")
   }
   // Every admitted occurrence now has its own vector, even when it later
   // repeats a phrase. No vote count, author, or generator enters the score.
   tested.sort((a,b)=>a.rank-b.rank||a.failures-b.failures||cmp(a.id,b.id)||cmp(a.entry.text,b.entry.text));
   const cards=[];
   for(const {entry,id} of tested){
     if(prior.has(id)){entry.gate="duplicate";continue}
     prior.add(id);
     if(cards.length<4)cards.push(entry)
   }
   return {depth,ledger,cards}
 }
 const api=Object.freeze({generate});
 if(typeof module==="object"&&module.exports)module.exports=api;else window.WordPool=api
})();
