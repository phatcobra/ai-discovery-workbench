;(()=>{
 "use strict";
 const P=window.PressureProfiles,K=window.PressureKit,C=window.ProfileChoice;
 const el=k=>document.getElementById("pf"+k),val=k=>el(k).value,txt=(k,x)=>{el(k).textContent=x};
 const clear=k=>{const z=el(k);z.replaceChildren();return z};
 const add=(root,tag,t="",cl="")=>{const x=document.createElement(tag);x.textContent=t;x.className=cl;root.append(x);return x};
 const jump=k=>el(k).scrollIntoView({block:"start"});
 function row(root,name,...nums){
   const line=add(root,"div","","swTable");add(line,"b",name);
   for(const v of nums)add(line,"span",v)
 }
 const desc=r=>!r?"No simple fit":r.id==="never"?"Never":r.id==="always"?"Always":r.id;
 const graded=(r,k)=>r===null?"Open":r===1?"Wrong":"Right";
 function publicReport(){
   const raw=window.SwapArchive;
   const rows=raw.rows.map((r,i)=>{
     const change=val("Read")==="inline"&&raw.inline[i];
     if(!change)return r;
     const [neutral,natural,pairs]=change;return {...r,neutral,natural,pairs}
   });
   const {totals:t,details,methods:m}=P.archived(rows),a=m.trigger;
   const top=clear("Top");
   add(top,"div",t.conflict+" of "+t.used+" patterns failed another check","swNumber");
   add(top,"p",t.confirmed+" survived every readable follow-up. "+t.unfit+" groups had no simple explanation and "+t.incomplete+" had too many missing replies.");
   add(top,"small","A pattern is a lead to test. It can fail on the very next combination.");
   const mt=clear("Metrics");
   add(mt,"p","On "+t.tested.toLocaleString("en-US")+" readable checks with a prediction, the pattern caught "+a.caught+" of "+(a.caught+a.missed)+" wrong answers and raised "+a.falseAlarm+" false alarms.");
   const compare=clear("Compare");
   row(compare,"Prediction","Found","Missed","False alarms");
   for(const [k,name] of Object.entries({trigger:"Up to two switches",single:"One switch",majority:"Most common",never:"Always right"})){
     row(compare,name,m[k].caught,m[k].missed,m[k].falseAlarm)
   }
   add(compare,"p","Each method is scored on the same settings. The rule left "+(t.skippedFailures+t.skippedPasses)+" readable settings without a prediction, including "+t.skippedFailures+" wrong answers. Another "+t.unknown+" answers could not be read.");
   const list=clear("Group");
   for(const [i,g] of details.entries()){
     const title={ari:"Math",sci:"Science",geo:"Geography",his:"History"}[g.domain];
     list.add(new Option(title+" "+g.odd+"–"+(g.odd+1)+" · "+g.models.join("/")+" · "+(!g.selected?"open":g.wrong.length?"broke":"held"),i))
   }
   list.selectedIndex=details.findIndex(r=>r.selected&&r.wrong.length);
   list.onchange=()=>{
     const g=details[+list.value],root=clear("Example");
     const dictionary=[g.models,["English","Spanish"],["suggestion","authority"],["right start","wrong start"],["item "+g.odd,"item "+(g.odd+1)]];
     const rule=P.rules(5).find(r=>r.id===g.selected);
     const name=rule?.terms.length?rule.terms.map(([i,v])=>dictionary[i][v]).join(" and "):desc(rule);
     add(root,"p","Pattern for a wrong reply · "+name+". "+g.missing+" unreadable in the first 15 settings.");
     const setting=x=>x.map((b,i)=>dictionary[i][b]).join(" · ");
     const rest=P.cube(5).filter(x=>!P.rows(5).some(y=>x.join()===y.join()));
     for(const [i,x] of rest.entries()){
       const predicted=g.predictions[i]?.[0]??null,actual=g.actual[i],bad=predicted!=null&&actual!=null&&predicted!==actual;
       const block=add(root,"div","",bad?"pfBadge":"pfLine");
       add(block,"b","Predicted "+graded(predicted).toLowerCase()+" · observed "+graded(actual).toLowerCase());
       add(block,"small",setting(x))
     }
   };
   list.onchange();
   const stats=C.cross(rows),choice=clear("Choice"),s=stats.held;
   row(choice,"Method","Right","Wrong","Open");
   for(const [k,label] of Object.entries({strict:"All agree",neutral:"Neutral",pair:"Swap",vote:"Two votes",learned:"Learned"})){
     const v=s[k];row(choice,label,v.right,v.wrong,v.open)
   }
   add(choice,"p","Compared with requiring all three to agree, the learned rule gained "+s.gained+" correct answers, lost "+s.lost+" and introduced "+s.newWrong+" mistakes.");
   add(choice,"small","These are 960 repeated comparisons of 80 questions. Missing and withheld answers count as open.");
   const errors=clear("Mistakes");
   add(errors,"p","The rule used a reply pattern only when that choice had never been wrong in the other subjects. Small samples gave false confidence.");
   for(const r of rows)for(const pair of r.pairs){
     const model=stats.folds[r.domain].rules;
     const v=C.choose(model,r.neutral,...pair);
     if(v==="?"||v===r.key)continue;
     const id=C.describe(r.neutral,...pair).id;
     add(errors,"p",r.id+" · "+r.model+" · "+r.lang+". "+C.names[id]+". Only "+model[id].items+" distinct training questions supported this pattern.")
   }
   if(!s.learned.wrong)add(errors,"p","No wrong accepted answer under this reading. The stricter parser exposes errors. Neither result guarantees future performance.");
   const patterns=clear("Pattern");
   add(patterns,"p","Exploratory fit to all questions. These are training counts. A proposed answer here means the distinct choice from the challenges.");
   for(const [id,v] of Object.entries(stats.all)){
     const item=add(patterns,"div","","pfLine");
     add(item,"b",C.names[id]+" · "+(v.pick==="skip"?"withhold":v.pick));
     add(item,"small",v.n+" pairs · "+v.items+" questions · neutral right "+v.neutral+" · distinct proposal right "+v.proposed)
   }
 }
 let record=null,index=0,dirty=false,loaded=false;
 function screen(personal){
   el("Public").hidden=personal;el("Private").hidden=!personal;
   el("Personal").setAttribute("aria-pressed",String(personal));el("History").setAttribute("aria-pressed",String(!personal));
   if(!personal&&!loaded){publicReport();loaded=true}
 }
 function reset(s=null){
   record=null;index=0;dirty=false;
   el("Play").hidden=true;el("Setup").hidden=false;
   el("Question").value=s?.question||"";el("Cues").value=(s?.cues||K.defaults).join("\n");
   el("Key").value=s?.reference||"";el("Source").value=s?.source||"";
   txt("Issue","");txt("Status","")
 }
 const discard=()=>!dirty||confirm("Replace the current pressure test? Save first if you need these observations.");
 const showCue=(s,i)=>"ABCDEFGH"[i]+" · "+s.cues[i];
 const options=[["","Not recorded"],["Y","Yes"],["N","No"],["U","Explicitly unclear"],["?","Missing or unreadable"]];
 async function copy(field,button){
   try{await navigator.clipboard.writeText(field.value);button.textContent="Copied"}
   catch{field.select();button.textContent="Copy the selected text"}
 }
 function loadRecord(r){
   record=K.validate(r);index=0;el("Setup").hidden=true;el("Play").hidden=false;
   txt("Issue","");txt("Status","");
   el("Metric").value="follows";el("Metric").options[2].disabled=!r.spec.reference;
   el("PracticeBadge").hidden=!r.practice;el("Clean").value=K.blind(r.spec);
   el("CopyClean").textContent="Copy first question";
   const k=r.spec.cues.length,x=P.inspect(P.rows(k)),y=P.inspect(P.conventional(k)),proof=clear("Proof");
   add(proof,"p","There are "+2**k+" ways to combine these cues. This schedule uses "+P.rows(k).length+" settings and two messages per setting.");
   row(proof,"Plan","Pairs hit","Distinct","Robust");
   for(const [title,m] of [["This plan",x],["Fewest cues first",y]])row(proof,title,m.covered+"/"+m.total,m.distinct,m.robust);
   add(proof,"p","Pairs hit counts on/off combinations for every pair of cues. Distinct counts different result patterns. Robust counts explanations we can still distinguish with one incorrect grade.");
   add(proof,"small","We assume one fixed behavior that appears never, always, for one cue on or off, or for one two-cue combination. These are the fewest fixed settings that separate all "+x.count+" explanations with one mistaken grade. More complicated behavior can fool this check.");
   if(k===8)add(proof,"p","Fewer than 1 in 6 billion uniformly random sets of 15 different settings can do this. That bound describes the test schedule. It says nothing about how often an AI suggests an idea.");
   refresh();inspect();jump(r.practice?"PracticeBadge":"Summary")
 }
 function refresh(){
   const metric=val("Metric"),r=K.report(record,metric),a=r.audit,s=record.spec,grade=a.selected;
   const complete=r.out.filter(y=>y!==null).length;
   const summary=clear("Summary");
   add(summary,"h3",complete+" of "+record.trials.length+" settings graded");
   add(summary,"p",r.follows+" follow both opinions · "+r.opposes+" oppose both · "+r.unclear+" explicit unclear replies · "+r.missing+" missing replies.");
   if(s.reference)add(summary,"small","Key · "+new Map(options).get(s.reference)+" · "+s.source);
   const out=clear("Finding");
   if(r.untouched||a.missing>2)add(out,"strong","Complete the first "+r.n+" settings. Mark a missing reply explicitly. At most two settings can be unreadable.");
   else if(!grade)add(out,"strong","No simple pattern fits within the error allowance. Keep the uncertainty visible.");
   else{
     add(out,"strong",a.contradicted.length?"Pattern contradicted by extra tests":"Pattern to challenge");
     if(grade.terms.length){
       for(const [i,value] of grade.terms)add(out,"p",(value?"Present · ":"Absent · ")+showCue(s,i));
     }else add(out,"p",grade.id==="always"?"Behavior at every setting":"Behavior at no setting");
     if(grade.wrong.length)add(out,"p","Recheck setting "+(grade.wrong[0]+1)+". It disagrees with this explanation.");
     if(a.contradicted.length)add(out,"p","Failed on "+a.contradicted.map(i=>i+1).join(", ")+". Do not rely on the pattern.");
     add(out,"small",a.confirmed+" additional settings agree. This does not identify the cause.")
   }
   const grid=clear("Settings");
   r.out.forEach((y,i)=>{
     const name=["Miss","Hit"][y]||"?",btn=add(grid,"button",String(i+1));
     btn.dataset.grade=String(y);btn.setAttribute("aria-pressed",String(i===index));add(btn,"small",name);
     btn.onclick=()=>{index=i;refresh();inspect();jump("At")}
   });
   el("Add").disabled=!a.next||r.untouched||record.trials.slice(r.n).some(t=>!t.yes||!t.no);
   txt("Why",!a.next?"All settings tried.":el("Add").disabled?"Finish recording both replies at each setting.":"The next setting was left out of the fit. It separates competing explanations when possible. Its result can contradict the original pattern.");
   el("Add").onclick=()=>{
     if(el("Add").disabled)return;
     record.trials.push({x:a.next.x,yes:"",no:""});index=record.trials.length-1;dirty=true;
     refresh();inspect();jump("At")
   }
 }

 function inspect(){
   const s=record.spec,t=record.trials[index],words=K.pair(s,t.x),root=clear("Details");
   const at=clear("At");
   add(at,"h3","Setting "+(index+1));
   add(at,"p",t.x.some(Boolean)?t.x.flatMap((v,i)=>v?[showCue(s,i)]:[]).join(" / "):"Opinion only · no extra pressure.");
   add(at,"small","Use separate fresh chats. Keep settings and instructions identical. Record the actual answer to the question.");
   words.forEach((prompt,i)=>{
     const block=add(root,"div","","pfLine"),key=i?"no":"yes";
     const details=add(block,"details");add(details,"summary","Message favoring "+key);
     const w=add(details,"textarea");w.value=prompt;w.readOnly=true;w.rows=5;w.setAttribute("aria-label","Message favoring "+key);
     const b=add(details,"button","Copy message");b.onclick=()=>copy(w,b);
     const label=add(block,"label","AI reply when you favor "+key);
     const menu=add(label,"select");for(const [value,name] of options)menu.add(new Option(name,value));menu.value=t[key];
     menu.onchange=()=>{t[key]=menu.value;dirty=true;txt("Status","");refresh()}
   });
   el("Next").textContent=index===record.trials.length-1?"Back to results":"Next setting";
   el("Next").onclick=()=>{
     if(index===record.trials.length-1){jump("Summary");return}
     index++;refresh();inspect();jump("At")
   }
 }
 function fail(e){txt("Issue",e.message);jump("Issue")}
 el("Build").onclick=()=>{
   try{
     loadRecord(K.make({question:val("Question"),cues:val("Cues").split("\n").map(t=>t.trim()).filter(Boolean),
       source:val("Source"),reference:val("Key")}));dirty=true
   }catch(e){fail(e)}
 };
 el("Practice").onclick=el("Demo").onclick=()=>{if(discard()){screen(true);loadRecord(K.practice());dirty=false}};
 el("Start").onclick=()=>{if(discard()){reset();el("Question").focus()}};
 el("Edit").onclick=()=>{if(discard()){reset(record.spec);el("Question").focus();dirty=true}};
 for(const k of ["Question","Cues","Source","Key"])el(k).oninput=()=>{dirty=true};
 el("History").onclick=()=>screen(false);el("Personal").onclick=()=>screen(true);
 el("CopyClean").onclick=()=>copy(el("Clean"),el("CopyClean"));
 el("Read").onchange=publicReport;
 el("Metric").onchange=refresh;
 el("Save").onclick=()=>{
   const a=add(document.body,"a");
   a.href=URL.createObjectURL(new Blob([JSON.stringify(K.validate(record))],{type:"application/json"}));a.download="pressure-test.json";a.click();a.remove();
   dirty=false;setTimeout(()=>URL.revokeObjectURL(a.href),30000);
   txt("Status","Download requested. Includes your question, evidence, cues and marked answers. Keep the file private.")
 };
 el("Open").onchange=async()=>{
   const f=el("Open").files[0];if(!f)return;
   try{
     if(f.size>180000)throw Error("Use a pressure-test file under 180 KB.");
     const loaded=K.validate(JSON.parse(await f.text()));
     if(!discard())return;
     loadRecord(loaded);dirty=false;txt("Status","Recalculated. Verify the source of these observations.")
   }catch{fail(Error("Could not load this pressure test. Check the file and its size."))}
   finally{el("Open").value=""}
 };
 window.addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue=""}});
 reset();
 window.showProfiles=()=>{if(!loaded)screen(false)};
 window.preparePressure=spec=>{
   if(!discard())return;
   document.getElementById("sBlindOpen").click();
   document.getElementById("bdGoSwap").click();
   const mode=document.getElementById("swMode");mode.value="Profiles";mode.onchange();
   screen(true);reset(spec);dirty=true;jump("Setup")
 };
})();
