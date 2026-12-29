// DOM only. All generated text is rendered as text, never markup.
;(()=>{
 "use strict";
 const core=window.PersonalSearch,engine=window.Growth;
 const add=(p,t,s="",c="")=>{const x=document.createElement(t);x.className=c;x.textContent=s;p.append(x);return x};
 function paths(box,row,mask=false){
   if(!row.plan)return;
   if(row.test&&!mask)add(box,"p","Test it · "+row.test,"gpStep");
   if(row.plan.length===1)return;
   const d=add(box,"details"),ways=engine.paths(row.plan);
   add(d,"summary","See how this plan runs · "+ways.length+(ways.length===1?" path":" paths"));
   add(d,"small","The software follows the steps for every yes/no combination. You still need to check which situations are possible and whether the actions work.");
   const gates=row.plan.filter(p=>p.signal);
   for(const path of ways){
     const label=path.flags.map((on,i)=>(on?"Yes":"No")+" · "+gates[i].signal).join("\n");
     if(label)add(d,"p",label);
     add(d,"p",path.actions.join("\n↓\n"),"gpStep")
   }
 }
 function progress(el,state,s,branch,jump){
   el.replaceChildren();
   const history=state.events.filter(e=>e.type==="round"),latest=history.at(-1),q=latest.stats;
   if(state.rules.independent){
     const advice=add(el,"p",window.IndependentRounds.decision(s),"gpStep");advice.id="psDecision";
     if(!state.rules.blindFollowup)add(el,"p","Older search. Earlier AI requests may have included your usual answer, prior plans or failed checks. Treat those results separately.","gpStep");
     const batches=history.filter(h=>h.batch).length;
     add(el,"small","Recorded AI batches · "+batches+". New AI requests leave out earlier answers and results. The software can still use failed checks to revise plans on this device.");
   }else add(el,"p","Original mode. AI requests can share your usual answer, ideas and failed checks. Edit as a new search to enable blind requests.","gpStep");
   add(el,"p",q.generated+" new plans · "+q.actions+" available actions · up to "+q.limit+" steps");
   add(el,"small","Only your recorded outcomes decide what worked. New plans always start untested.");
   const row=add(el,"div","","psRow");
   add(row,"button","Next round ↓").onclick=jump;
   add(row,"button","See what worked ("+s.passing.length+")").onclick=()=>{
     const filter=document.getElementById("psFilter");filter.value="pass";filter.dispatchEvent(new Event("change"));filter.scrollIntoView({block:"center"})
   };
   const d=add(el,"details");add(d,"summary","How did the search grow?");
   const trace=add(d,"div","","gpTrace"),max=Math.max(1,...history.map(h=>h.stats.eligible));
   history.forEach((h,i)=>{
     const b=add(trace,"span",String(h.stats.eligible));add(b,"i").style.height=(64*h.stats.eligible/max)+"px";add(b,"span","R"+(i+1))
   });
   add(d,"small","Bars count eligible proposals examined each round. A larger pool does not mean a better answer.");
   history.forEach((h,i)=>{
     const a=h.stats;
     add(d,"p","Round "+(i+1)+" · "+a.examined+" considered, "+a.duplicate+" repeats, "+a.rejected+" rule violations. Tested "+a.paths+" paths across "+a.eligible+" eligible proposals. Shortlisted "+a.generated+".");
     if(h.batch)add(d,"small",(h.batch.replay?h.batch.replay+" replay":"Local generation")+" · "+h.batch.model+" · Ollama "+h.batch.version+" · seed "+h.batch.seed+" · "+h.batch.ideas.length+" proposals · digest "+h.batch.digest);
     for(const hit of h.notes)add(d,"small",hit.id+" missed "+hit.failed.join(", ")+" ")
   });
   add(d,"p","The search rejects repeated actions, duplicate conditions, excluded terms and oversized plans. "+
     (state.rules.independent?"It tries a revision for a failed check or a conditional plan when possible. It fills up to four spots by differences in actions and triggers. Other eligible submissions also stay available. Authors and popularity earn no points.":"It favors repairs, different starting points and branches built on successes.")+" Multiple phrases can still describe the same idea.");
   const learn=add(el,"details");add(learn,"summary","Learn when to use each plan");
   add(learn,"p","Select 2–5 plans. Enter results for past situations to test new switching rules automatically. Each situation needs at least one number known before choosing.");
   const boxes=[];
   for(const x of s.rows.filter(r=>!r.block&&!r.comparisonOnly)){
     const l=add(learn,"label","","flag"),c=add(l,"input");c.type="checkbox";
     c.disabled=x.text.length>600;c.checked=!c.disabled&&(x.base||x.status==="pass")&&boxes.filter(b=>b.checked).length<5;
     c.value=x.id;boxes.push(c);add(l,"span",x.id+" · "+x.text.slice(0,96)+(c.disabled?" (over 600 characters)":""))
   }
   const btn=add(learn,"button","Use these plans"),msg=add(learn,"small");
   btn.id="psLearn";
   btn.onclick=()=>{
     const checked=boxes.filter(b=>b.checked);
     if(checked.length<2||checked.length>5){msg.textContent="Choose between two and five plans.";return}
     branch({goal:state.rules.goal,actions:checked.map(b=>s.rows.find(r=>r.id===b.value).text)})
   }
 }
 function local(root,bind,run){
   const stage=root.id.endsWith("Start")?"Start":"Next";
   root.className="gpChoices";
   const hint=add(root,"p"),load=add(root,"button","Choose a local AI on my PC"),label=add(root,"label","Installed model"),model=add(label,"select");
   const review=add(root,"button","Inspect data for this request"),preview=add(root,"pre","","gpStep");
   preview.hidden=review.hidden=true;preview.style.overflowWrap="anywhere";
   const btn=add(root,"button","Generate ideas to test","primary"),status=add(root,"small");
   load.id="gpLoad"+stage;model.id="gpModel"+stage;btn.id="gpGenerate"+stage;
   status.setAttribute("role","status");label.hidden=btn.hidden=true;
   const link=add(root,"a","After opening it, go to idea search →");link.href="http://127.0.0.1:15504/#grow";
   link.target="_blank";link.rel="noopener noreferrer";
   bind(load,async()=>{
     status.textContent="Checking installed models…";
     try{
       const reply=await window.studio.post("/api/discovery/models");
       if(!reply.models.length)throw Error("No supported local model is installed.");
       model.replaceChildren(...reply.models.map(n=>new Option(n,n)));
       label.hidden=btn.hidden=review.hidden=false;load.hidden=true;status.textContent="Nothing runs until you confirm. A large model can slow down this PC. In the saved test, Qwen 4B gave no usable local reply."
     }catch(e){status.textContent="";throw e}
   });
   review.id="gpReview"+stage;preview.id="gpData"+stage;
   document.getElementById("psQuestion").addEventListener("input",()=>{preview.hidden=true;preview.textContent=""});
   bind(review,async()=>{
     await run(async body=>{preview.textContent=JSON.stringify(body,null,2);preview.hidden=false;return null},model.value)
   });
   bind(btn,async()=>{
     const service=window.studio;
     if(!service?.data?.discovery||!model.value)throw Error("This session does not allow local generation.");
     status.textContent="";
     try{
       await run(async body=>{
         const scope=body.stage?"The model sees your goal, facts and limits, checks and exclusions. Earlier answers and results stay out.":"Original mode includes limits, checks, actions and recent failures.";
         const caution=window.WordingView.inspectPacket(body);
         if(!confirm("Ask "+body.model+" on your PC for one reply? "+scope+" Observation notes stay private. No cloud or retries."+(caution?"\n\n"+caution:"")))return null;
         status.textContent="Generating on your PC. Keep this tab open. This can take a few minutes.";
         const lock=document.getElementById("psQuestion");
         lock.inert=true;
         try{
           const batch=await service.post("/api/discovery/generate",body);
           if(batch.model!==body.model)throw Error("Model mismatch. Search unchanged.");
           if(body.stage&&batch.status==="abstained"&&Array.isArray(batch.ideas)&&!batch.ideas.length){
             throw Error("The model offered no plan. This does not prove the problem is impossible. Review the facts and limits or build plans without AI. Nothing was added or retried.")
           }
           return batch
         }finally{lock.inert=false}
       },model.value)
     }finally{status.textContent=""}
   });
   return (on)=>{
     preview.hidden=true;preview.textContent="";
     root.hidden=!on;
     if(!on)return;
     const config=window.studio?.data,enabled=config?.discovery===true;
     link.hidden=!(config&&!config.remote&&!enabled&&location.port==="15503");
     hint.textContent=enabled?"Want ideas specific to your problem? Ask Ollama on this PC for a starting action, a signal to change course and a test.":config?.remote?"Local AI is off for this session. To use it, pair again from the PC with trusted HTTPS and local ideas enabled.":"For local AI, double-click Open Idea Search on the PC. Save your search before switching. The software search works here without AI.";
     load.hidden=!enabled||!!model.value;
     label.hidden=btn.hidden=review.hidden=!enabled||!model.value
   }
 }
 window.GrowthView={paths,progress,local}
})();
