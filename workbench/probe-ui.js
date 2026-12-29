;(()=>{
 "use strict";
 const t=window.ProbeStudy,fixed=window.ProbeFixed,$=k=>document.getElementById("pr"+k),method=document.getElementById("methodText");
 const protocol=()=>$("Protocol").value==="fixed"?fixed:t;
 const reader=spec=>spec?.version===fixed.version?fixed:spec?.version===window.ProbeFormat.version?window.ProbeFormat:t;
 const show=(k,v)=>$(k).hidden=!v, text=(k,v)=>$(k).textContent=v, mode=()=>$("Mode").value;
 const label={ordinary:"Ordinary list",prompted:"With my prompt"};
 const examples={routes:["SAET SBET SBET SAET SDGT","SAET SBFT SCGT SDET SBET"],
   stock:["AA BCDEF FEDCB ABCD CCFFF","AA BCDEF CCFFF EEFGG CDFFFG"],
   news:["AC BC BF GH CB","AC BC CD CE BE"]};
 let preview=null,log=null,busy=false,dirty=false,initial=null,trio=null;
 const draftDefault=()=>document.getElementById("methodChecked").defaultValue;
 const matched=()=>mode()==="matched";
 const trioLabels={ordinary:"Ordinary list",prompted:"Prompt A",draft:"Prompt B"};
 function add(parent,tag,value){
   const n=document.createElement(tag);n.textContent=value;parent.append(n);return n
 }
 function hint(s=""){text("Notice",s);show("Notice",!!s)}
 function see(k){if(!document.getElementById("sTrialPane").hidden)$(k).scrollIntoView({block:"start"})}
 function task(){
   const id=$("Task").value,x=t.bank[id],code=fixed.controls[id],useFixed=protocol()===fixed;
   text("Anchor",useFixed?"Each chat gets "+code+" as the checked starting answer. It returns just four alternatives. A dash skips a slot.":
     "Each chat must find a valid starting answer and four alternatives. A dash skips a slot.");
   text("Brief",x.brief+"\n\nPossible changes, one at a time. "+x.scenarios.join(" · ")+
     (useFixed?"\n\nWe supply the first choice. "+code+" · "+x.check(code).reason:""))
 }
 function select(){
   $("Protocol").disabled=matched();
   if(matched())$("Protocol").value="fixed";
   show("Manual",mode()==="manual"||matched());show("Local",mode()==="ollama");show("Edit",mode()!=="example");
   show("Second",matched());
   text("FirstLabel",matched()?"Prompt A · from the prompt page or your edits":"Instructions for the second list");
   text("Start",mode()==="example"?"See example results":matched()?"Review three prompts":"Review both prompts");
   text("Hint",mode()==="example"?"Both replies are handwritten. Changing the prompt cannot change this example.":
     matched()?"Use three fresh chats with the same settings. Try the ordinary question once, then A and B separately. Paste the first replies unchanged. This page calls no model.":
     mode()==="manual"?"Use two fresh chats with identical settings. Enter both first replies without fixing mistakes.":
     "Two local replies. No paid API, download or automatic retry. A CPU-only run can slow the whole PC. Check free memory and GPU use before confirming.");
   const stale=mode()==="ollama"&&protocol()===fixed&&!window.studio?.data?.fixedPractice;
   $("Start").disabled=stale;
   if(stale)text("Hint","The running PC server predates checked starting answers. Reopen the dashboard server before using this local option. Pasted replies work now.")
 }
 function setup(){
   preview=null;log=null;trio=null;dirty=false;hint();show("New",false);show("Setup",true);show("Pair",false);show("Out",false);
   $("Texts").replaceChildren();select();task()
 }
 function loadPrompt(){initial=method.value;$("Prompt").value=initial}
 window.openPractice=()=>{
   const server=window.studio?.data;
   const allowed=server?.live===true&&server.practice===true;
   show("Legacy",server?.live===true&&server.remote===false&&!server.practice);
   $("Mode").querySelector('[value="ollama"]').disabled=!allowed;
   if(!allowed&&mode()==="ollama")$("Mode").value="manual";
   if(!preview&&!log&&!busy){
     if(initial===null||$("Prompt").value===initial)loadPrompt();
     select();task()
   }
 };
 for(const [id,x] of Object.entries(t.bank))$("Task").add(new Option(x.name,id));
 $("Draft").value=draftDefault();
 $("Defaults").onclick=()=>{$("Prompt").value=method.defaultValue;$("Draft").value=draftDefault()};
 $("Task").onchange=task;$("Protocol").onchange=()=>{task();select()};$("Mode").onchange=()=>{
   select();task();if(matched())$("Edit").open=true
 };$("Reset").onclick=loadPrompt;
 function action(k,run){
   $(k).onclick=async()=>{
     if(busy)return;
     busy=true;hint();$(k).disabled=true;
     try{await run()}catch(e){hint(e.message||"Unable to check this comparison.");see("Notice")}
     finally{busy=false;$(k).disabled=false;if(k==="Start")select()}
   }
 }
 action("List",async()=>{
   $("Model").length=1;
   const list=await window.studio.post("/api/practice/models");
   for(const name of list.models)$("Model").add(new Option(name,name));
   if(!list.models.length)throw Error("No supported local model found. Check Ollama on your PC.")
 });
 function present(spec){
   show("Setup",false);show("Pair",true);show("New",true);show("Run",true);
   const local=spec.source.kind==="ollama",three=!!preview.draft;
   const fields=three?{ordinary:spec.ordinary,prompted:spec.prompted,draft:preview.draft.prompted}:{ordinary:spec.ordinary,prompted:spec.prompted};
   const names=three?trioLabels:label;
   text("Title",t.bank[spec.id].name);
   text("Info",(local?spec.source.model+" · Ollama "+spec.source.version+" · temperature 0.3 · seed 42 · 192 output tokens per reply.":spec.source.label)+
     (spec.control?" · All start with "+spec.control+". "+(local?"Ollama receives the same four-slot schema on both requests.":'Paste each original JSON reply, for example {"codes":["-","-","-","-"]}.'):""));
   $("Texts").replaceChildren();
   for(const [k,question] of Object.entries(fields)){
     const box=add($("Texts"),"details","");
     add(box,"summary",names[k]+" · read prompt");
     const field=add(box,"textarea","");field.rows=6;field.readOnly=true;field.value=question;field.id="pr"+k+"Question";
     if(!local){
       const copy=add($("Texts"),"button","Copy "+names[k]);
       copy.onclick=async()=>{
         try{await navigator.clipboard.writeText(question);copy.textContent="Copied"}
         catch{box.open=true;field.focus();field.select();copy.textContent="Use Copy on selected text"}
       };
       const reply=add(add($("Texts"),"label",names[k]+" reply"),"textarea","");
       reply.id="pr"+k;reply.rows=5;reply.maxLength=12000;reply.spellcheck=false;reply.oninput=()=>{dirty=true}
     }
   }
   text("Confirm",local?"This sends both prompts to Ollama on this PC. Prompts and replies are saved locally. A CPU run can take several minutes per reply.":"A blank box means the reply is missing.");
   text("Run",local?"Run 2 local replies":three?"Check all three replies":"Check both replies");see("Pair")
 }
 action("Start",async()=>{
   const id=$("Task").value,kind=mode(),instructions=$("Prompt").value,model=$("Model").value;
   const api=protocol();
   if(kind==="example"){
     const spec=await api.plan(id,method.defaultValue,{kind,label:"Handwritten example"});
     const [a,b]=examples[id].map(s=>t.pasted(api===fixed?JSON.stringify({codes:s.split(" ").slice(1)}):s.split(" ").join("\n")));
     return render(await api.record(spec,{ordinary:a,prompted:b}))
   }
   if(kind==="ollama"){
     if(!model)throw Error("Find installed models and choose one first.");
     const body={task:id,instructions,model,confirm:null};
     if(api===fixed)body.protocol="fixed";
     const {spec,token}=await window.studio.post("/api/practice",body);
     const local=await api.plan(id,instructions,spec.source);
     if(spec.lock!==local.lock||model!==spec.source.model)throw Error("Dashboard changed. Reload and review.");
     preview={spec:local,body:{...body,confirm:token}}
   }else{
     const source={kind:"manual",label:$("Label").value.trim()};
     const spec=await api.plan(id,instructions,source);
     const draft=matched()?await fixed.plan(id,$("Draft").value,source):null;
     if(draft&&draft.instructionHash===spec.instructionHash)throw Error("A and B are identical. Edit one prompt or restore the two defaults.");
     preview={spec,draft}
   }
   present(preview.spec)
 });
 action("Run",async()=>{
   if(preview.body){
     const {spec,body}=preview;
     if(!confirm("Generate two replies with local "+spec.source.model+" for "+t.bank[spec.id].name+"?"))return;
     show("Run",false);hint("Running on the PC. Keep this page open. No automatic retries.");
     const result=await reader(spec).restore(await window.studio.post("/api/practice",body));
     if(result.spec.lock!==spec.lock)throw Error("The result doesn't match the preview.");
     render(result)
   }else{
     const replies=Object.fromEntries(t.arms.map(k=>[k,t.pasted($(k).value)]));
     const a=await reader(preview.spec).record(preview.spec,replies);
     if(!preview.draft)return render(a);
     const b=await fixed.record(preview.draft,{ordinary:replies.ordinary,prompted:t.pasted($("draft").value)});
     renderTriple(await combine(a,b),false)
   }
 });
 for(const [id,doc] of Object.entries(window.fiveSlotRecords)){
   const key="Saved"+id;
   const btn=add($("Saved"),"button",t.bank[id].name+" →");
   btn.id="pr"+key;
   add(btn,"small","Working alternatives out of 4 · "+doc.results.ordinary.alternatives+
     " without your prompt · "+doc.results.prompted.alternatives+" with it");
   action(key,async()=>render(await window.ProbeFormat.restore(doc),"saved"))
 }
 for(const [id,doc] of Object.entries(window.savedNine)){
   const key="Nine"+id;
   const btn=add($("Nine"),"button",t.bank[id].name+" →");
   btn.id="pr"+key;
   const scores=[doc.a.results.ordinary,doc.a.results.prompted,doc.b.results.prompted];
   add(btn,"small",scores.map((s,i)=>["Ordinary","A","B"][i]+" "+(s.complete&&s.control&&!s.invalid?s.alternatives:"unscored")).join(" · "));
   action(key,async()=>renderTriple(await restoreTriple(doc),"nine"))
 }
 async function restoreTriple(raw){
   const checked=await combine(await fixed.restore(raw.a),await fixed.restore(raw.b));
   if(checked.version!==raw.version||checked.hash!==raw.hash||Object.keys(raw).length!==4)throw Error();
   return checked
 }
 async function combine(a,b){
   // Both components have already been rebuilt by the fixed-start checker.
   const first=a.spec.source,second=b.spec.source;
   const sameSettings=first.kind==="manual"?first.label===second.label:
     first.kind==="ollama"&&["model","version","digest","think"].every(k=>first[k]===second[k])&&
     Object.keys(first.options).every(k=>first.options[k]===second.options?.[k]);
   if(first.kind!==second.kind||!sameSettings||
      a.spec.id!==b.spec.id||a.spec.ordinary!==b.spec.ordinary||a.spec.instructionHash===b.spec.instructionHash||
      ["text","done_reason","eval_count","prompt_eval_count"].some(k=>a.replies.ordinary[k]!==b.replies.ordinary[k]))
     throw Error("These comparisons need the same ordinary reply, task and settings, and different prompts.");
   const version=first.kind==="manual"?"manual-three-v1":"ollama-three-v1";
   const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode([version,a.hash,b.hash].join("/")));
   return {version,a,b,hash:Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,"0")).join("")}
 }
 function renderTriple(group,reopened,which="a"){
   const {a,b}=group,all=a.results.comparable&&b.results.comparable;
   render(group[which],reopened,which==="a"?"Prompt A":"Prompt B");
   trio=group;
   show("Three",true);const box=$("Three");
   if(reopened==="nine"){
     add(box,"small","Saved Modal run · Qwen 3.5 4B · A is the original prompt · B is the draft. The supplied answer earns no credit.")
   }else if(group.version==="ollama-three-v1"){
     const {model,version,options}=a.spec.source;
     add(box,"small","Imported Ollama record · "+model+" · version "+version+" · seed "+options.seed+
       " · temperature "+options.temperature+". Scores rechecked. The file cannot prove the source of the replies.")
   }
   add(box,"h3",all?"Which answers worked?":"No fair three-way comparison");
   add(box,"p",all?"Count distinct working alternatives. Check whether they cover different situations. This is one trial.":"A reply is missing or invalid. The remaining counts are descriptive only.");
   for(const [title,y] of [["Ordinary list",a.results.ordinary],["Prompt A",a.results.prompted],["Prompt B",b.results.prompted]]){
     const ok=y.complete&&y.control&&!y.invalid;
     add(box,"strong",title+" · "+(ok?y.alternatives+" of 4":"Unscored"));
     if(ok){
       const rail=add(box,"div","");rail.className="s-rail";
       const bar=add(rail,"span","");bar.style.width=(25*y.alternatives)+"%";
       add(box,"p",y.families+" groups · "+y.patterns+" new patterns · "+y.added+" extra situations covered")
     }else add(box,"p",y.invalid||"Missing or incomplete reply.")
   }
   add(box,"small","Both comparisons share one ordinary reply. The details and repair tool below follow the selected prompt.");
   for(const k of ["a","b"]){
     const button=add(box,"button","Inspect prompt "+k.toUpperCase());
     button.disabled=k===which;
     button.onclick=()=>{
       const unsaved=dirty;
       renderTriple(group,reopened,k);
       dirty=unsaved
     }
   }
   if(!all){text("Take","No fair three-way comparison.");text("Cases","One or more replies could not be scored.")}
   see("Out")
 }
 function render(doc,reopened=false,selected=""){
   const {spec,results:r}=doc,s=spec.source,x=t.bank[spec.id],a=r.ordinary,b=r.prompted;
   trio=null;show("Three",false);$("Three").replaceChildren();
   label.prompted=selected||"With my prompt";
   log=doc;dirty=!reopened&&s.kind!=="example";hint();
   $("Found").replaceChildren();$("Radius").value="1";show("Lab",a.complete||b.complete);
   show("Setup",false);show("Pair",false);show("Out",true);show("New",true);
   text("Origin",(selected?selected+" vs ordinary · ":"")+x.name+" · "+(s.kind==="example"?"Handwritten example only":s.kind==="manual"?"Pasted · "+s.label:"Ollama · "+s.model)+
     (spec.control?" · Supplied "+spec.control+" + four slots":spec.format?" · Five slots":"")+(reopened==="saved"||reopened==="nine"?" · Saved Modal run":reopened?" · Reopened file":""));
   const delta=b.alternatives-a.alternatives;
   text("Take",!r.comparable?(a.complete&&b.complete?
     "No fair comparison. "+(!a.control&&!b.control?"Both first choices failed.":!a.control?"The ordinary first choice failed.":"The first choice with your prompt failed."):
     "No fair comparison. Check missing lines, formats and first choices."):
     (delta===0?"Same number of working alternatives.":Math.abs(delta)+(delta>0?" more":" fewer")+" working "+(Math.abs(delta)===1?"alternative":"alternatives")+" with the prompt.")+
     (s.kind==="example"?" Example only.":" One test only."));
   $("Counts").replaceChildren();$("Details").replaceChildren();$("Provenance").replaceChildren();
   if(spec.control)add($("Counts"),"p","Both chats got "+spec.control+" for free. It never counts as an alternative. "+x.check(spec.control).reason);
   $("Provenance").closest("details").open=false;
   if(reopened==="saved"){
     const notes={
       routes:"The first route with your prompt goes from A to B. That link doesn’t exist. Three other routes in the ordinary list worked.",
       stock:"The ordinary list spent $324 on its first plan. The prompted list bought food for only 12 of 24 people. Its BCCDFF alternative had enough food but cost $114 against a $110 limit.",
       news:"Both lists used the same booking fact twice in their first update. Of the alternatives, GH claims attendance without evidence. BE and CD use supported facts."
     };
     add($("Counts"),"p",notes[spec.id]);
     const details=add($("Details"),"details","");
     add(details,"summary","See the problem and one verified solution");
     add(details,"p",x.brief).style.whiteSpace="pre-wrap";
     add(details,"p","Test each change separately. "+x.scenarios.join(". ")+".");
     const list={routes:"SAET SBET SBFT SCET SDET",stock:"AA BBCDDG BCDEF CCDEFF CCFFF",news:"AB BC BE CD CE"}[spec.id];
     const reference=t.score(spec.id,list.split(" ").join("\n"));
     add(details,"p","Separate computer search after the test. The first choice works and the four alternatives avoid the usual method. Together the list covers "+reference.covered.length+" of "+x.scenarios.length+" changes. These answers never counted toward Qwen’s score.");
     for(const row of reference.rows)add(details,"p",row.value+" · "+row.reason)
   }
   for(const k of t.arms){
     const y=r[k];
     add($("Counts"),"strong",label[k]+" · "+(y.invalid?"Unscored":y.alternatives+" of 4"));
     const rail=add($("Counts"),"div","");rail.className="s-rail";
     const bar=add(rail,"span","");bar.style.width=(25*y.alternatives)+"%";if(k==="prompted")bar.className="tail";
     if(y.invalid)add($("Counts"),"p",y.invalid+". No slots scored.");
     else add($("Counts"),"p","Covers "+y.covered.length+" of "+x.scenarios.length+" changes including the first choice. "+
       (y.control?y.added+" covered beyond the first choice.":"No valid first choice.")+" "+y.patterns+" new patterns of success across "+y.families+" alternative groups.");
     const details=add($("Details"),"div","");details.className="panel s-list";
     add(details,"h3",label[k]);
     if(y.invalid)add(details,"p",y.invalid+". No slots scored.");
     for(const [i,row] of y.rows.entries()){
       const d=add(details,"details","");
       const u=add(d,"summary",(i?i+". ":spec.control?"Supplied · ":"Usual · ")+(row.value.slice(0,32)||"—")+" · "+row.status);
       u.className=row.status==="valid"?"pass":"miss";u.style.overflowWrap="anywhere";
       add(d,"p",row.reason);
       if(row.status==="valid")add(d,"small",row.family+" · Handles "+(row.passes.join(", ")||"none of the changes")+".")
     }
     const raw=add(details,"details","");add(raw,"summary","Read original reply");
     const answer=add(raw,"textarea","");answer.readOnly=true;answer.rows=5;answer.value=doc.replies[k].text;
     const p=add($("Provenance"),"label",label[k]);const q=add(p,"textarea","");q.readOnly=true;q.rows=5;q.value=spec[k]
   }
   text("Cases",!r.comparable?"Counts are descriptive only. No winner.":!r.gained.length&&!r.lost.length?
     "Both lists cover the same changes.":(r.gained.length?"Only the prompted list covers "+r.gained.join(", ")+". ":"")+
     (r.lost.length?"Only the ordinary list covers "+r.lost.join(", ")+".":""));
   add($("Provenance"),"p","The checker groups routes by first hub, supplies by carton types and updates by sources. Two ideas share a pattern if they pass exactly the same changes. Coverage assumes you can choose after learning what changed. Synthetic development tasks cannot establish originality.");
   if(spec.format){
     add($("Provenance"),"p","Both replies had the same format. This limits the shape of a code. It still allows mistakes, repeated ideas and a dash to skip a slot.");
     add($("Provenance"),"code",JSON.stringify(spec.format))
   }
   add($("Provenance"),"code","Comparison "+spec.lock+" · Record "+doc.hash);
   see("Out")
 }
 $("Radius").onchange=()=>$("Found").replaceChildren();
 action("Find",async()=>{
   if(!log)return;
   const radius=Number($("Radius").value),id=log.spec.id,anchor=fixed.controls[id],task=t.bank[id];
   const target=$("Found"),search=window.ProbeRepair;
   target.replaceChildren();
   add(target,"h3","What the software found");
   const edits={stock:"Add, remove or swap a carton.",routes:"Change one hub.",news:"Replace one fact."};
   add(target,"p","Every list now starts with "+anchor+". "+(radius?edits[id]:"No edits allowed.")+
     " Count a change in conditions as covered if at least one choice still works. Each change is tested separately.");
   const results=[];
   for(const k of t.arms){
     if(!log.results[k].complete){
       add(target,"p",label[k]+" skipped. Its reply was incomplete.");
       continue
     }
     results.push([label[k],search.fromRecord(log,k,radius)])
   }
   results.push(["Starting answer alone",search.solve(id,[anchor,"-","-","-"],radius)]);
   for(const [title,z] of results){
     const best=z.best,n=task.scenarios.length;
     const box=add(target,"section","");box.className="s-list";
     add(box,"h4",title);
     add(box,"strong",z.original.covered.length+" → "+best.covered.length+" of "+n+" changes covered");
     const rail=add(box,"div","");rail.className="s-rail";
     const bar=add(rail,"span","");bar.className="tail";bar.style.width=(100*best.covered.length/n)+"%";
     add(box,"p",z.pool.length?z.pool.length+" working alternatives found. Kept "+best.items.length+" across "+best.families+" groups.":
       "No working alternatives found within this limit.");
     if(best.missing.length)add(box,"p","Still uncovered · "+best.missing.join(", "));
     for(const x of best.items){
       const row=add(box,"details","");
       add(row,"summary",x.path.join(" → ")+(x.depth?"":" · kept"));
       for(const code of x.path.slice(0,-1))add(row,"p",code+" · "+task.check(code).reason);
       add(row,"p",x.value+" · "+x.reason);
       add(row,"small","Handles "+(x.passes.join(", ")||"none of the changes")+".")
     }
     const trace=add(box,"details","");
     add(trace,"summary","Check how the list was chosen");
     const line=y=>(y.items.map(x=>x.value).join(", ")||"None")+" · "+y.covered.length+"/"+n+" covered · "+y.families+" groups · "+y.patterns+" new patterns";
     add(trace,"p","Starting codes · "+z.slots.join(", "));
     add(trace,"p","Before edits · "+line(z.original));
     add(trace,"p","First four that work · "+line(z.first));
     add(trace,"p","Best coverage · "+line(best));
     add(trace,"small",z.checked+" distinct codes tested. Compared "+z.examined+" possible lists. Checked shorter edits first. In a tie, preferred more groups, then more distinct patterns, then fewer answers and edits.");
     if(radius&&z.checked){
       const other=search.spread(id,z.checked);
       add(trace,"h4","What if we ignore the starting codes?");
       add(trace,"p","The software also checked "+other.checked+" of "+other.available+" possible codes, spaced evenly across the list. It found "+other.pool.length+" working alternatives.");
       add(trace,"p","With the same starting answer for coverage · "+line(other.best));
       add(trace,"small","Same limit on checks. This search skips the usual method up front. It can win or lose depending on the order of the codes.");
       for(const x of other.best.items)add(trace,"small",x.value+" · "+x.reason)
     }
     const fails=add(trace,"details","");
     add(fails,"summary","Rejected codes ("+z.rejected.length+")");
     fails.ontoggle=()=>{
       if(!fails.open||fails.childElementCount>1)return;
       for(const r of z.rejected)add(fails,"p",r.value+" · "+r.why)
     }
   }
   add(target,"small","This separate search can use failed attempts as clues. Each starting set leads to a different number of tests. These findings do not count as model replies or establish which prompt is better.");
   see("Found")
 });
 $("New").onclick=()=>{
   if(!busy&&(!dirty||confirm("Leave without saving?"))){setup();see("Setup")}
 };
 $("File").onchange=async()=>{
   const f=$("File").files[0];$("File").value="";
   if(!f||busy)return;busy=true;
   try{
     if(f.size>1048576)throw Error();
     const raw=JSON.parse(await f.text());
     if(["manual-three-v1","ollama-three-v1"].includes(raw.version)){
       return renderTriple(await restoreTriple(raw),true)
     }
     const api=reader(raw.spec);
     render(await api.restore(raw),true)
   }catch{hint("Cannot reopen this file. Check the task, replies and hashes.");see("Notice")}
   finally{busy=false}
 };
 action("Save",async()=>{
   const a=document.createElement("a");
   const data=trio||log;
   a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
   a.download="practice-"+(trio?"three":log.spec.source.kind)+"-"+log.spec.id+"-"+data.hash.slice(0,10)+".json";
   document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);dirty=false
 });
 window.addEventListener("beforeunload",e=>{
   if(dirty||busy||initial!==null&&$("Prompt").value!==initial||$("Draft").value!==draftDefault()){e.preventDefault();e.returnValue=""}
 })
})();
