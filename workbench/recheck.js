// Rebuild the current evidence. Earlier verdicts are never votes.
;(()=>{
 "use strict";
 const check=(v,s)=>{if(!v)throw Error(s)};
 const trim=x=>typeof x==="string"?x.normalize("NFKC").replace(/\p{Cf}/gu,"").replace(/\s+/gu," ").trim():"";
 const key=x=>trim(x).toLowerCase();
 const named=x=>typeof x==="string"&&x.length<=350&&/[\p{L}\p{N}]/u.test(key(x));
 const series=(v,min,max)=>Array.isArray(v)&&v.length>=min&&v.length<=max;
 function validate(d){
   check(named(d?.goal),"Give the outcome a short name.");
   check(series(d.parts,2,10)&&Array.from(d.parts).every(named)&&new Set(d.parts.map(key)).size===d.parts.length,
         "Enter 2–10 distinct parts. Merge aliases before comparing.");
   const n=d.parts.length;
   check(Number.isInteger(d.size)&&d.size>0&&d.size<=n,"Choose how many parts go together.");
   const subset=(s,min,max)=>series(s,min,max)&&new Set(s).size===s.length&&
     Array.from(s).every(i=>Number.isInteger(i)&&i>=0&&i<n);
   check(series(d.joints,0,24)&&Array.from(d.joints).every(t=>named(t?.name)&&subset(t.on,2,d.size)&&typeof t.ban==="boolean"),
         "Every extra rule needs a name and at least two different parts that can fit together.");
   check(series(d.tried,0,252)&&Array.from(d.tried).every(t=>subset(t,d.size,d.size)),"Check the sizes of the previous combinations.");
   check(series(d.changes,0,250),"Use up to 250 updates.");
   return d.parts.map((name,i)=>({name,on:[i],ban:false})).concat(d.joints)
 }
 function record(books,rules,e){
   check(Number.isInteger(e?.test)&&rules[e.test]&&!rules[e.test].ban,"Choose a check. Evidence cannot lift a prohibition.");
   const id=key(e.source),log=books[e.test];
   check(named(e.source)&&!/^(?:unknown|n\/a|none|missing|null|\?)$/.test(id),"Name the source or record.");
   check(["pass","fail","withdraw","favor","oppose","correctPass","correctFail"].includes(e.kind),"Unrecognized update.");
   if(["favor","oppose"].includes(e.kind))return;
   if(["withdraw","correctPass","correctFail"].includes(e.kind)){
     check(log.has(id),"Use the same source name as the report you want to withdraw or correct.");
     if(e.kind==="withdraw"){log.delete(id);return}
   }else check(!log.has(id),"That source already reported on this check. Choose a correction or a withdrawal.");
   log.set(id,{name:trim(e.source),pass:e.kind==="pass"||e.kind==="correctPass"})
 }
 function resolve(book){
   const values=[...book.values()],n=values.filter(r=>r.pass).length;
   return {status:!values.length?"missing":n===values.length?"pass":n?"conflict":"fail",
     sources:values.map(x=>x.name)}
 }
 const code=ids=>ids.map(i=>String.fromCharCode(65+i)).sort().join("");
 function solve(d,rules,states){
   const tried=new Set(d.tried.map(code)),all=[],ok=[];
   function visit(ids,start){
     if(ids.length<d.size){
       for(let i=start;i<=d.parts.length-d.size+ids.length;i++)visit([...ids,i],i+1);
       return
     }
     const needs=[],gaps=[],blocked=[],cut=new Set();
     rules.forEach((r,i)=>{
       if(!r.on.every(x=>ids.includes(x)))return;
       needs.push(i);
       const s=states[i];
       if(r.ban||s.status==="fail")blocked.push(i);
       else if(s.status!=="pass")gaps.push(i);
       else for(const source of s.critical??(s.sources.length===1?s.sources:[]))cut.add(key(source))
     });
     const status=blocked.length?"blocked":gaps.length?"open":"pass";
     const result={ids,code:code(ids),status,needs,gaps,blocked,critical:[...cut],listed:tried.has(code(ids))};
     all.push(result);
     if(status==="pass")ok.push(result)
   }
   visit([],0);
   const open=all.filter(x=>x.status==="open").sort((a,b)=>a.gaps.length-b.gaps.length);
   const shared=(ok[0]?.critical||[]).filter(s=>ok.every(x=>x.critical.includes(s)));
   return {all,ok,open,shared,rules,states}
 }
 // Look for a counterexample to "our earlier list is enough". Only consider
 // alternatives that already pass. Never resolve a conflict to sell a new idea.
 function fallback(now,books){
   const earlier=now.all.filter(x=>x.listed),others=now.ok.filter(x=>!x.listed);
   if(!earlier.length||!others.length)return null;
   if(!earlier.some(x=>x.status==="pass"))return {lost:[],alternative:others[0].code};
   const affected=new Set(),spelling=new Map();
   const support=books.map(book=>{
     const yes=[],no=[];
     for(const [id,e] of book){spelling.set(id,e.name);(e.pass?yes:no).push(id)}
     // A withdrawal can resolve a dispute on a listed option. Its remaining
     // positive source must therefore also be eligible for the second loss.
     if(yes.length<=2)for(const id of yes)affected.add(id);
     return {yes,no}
   });
   // A tested rule can lose all support after 1–2 withdrawals only if it
   // currently has 1–2 supporting sources. No need to enumerate other sources.
   function tryCut(lost){
     const remaining=s=>!lost.includes(s);
     const good=support.map(({yes,no},i)=>!now.rules[i].ban&&yes.some(remaining)&&!no.some(remaining));
     const works=x=>x.needs.every(i=>good[i]);
     if(earlier.some(works))return;
     const pick=others.find(works);
     if(pick)return {lost:lost.map(id=>spelling.get(id)),alternative:pick.code}
   }
   const list=[...affected].sort();
   for(const id of list){const x=tryCut([id]);if(x)return x}
   for(let i=0;i<list.length;i++)for(let j=0;j<i;j++){
     const x=tryCut([list[j],list[i]]);if(x)return x
   }
   return null
 }
 function replay(d){
   const rules=validate(d),books=rules.map(()=>new Map());
   const at=()=>solve(d,rules,books.map(resolve));
   let previous;
   for(const [i,e] of d.changes.entries()){
     if(i===d.changes.length-1)previous=at();
     record(books,rules,e)
   }
   const now=at(),current=new Set(now.ok.map(x=>x.code)),old=new Set(previous?.ok.map(x=>x.code));
   return {...now,fallback:fallback(now,books),added:[...current].filter(c=>!old.has(c)),removed:[...old].filter(c=>!current.has(c))}
 }
 // Synthetic development example. F repeats A. Both are prohibited.
 const letters="BCDEGHI";
 const statements=["30 first-time visitors registered.","16 volunteers had confirmed shifts.",
   "Three interpreters had been scheduled.","Five activity stations had been ready.",
   "120 people attended.","Turnout doubled from last year.","The workshop boosted local sales."];
 const states=["missing","pass","fail","conflict"];
 function workshop(input){
   const {reports,current,prior}=input;
   check(series(reports,3,3)&&Array.from(reports).every(x=>typeof x==="boolean"),"Check the three reports.");
   const count=x=>x===null||x==="conflict"||(Number.isSafeInteger(x)&&x>=0&&x<=1000000000);
   check(count(current)&&count(prior),"Counts must be whole numbers between 0 and one billion.");
   const fact=(state,...sources)=>({status:states[state],sources,critical:sources});
   const source=(i,s)=>reports[i]?fact(1,s):fact(0);
   const attendance=current==="conflict"?fact(3):current===null?fact(0):fact(current===120?1:2,"Door count");
   // Zero prior attendance has no defined relative growth. Both years must be comparable.
   const doubled=current==="conflict"||prior==="conflict"?fact(3):
     current===null||prior===null||prior===0?fact(0):fact(current===2*prior?1:2,"Door count","Last year");
   const proof=[source(0,"Bookings"),source(1,"Staff"),source(1,"Staff"),source(2,"Site"),attendance,doubled,fact(0)];
   const d={goal:"Publish two documented facts.",parts:statements,size:2,tried:[],joints:[],changes:[]};
   const out=solve(d,validate(d),proof);
   for(const x of out.all)x.code=x.ids.map(i=>letters[i]).join("");
   return out
 }
 function archive(doc){
   const raw=[],edits=[],models=Object.keys(doc.plan.models);
   for(const [id,tasks] of Object.entries(doc.runs))for(const turn of tasks.news)for(const r of turn.rows){
     if(r.via==="model"){if(models.includes(id))raw.push(r)}else edits.push(r)
   }
   const tally=entries=>{
     const map=new Map();
     for(const item of entries)map.set(item.key,(map.get(item.key)||0)+1);
     return map
   };
   const original=workshop({reports:[true,true,true],current:null,prior:null});
   const valid=new Set(original.ok.map(x=>x.code));
   check(models.length===9&&raw.length===108&&raw.every(r=>valid.has(r.key)===["valid","duplicate"].includes(r.status)),
      "Workshop replay disagrees with the saved individual results.");
   const model=tally(raw),old=tally(raw.filter(r=>valid.has(r.key))),all=tally(raw.concat(edits));
   const rejected=tally(edits.filter(r=>r.status==="failed"));
   const sweep=[];
   for(let mask=0;mask<32;mask++){
     const input={reports:[1,2,4].map(b=>!!(mask&b)),current:mask&8?120:100,prior:mask&16?(mask&8?60:50):40};
     const works=workshop(input).ok.map(x=>x.code);
     sweep.push({input,works,keep:works.filter(k=>old.has(k)),raw:works.filter(k=>model.has(k)),archive:works.filter(k=>all.has(k))})
   }
   // Each sole option is mandatory. If they cover all solvable settings, they
   // also prove sufficiency, without a search over possible portfolios.
   const forced=[...new Set(sweep.filter(x=>x.works.length===1).map(x=>x.works[0]))];
   const complete=sweep.every(x=>!x.works.length||x.works.some(k=>forced.includes(k)));
   return {sweep,model,old,all,rejected,rawCount:raw.length,forced,complete}
 }
 const api={replay,workshop,archive,letters,statements};
 if(typeof module==="object"&&module.exports)module.exports=api;else window.Recheck=api
})();
