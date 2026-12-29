// Search over bounded action programs. Everything provided by the user or a model stays data.
;(()=>{
 "use strict";
 const key=s=>s.normalize("NFKC").replace(/\p{Cf}/gu,"").toLowerCase().trim().replace(/\s+/g," ").replace(/[.!?]+$/,"").trim();
 const cmp=(a,b)=>a<b?-1:a>b?1:0;
 // The bounded generator must be blind before it truncates a list. Ranking
 // only the surviving cards cannot recover an omitted action or trigger.
 const canonical=xs=>{
   const items=xs.filter(Boolean).map(text=>({text,id:key(text)}));
   items.sort((a,b)=>cmp(a.id,b.id)||a.text.length-b.text.length||cmp(a.text,b.text));
   return items.filter((x,i)=>!i||items[i-1].id!==x.id).map(x=>x.text)
 };
 const check=(v,m="Inconsistent idea source.")=>{if(!v)throw Error(m)};
 const unique=xs=>[...new Map(xs.filter(Boolean).map(x=>[key(x),x])).values()];
 const names=x=>x.map(a=>a.action);
 const first=action=>({action,signal:""});
 const signature=plan=>JSON.stringify(plan.map(p=>[key(p.action),key(p.signal)]));
 const render=plan=>plan.map((p,i)=>p.signal?"If "+p.signal+" → "+p.action:i?"Then → "+p.action:p.action).join("\n");
 const chars=str=>new TextEncoder().encode(str).length;
 const needsParts=t=>/^\s*(?:[\[{]|\x60{3})|\b(?:if|otherwise|unless|fallback|else)\b/imu.test(t.normalize("NFKC").replace(/\p{Cf}/gu,""));
 // Positional arrays cannot contain duplicate keys, provenance or grades.
 function submissions(rows){
   check(Array.isArray(rows)&&rows.length>=1&&rows.length<=3,"Use one to three plans per round.");
   return Array.from(rows,(row,index)=>{
     const label="Plan "+(index+1)+" · ";
     check(Array.isArray(row)&&row.length===4,label+"use four fields in order. Start, condition, fallback, test.");
     const values=Array.from(row,(s,i)=>{
       check(typeof s==="string"&&s.length<=500&&key(s)&&!/\p{Cc}|\p{Cf}|\p{Zl}|\p{Zp}/u.test(s),
         label+["start","condition","fallback","test"][i]+" needs plain text on one line, up to 500 characters.");
       return s.trim()
     });
     check(key(values[0])!==key(values[2]),label+"the fallback must change the action.");
     return values
   })
 }
 function parsePlans(text){
   check(typeof text==="string"&&text.length<=40000,"Paste at most 40,000 characters.");
   let data;
   try{data=JSON.parse(text)}catch{throw Error("Paste just the JSON list or enter the four parts by hand. No plan has been added.")}
   if(Array.isArray(data)&&!data.length)throw Error("The reply offered no plans. Clear the reply or add a plan by hand.");
   return submissions(data)
 }
 function verifyBatch(batch,n){
   if(batch==null)return null;
   const valid=(s,max)=>typeof s==="string"&&s.length<=max&&key(s);
   check(valid(batch.model,60)&&/^[a-zA-Z0-9_.:-]+$/.test(batch.model)&&/^[a-f0-9]{64}$/.test(batch.digest)
     &&typeof batch.version==="string"&&/^\d+\.\d+\.\d+$/.test(batch.version)&&batch.seed===41+n);
   check(Array.isArray(batch.ideas)&&batch.ideas.length>=1&&batch.ideas.length<=3);
   const ideas=batch.ideas.map(v=>{
     const {action,signal,response,test}=v;
     check([action,signal,response,test].every(t=>valid(t,600))&&key(action)!==key(response));
     return {action,signal,response,test}
   });
   return {model:batch.model,digest:batch.digest,version:batch.version,seed:batch.seed,ideas,...(batch.replay==="Modal"||batch.replay==="PC"?{replay:batch.replay}:{})}
 }
 // Enumerate every branch assignment, without inferring any real-world outcome.
 function paths(plan){
   check(Array.isArray(plan)&&plan.length>0&&plan.length<=5&&!plan[0].signal);
   const signals=plan.filter(x=>x.signal).map(x=>x.signal);
   check(new Set(signals.map(key)).size===signals.length);
   return Array.from({length:2**signals.length},(_,mask)=>{
     const flags=signals.map((_,i)=>!!(mask&(1<<i)));
     let bit=0;
     return {flags,actions:names(plan.filter(x=>!x.signal||flags[bit++]))}
   })
 }
 const missed=row=>unique([row.items,...row.history.map(h=>h.items)].flat().filter(x=>x.status==="fail").map(x=>x.rule));
 function request(s,report,describe,model,more=[]){
   if(s.rules.independent){
     const rounds=typeof module==="object"&&module.exports?require("./independent-rounds"):window.IndependentRounds;
     return {model,...rounds.packet(s,report,describe),confirm:true}
   }
   const {rules:r}=s,rows=report.rows,checks=r.checks.map(describe);
   const avoid=unique(r.bans);
   const required=[r.goal,r.facts,...checks,...avoid];
   let room=5000-chars(required.join(""));
   const tried=[],failures=[];
   function take(list,t,limit){
     if(!t||t.length>600||list.length>=limit||chars(t)>room||list.includes(t))return;
     list.push(t);room-=chars(t)
   }
   take(tried,r.baseline,16);
   for(const row of rows.slice().reverse()){
     const bad=missed(row);
     if(!row.block&&!bad.length)continue;
     const issue=row.block?"excluded":bad[0]+" · "+[row.items,...row.history.map(h=>h.items)].flat().find(x=>x.status==="fail").detail;
     take(failures,row.id+" "+row.text.slice(0,180)+" · "+issue,12)
   }
   for(const idea of [...more,...r.seeds,...r.contexts,...rows.slice().reverse().map(x=>x.text)])take(tried,idea,16);
   return {model,round:report.rounds+1,goal:r.goal,limits:r.facts,checks,avoid,tried,failures,confirm:true}
 }
 function grow(s,report,more,raw,describe,templates,poolVersion=2,submitted){
   const {rules:r}=s,{rows,rounds}=report,n=rounds+1;
   const stable=r.independent&&poolVersion>=2;
   // The earlier flat observation contract cannot test every branch of a
   // newly promoted program. Retain its original generator and event hashes.
   const audit=stable&&r.pathEvidence===true&&poolVersion===3;
   const poolOf=stable?canonical:unique;
   const batch=verifyBatch(raw,n);
   check(submitted===undefined||audit,"Edit as a new independent search to add a plan with a fallback.");
   const manual=submitted===undefined?[]:submissions(submitted);
   const expand=([action,signal,response,test])=>({action,signal,response,test});
   const local=manual.map(expand);
   const past=s.events.filter(e=>e.type==="round");
   const supplied=poolOf([...r.seeds,...past.flatMap(e=>e.more),...more]);
   check(supplied.length<=64,"Use at most 64 supplied ideas across all rounds.");
   const library=past.flatMap(e=>[...(e.batch?.ideas||[]),...(e.submitted||[]).map(expand)]);
   const ideas=[...(batch?.ideas||[]),...local];
   const proposal=i=>[first(i.action),{action:i.response,signal:i.signal}];
   // Keep the unmodified batch for provenance. Only one copy of a program
   // can consume the work budget, even if the model submitted several tests.
   const incoming=stable?ideas.slice().sort((a,b)=>cmp(signature(proposal(a)),signature(proposal(b)))||
     cmp(render(proposal(a)),render(proposal(b))))
     .filter((item,i,xs)=>audit||!i||signature(proposal(item))!==signature(proposal(xs[i-1]))):ideas;
   const excluded=new Set(rows.filter(x=>x.block).map(x=>key(x.text)));
   const bans=r.bans.map(key);
   const barred=t=>excluded.has(key(t))||bans.some(b=>key(t).includes(b));
   const dead=rows.filter(x=>x.block).map(x=>x.plan).filter(Boolean);
   const source=[...library,...ideas].filter(i=>!barred(i.action)&&!barred(i.response)&&!barred(i.signal));
   const own=supplied.filter(x=>!barred(x));
   const history=rows.filter(row=>row.plan&&!row.block&&!row.plan.some(p=>barred(p.action)||barred(p.signal)));
   // Preserve temporal evidence, breaking within-round ties by program alone.
   if(stable)history.sort((a,b)=>a.round-b.round||cmp(signature(a.plan),signature(b.plan)));
   const passed=history.filter(row=>row.status==="pass");
   const failed=history.filter(row=>row.status==="fail"||!r.independent&&row.status==="mixed");
   const losses=row=>poolOf(missed(row));
   const notes=failed.map(row=>({id:row.id,failed:losses(row)}));
   const signals=poolOf([...r.contexts,...source.map(i=>i.signal),...r.checks.map(c=>"an early trial misses “"+describe(c)+"”")]).filter(x=>!barred(x));
   const ordinary=r.baseline&&!barred(r.baseline)?[r.baseline]:[];
   // Progressively admit new operators and compose them with the user's primitives.
   const experiments=templates.slice(0,Math.min(templates.length,2*n+1)).map(x=>x[1]);
   const methods=poolOf([...more,...source.flatMap(i=>[i.action,i.response]),...own,...ordinary,...experiments])
     .filter(x=>!barred(x));
   const available=methods.filter(t=>key(t)!==key(r.baseline));
   const used=new Set(rows.map(x=>key(x.text)));
   used.add(key(r.baseline));
   const seen=new Set(history.map(x=>signature(x.plan))),pool=[],ledger=[];
   if(audit&&r.baseline)seen.add(signature([first(r.baseline)]));
   const stats={actions:methods.length,signals:signals.length,limit:Math.min(5,n+1),examined:0,
     duplicate:0,rejected:0,paths:0,eligible:0,generated:0};
   const deadKeys=dead.map(signature);
   let repeatedSubmissions=0;
   function propose(plan,family,points,parents=[],reason="",test=""){
     if(stats.examined-repeatedSubmissions>=1600){if(audit)stats.truncated=true;return}
     stats.examined++;
     const acts=names(plan).map(key),gates=plan.filter(x=>x.signal).map(x=>key(x.signal));
     const text=render(plan),sig=signature(plan);
     const entry={text,family,via:family,parent:parents.join(" + "),reason,test,plan,gate:"excluded",vector:null};
     if(audit)ledger.push(entry);
     if(plan.length>stats.limit||text.length>1800||audit&&barred(text)||new Set(acts).size!==acts.length||
       new Set(gates).size!==gates.length||plan.some(x=>barred(x.action)||barred(x.signal))||
       deadKeys.some((bad,i)=>plan.some((_,j)=>signature(plan.slice(j,j+dead[i].length))===bad))){
       stats.rejected++;return
     }
     if(!audit&&(used.has(key(text))||seen.has(sig))){stats.duplicate++;return}
     if(!audit)seen.add(sig);
     const cases=paths(plan);
     if(new Set(cases.map(c=>JSON.stringify(c.actions))).size!==cases.length){stats.rejected++;return}
     if(audit){
       entry.vector=r.checks.map(()=>"unknown");
       entry.branches=cases.length;
       if(seen.has(sig)){entry.gate="duplicate";stats.duplicate++;return}
       seen.add(sig);entry.gate="eligible"
     }
     stats.paths+=cases.length;stats.eligible++;
     pool.push({text,family,via:family,parent:parents.join(" + "),reason,test,plan,points})
   }
   for(const [j,i] of incoming.entries()){
     // A repeated slot gets its own checks without shrinking the search budget.
     if(audit&&j&&signature(proposal(i))===signature(proposal(incoming[j-1])))repeatedSubmissions++;
     if(local.includes(i))propose(proposal(i),"Entered plan",185,[],
       "Entered on this device. Check the condition and test both paths.",i.test);
     else propose(proposal(i),batch.replay?batch.replay+" replay":"Local proposal",185,[],
       "Suggested by "+batch.model+". Test the trigger before using it.",i.test)
   }
   // All eligible new submissions are already in own. A second appearance
   // must not use a slot from the examination budget.
   if(!stable)for(const x of more)propose([first(x)],"Your idea",170);
   for(const x of own)propose([first(x)],"Your idea",n===1?120:77);
   const direct=pool.slice();
   for(const x of available)propose([first(x)],experiments.includes(x)?"Built-in experiment":"Separate step",39);
   const rotate=(xs,k)=>xs.length?xs.slice(k%xs.length).concat(xs.slice(0,k%xs.length)):[];
   // A failed test can create a new condition even when the initial list had no signals.
   for(const bad of failed.slice(-6).reverse()){
     const lost=losses(bad)[0];
     if(!lost)continue;
     const signal="the pilot misses “"+lost+"”";
     const combined=[...passed.flatMap(p=>names(p.plan)),...available];
     const choices=stable?rotate(canonical(combined),n-1):
       unique([...passed.flatMap(p=>names(p.plan)),...rotate(available,n-1)]);
     for(const b of choices.slice(0,8)){
       const parent=passed.find(p=>p.plan.length===1&&p.plan[0].action===b);
       const ids=[bad.id,...parent?[parent.id]:[]];
       propose([...bad.plan,{action:b,signal}],"Repair",141+(parent?8:0),ids,
          "This missed "+lost+". Use a reversible pilot only. Stop if reaching that point would itself violate a hard limit.");
       if(bad.plan.length>1)propose([...bad.plan.slice(0,-1),{action:b,signal:bad.plan.at(-1).signal}],
          "Replace a step",116,[bad.id],"Replace the last action and repeat the missed check · "+lost)
     }
   }
   // Treat passing programs as reusable blocks, and transfer their branching rule to a new first step.
   for(const good of passed.slice(-6).reverse()){
     for(const b of rotate(available,n-1).slice(0,8)){
       if(good.plan.length>1)propose([first(b),...good.plan.slice(1)],"Transfer a rule",135,[good.id],
         "Reuse the later steps with a different starting action. Check every outcome again.");
       for(const signal of rotate(signals,n-1).slice(0,2)){
         propose([...good.plan,{action:b,signal}],"Extend a success",127,[good.id],
            "Keep the tested steps together and add a contingency. This version needs its own evidence.")
       }
     }
   }
   const parents=[...passed.slice(-4),...history.filter(x=>!x.base&&x.status==="unknown").slice(-10).reverse()];
   for(const a of parents){
     for(const b of parents){
       if(a.id===b.id)continue;
       const p=a.plan.length+b.plan.length;
       propose([...a.plan,...b.plan],"Join two plans",71+(a.status==="pass"?25:0)+(b.status==="pass"?20:0),[a.id,b.id],
         "Run both parts in order. Check whether the second still works after the first.");
       if(p>=4&&a.plan.length>1&&b.plan.length>1)propose([...a.plan.slice(0,-1),...b.plan.slice(1)],"Exchange steps",86,[a.id,b.id],
         "Keep the opening steps of one plan and the response of another.")
     }
   }
   for(const a of parents.slice(0,8)){
     const start=rotate(available,n-1).slice(0,6);
     for(const b of start)for(const signal of rotate(signals,n-1).slice(0,2)){
       propose([...a.plan,{action:b,signal}],"New branch",72+3*a.plan.length,[a.id],"Try this only when the trigger can be observed in time.")
     }
   }
   const focus=(stable?rotate(methods,n-1):
     unique([...more,...own,...ordinary,...rotate(available,n-1)])).slice(0,14);
   for(const a of focus)for(const b of focus){
     if(a===b)continue;
     propose([first(a),first(b)],"Change the order",48);
     for(const signal of rotate(signals,n-1).slice(0,3))
       propose([first(a),{action:b,signal}],"Change course",54);
   }
   const cards=[];
   if(!rounds&&r.baseline)cards.push({text:r.baseline,family:"Usual method",via:"Starting point",base:true,parent:"",reason:"",plan:[first(r.baseline)]});
   if(r.independent){
     const engine=typeof module==="object"&&module.exports?require("./blind-rank"):window.BlindRank;
     const reference=[...history.map(h=>h.plan),...cards.map(c=>c.plan)];
     // Do not throw away a submitted trial just because four synthetic plans look different.
     // Only the action/condition arrays and prior plans enter the ordering.
     const top=[];
     // Reserve a challenge for an observed miss before trying unrelated mechanisms.
     // Unknown or conflicting results do not authorize treating the plan as disproved.
     const misses=new Set(failed.filter(x=>x.status==="fail").map(x=>x.id));
     const repairs=pool.filter(x=>misses.has(x.parent.split(" + ")[0]));
     const rewrites=repairs.filter(x=>x.family==="Replace a step");
     top.push(...engine.trials(rewrites.length?rewrites:repairs,reference,1));
     const fill=(options,n)=>top.push(...engine.trials(options.filter(x=>!top.includes(x)),
       [...reference,...top.map(x=>x.plan)],n));
     if(!top.length)fill(pool.filter(x=>x.plan.some(p=>p.signal)),1);
     fill(pool,4-top.length);
     const rest=engine.trials(direct.filter(x=>!top.includes(x)),[...reference,...top.map(x=>x.plan)],direct.length);
     const identity=c=>audit?signature(c.plan):key(c.text);
     const displayed=new Set(cards.map(identity));
     for(const {points,...card} of [...top,...rest]){
       if(displayed.has(identity(card)))continue;
       displayed.add(identity(card));cards.push({...card,base:false})
     }
     stats.direct=direct.length;
     stats.order="parts-v1";
     // Version the bounded selection separately from structural ranking.
     // A complete first-round cross product needs no cap-selection marker.
     if(stable&&(rounds||methods.length>14||signals.length>3))stats.pool="canonical-v2";
   }else{
   const picked=new Set(),starts=new Set(),known=new Set(history.map(a=>a.family));
   const rank=p=>p.points+(known.has(p.family)?0:6)-(picked.has(p.family)&&p.family!=="Local proposal"?29:0)
     -(starts.has(key(p.plan[0].action))?16:0)-p.plan.length;
   for(let k=0;k<4&&pool.length;k++){
     let best=0;
     for(let i=1;i<pool.length;i++)if(rank(pool[i])>rank(pool[best]))best=i;
     const {points,...card}=pool.splice(best,1)[0];
     if(cards.some(x=>key(x.text)===key(card.text))){k--;continue}
     picked.add(card.family);starts.add(key(card.plan[0].action));cards.push({...card,base:false})
   }
   }
   stats.generated=cards.filter(x=>!x.base).length;
   check(cards.length,"No new plans survived the checks. Add a different action or start a new search.");
   return {type:"round",more,batch,...(manual.length?{submitted:manual}:{}),notes,stats,cards:cards.map((x,i)=>({...x,id:"R"+n+"."+(i+1)})),...(audit?{ledger}:{})}
 }
 const api=Object.freeze({grow,request,paths,signature,submissions,parsePlans,needsParts});
 if(typeof module==="object"&&module.exports)module.exports=api;else window.Growth=api
})();
