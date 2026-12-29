// Read-only display of frozen decisions. The archive loader replays a selected case.
;(()=>{
 "use strict";
 const add=(p,tag,text="",cls="",id="")=>{
   const el=document.createElement(tag);
   if(cls)el.className=cls;
   if(id)el.id=id;
   el.textContent=text;p.append(el);return el
 };
 const button=(p,label,fn,cls="",id="")=>{
   const el=add(p,"button",label,cls,id);el.type="button";el.addEventListener("click",fn);return el
 };
 const methods=[
   ["fixed","Ordinary plan alone"],
   ["guarded","Add strict backups"],
   ["loose","Add one backup chosen for coverage"],
   ["short","Search again · up to two steps"],
   ["all","Search again · all frozen plans"]
 ];
 const has=(o,key)=>o[key]!=null;
 const count=(rows,key)=>rows.reduce((n,o)=>n+Number(has(o,key)),0);
 const extra=(rows,key,base)=>rows.filter(o=>has(o,key)&&!has(o,base)).length;
 const label=(e,i)=>(i+1)+" · "+e.problem.goal.split(/[.!?](?:\s|$)/)[0];
 const title=(e,i)=>label(e,i).slice(0,84)+(label(e,i).length>84?"…":"");
 const scores=(p,rows)=>{
   for(const [key,name] of methods){
     const n=count(rows,key),line=add(p,"div","","fgLine");
     const text=add(line,"div");
     text.style.cssText="display:flex;justify-content:space-between;gap:8px;align-items:baseline";
     add(text,"span",name);
     add(text,"b",n+" / "+rows.length).style.whiteSpace="nowrap";
     const track=add(line,"div");
     track.style.cssText="height:9px;border-radius:6px;background:#dae7e6;margin-top:6px;overflow:hidden";
     track.setAttribute("aria-hidden","true");
     const bar=add(track,"div");
     bar.style.height="100%";bar.style.width=(100*n/rows.length)+"%";
     bar.style.backgroundColor=key==="guarded"||key==="all"?"#007065":"#486e93"
   }
 };
 function render(root,data,loadExperiment){
   root.replaceChildren();
   if(!Array.isArray(data)||!data.length||data.some(e=>!e.outcomes?.length||e.cases.length!==e.outcomes.length)){
     add(root,"p","The comparison is incomplete. No scores are available.");return
   }
   const rows=data.flatMap(e=>e.outcomes);
   const gained=extra(rows,"guarded","fixed"),lost=extra(rows,"fixed","guarded");
   const unique=data.filter(e=>e.strict.length).length;
   const beyond=data.flatMap((e,i)=>e.outcomes.flatMap((o,j)=>has(o,"all")&&!has(o,"short")?[[i,j]]:[]));
   add(root,"h3","When did a backup help?");
   const intro=add(root,"div","","fgGood","bkOverview");
   add(intro,"strong","The full search solved "+beyond.length+" cases that no short plan could solve.");
   add(intro,"p","The original backup filter covered "+gained+" extra cases over one fixed plan and lost "+lost+". Only "+unique+" of "+data.length+" problems qualified.");
   add(intro,"small","That backup failed all 14 early checks. Its correlation could not be measured. A fallback score admitted it, so its difference remains unconfirmed.");
   add(root,"p","Cases solved out of the same "+rows.length+" simulations");
   scores(add(root,"div","","","bkScores"),rows);
   add(root,"p","With at most one backup each, the strict rule solved "+count(rows,"first")+" cases and the coverage rule solved "+count(rows,"loose")+". The coverage rule allows similar methods.");
   add(root,"small","For each problem, "+data[0].validation.length+" simulated cases helped select backups. The plans were then frozen and assessed on "+data[0].cases.length+" other cases. Searching again lets the software choose a plan after seeing the new conditions.");
   add(root,"small","These are related variations of "+data.length+" made-up problems. A miss can mean no plan was selected. The results do not measure how often these situations occur in real life.");

   const section=add(root,"div","","panel");
   add(section,"h3",beyond.length+" cases needed more than two steps");
   add(section,"p","The longer search found a working plan where every short plan missed. Tap a case to see the exact steps and checks.");
   const buttons=add(section,"div","","","bkBeyond");
   for(const [i,j] of beyond){
     const e=data[i],s=e.cases[j];
     button(buttons,"Case "+(j+1)+" · "+e.problem.goal.split(/[.!?](?:\s|$)/)[0]+" · "+s.limit+" "+e.problem.unit,()=>loadExperiment(i,j))
   }
   const details=add(root,"div","","panel");
   add(details,"h3","Explore any case");
   const problem=add(add(details,"label","Problem"),"select","","","bkProblem");
   data.forEach((e,i)=>{add(problem,"option",title(e,i)).value=String(i)});
   const sub=add(details,"div","","","bkDetail");
   const choice=add(add(details,"label","Simulated case"),"select","","","bkCase");
   const status=add(details,"p");status.setAttribute("aria-live","polite");
   button(details,"Show this plan and its checks",()=>loadExperiment(Number(problem.value),Number(choice.value)),"primary","bkOpen");
   const stamp=add(details,"details");
   add(stamp,"summary","Inspect this problem’s frozen record");
   const proof=add(stamp,"pre");
   const describe=o=>has(o,"fixed")?"Ordinary plan works":has(o,"guarded")?"Strict backup works":
     has(o,"loose")?"Coverage backup works":has(o,"short")?"Short search works":has(o,"all")?"Longer plan needed":"No plan found";
   function selected(){
     const e=data[Number(problem.value)],j=Number(choice.value),s=e.cases[j],o=e.outcomes[j];
     status.textContent="Budget · "+s.limit+" "+e.problem.unit+". "+describe(o)+".";
   }
   function change(){
     const e=data[Number(problem.value)];
     sub.replaceChildren();choice.replaceChildren();
     add(sub,"p",e.problem.goal);
     add(sub,"small",e.strict.length?"One backup qualified under the original fallback rule. Correlation is unconfirmed.":"No strict backup qualified.");
     scores(sub,e.outcomes);
     e.outcomes.forEach((o,j)=>{add(choice,"option",(j+1)+" · "+describe(o)).value=String(j)});
     proof.textContent="Selection cases · "+e.validation.length+"\nAssessment cases · "+e.cases.length+
       "\nOrdinary trial · "+(e.anchor??"none")+"\nStrict backups · "+(e.strict.join(", ")||"none")+
       "\nCoverage backup · "+(e.loose??"none")+"\nSearch lock\n"+e.lock+"\nSelection lock\n"+e.policyHash;
     selected()
   }
   problem.addEventListener("change",change);choice.addEventListener("change",selected);change()
 }
 window.BackupReport=Object.freeze({render})
})();
