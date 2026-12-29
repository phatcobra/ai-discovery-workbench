;(()=>{
 "use strict";
 const doc=window.familyEvidence,core=window.FamilyStudy,models=doc.plan.models;
 const $=key=>document.getElementById("fm"+key),text=(k,v)=>$(k).textContent=v;
 const add=(parent,tag,message="",cls="")=>{const e=document.createElement(tag);e.textContent=message;e.className=cls;parent.append(e);return e};
 const name=k=>({relay:"Team relay",pool:"Full pool",solo:"Software alone",gemma:"Gemma 4 12B",glimmer:"Muse Glimmer 30B",phi:"Phi 4 Mini 3.8B",qwen:"Qwen 3.5 4B",llama3:"Llama 3.2 3B",llama1:"Llama 3.2 1B",granite:"IBM Granite 3.3 8B",mistral:"Mistral 7B",deepseek:"DeepSeek Coder V2 16B"}[k]||models[k][0]);
 const bank=window.ProbeStudy.bank,tasks=["routes","stock","news"];
 const metric={
   patterns:"Count each pattern of stress cases passed once per problem. Two working solutions handling exactly the same changes earn one point together.",
   codes:"Count working nondefault solutions after removing repeat submissions, aliases and equivalent orderings.",
   exclusive:"Count verified behaviors found by this model and missed by all eight other individual models.",
   exclusiveCodes:"Count different verified solution codes only this model submitted. Different codes may still handle the same changes.",
   rescue:"Count distinct verified behaviors that succeed under at least one change the ordinary plan fails. Other changes can still favor the ordinary plan.",
   assisted:"Count behaviors after including the software’s edits and explorations. A model gets no individual credit for those discoveries."
 };
 function teamSelector(ids,filter){
   const options=core.combinations(doc,filter),best=options.find(x=>x.size===options.at(-1).size);
   const root=$("TeamList"),sizes=$("Sizes");root.replaceChildren();sizes.replaceChildren();
   text("Small",best.keys.length+" of nine matched the full pool’s "+best.size+" behaviors. "+
     (best.ties===1?"The smallest team was ":"One of "+best.ties+" smallest teams was ")+best.keys.map(name).join(", ")+".");
   function update(){
     const chosen=[...root.querySelectorAll("input:checked")].map(el=>el.value);
     const codes=core.entries(doc,chosen,filter);
     text("Custom",chosen.length+" selected · "+codes.length+" working solutions · "+new Set(codes.map(c=>c.behavior)).size+" of "+best.size+" behaviors");
   }
   for(const key of ids){
     const field=add(root,"label"),box=add(field,"input");box.type="checkbox";box.value=key;box.checked=true;box.onchange=update;
     add(field,"span",name(key))
   }
   function set(keys){for(const el of root.querySelectorAll("input"))el.checked=keys.includes(el.value);update()}
   $("Few").onclick=()=>set(best.keys);$("All").onclick=()=>set(ids);update();
   add(sizes,"p","Best combinations for each size");
   options.forEach((o,i)=>{
     const group=add(sizes,"details");add(group,"summary",(i+1)+(i?" models":" model")+" · "+o.size+" behaviors · "+o.ties+(o.ties===1?" team":" teams"));
     for(const team of o.teams)add(group,"p",team.map(name).join(" + "))
   })
 }
 function header(){
   const {models:ids,rows}=core.compare(doc);
   const best=Math.max(...ids.map(k=>rows[k].patterns));
   const top=ids.filter(k=>rows[k].patterns===best);
   const any=ids.filter(k=>rows[k].bad);
   text("Lead",!best?"No model found a verified behavior.":top.map(name).join(top.length===2?" and ":", ")+(top.length===1?" led":" tied")+" with "+best+" distinct working behaviors.");
   text("Sub","The equal-budget relay found "+rows.relay.patterns+". Combining all nine individual runs found "+rows.pool.patterns+" with nine times as many opportunities.");
   text("Limit",any.length||rows.relay.bad?"Incomplete results. Unusable rounds left empty. See the counts below.":"All individual and relay rounds returned usable proposals. A correct format does not guarantee a working solution.");
   $("Who").value=top[0]
 }
 function rank(){
   const task=$("Task").value,mode=$("Measure").value;
   const {rows,models:ids,families}=core.compare(doc,task);
   text("Metric",metric[mode]);
   const high=Math.max(...ids.map(k=>rows[k][mode])),root=$("Rank");root.replaceChildren();
   const sorted=ids.sort((a,b)=>rows[b][mode]-rows[a][mode]||name(a).localeCompare(name(b)));
   for(const k of sorted){
     const r=rows[k],v=r[mode],line=add(root,"div","","fmLine");
     add(line,"strong",name(k));add(line,"strong",String(v));
     const meter=add(root,"div","","fmRail");
     add(meter,"span","",v===high?"fmBest":"").style.width=(v*100/Math.max(1,high))+"%";
     add(root,"small",r.codes+" solutions · "+r.exclusive+" exclusive behavior"+(r.exclusive===1?"":"s")+(r.bad?" · "+r.bad+" unusable rounds":""),r.bad?"fmBad":"")
   }
   const fam=$("Families");fam.replaceChildren();
   for(const [label,r] of Object.entries(families).sort((a,b)=>b[1].unique.size-a[1].unique.size)){
     const box=add(fam,"div","","fmRank");
     add(box,"strong",label+" · "+r.unique.size+" behaviors");
     add(box,"small",r.codes.size+" distinct solutions · "+r.exclusive+" exclusive behaviors · "+r.members.length+" model"+(r.members.length===1?"":"s"))
   }
   const team=$("Team");team.replaceChildren();
   for(const k of ["relay","pool","solo"]){
     const r=rows[k],box=add(team,"div","","fmRank");
     add(box,"strong",name(k)+" · "+(k==="solo"?"no model input":r.patterns+" raw behaviors"));
     add(box,"small",(k==="solo"?"":r.codes+" working solutions from "+r.turns*4+" slots. ")+r.assisted+" behaviors with software. "+r.tests+" checks."+(r.bad?" "+r.bad+" unusable rounds.":""))
   }
   text("Handoff",tasks.map(t=>bank[t].name+" · "+doc.plan.chains[t].map(name).join(" → ")).join("\n"));
   teamSelector(keys,task);
   if(task!=="all")$("Which").value=task;
   inspect()
 }
 function choice(){
   const t=$("Which").value,change=$("Scenario").value;
   const s=core.selection(doc,$("Who").value,t,change,$("Sources").value==="all");
   text("Choice",s.keep?"Keep "+s.base+". It still works.":s.pick?"Switch from "+s.base+" to "+s.pick+". The ordinary plan fails this change. "+s.alternatives.length+" verified alternatives work.":"The usual plan "+s.base+" fails. No verified replacement in this selection.")
 }
 function inspect(){
   const k=$("Who").value,t=$("Which").value,bankTask=bank[t];
   $("Sources").disabled=k==="solo";
   const assisted=k==="solo"||$("Sources").value==="all";
   if(k==="solo")$("Sources").value="all";
   const entries=core.entries(doc,k,t,assisted);
   text("Rules",bankTask.brief+"\n\nOrdinary plan · "+window.ProbeFixed.controls[t]+"\n\nChanges · "+bankTask.scenarios.join(" / "));
   const distinct=new Set(entries.map(r=>r.behavior));
   text("Breakdown",entries.length+" working solutions · "+distinct.size+" distinct behaviors. "+(entries.length?"Expand a solution to see why it passed.":"No solution met the rules here."));
   const items=$("Items");items.replaceChildren();
   const source={model:"model",edit:"software edit",explore:"software exploration"};
   for(const r of entries){
     const d=add(items,"details");add(d,"summary",r.code+" · "+r.passes.length+" of "+bankTask.scenarios.length+" changes");
     add(d,"p",bankTask.check(r.code).reason);
     add(d,"small","Survives · "+(r.passes.join(", ")||"none")+"  /  Source · "+r.sources.map(s=>source[s]).join(", "));
     if(k==="pool"||k==="relay")add(d,"small","Associated runs · "+r.found.map(name).join(", "))
   }
   const past=$("History");past.replaceChildren();$("Trace").hidden=k==="pool";
   if(k!=="pool")for(const [j,r] of doc.runs[k][t].entries()){
     const who=k==="relay"?doc.plan.chains[t][j]:k;
     add(past,"strong","Round "+(j+1)+" · "+name(who));
     if(r.invalid)add(past,"p","No usable code set. No raw credit.","fmBad");
     for(const x of r.rows.filter(x=>x.via==="model")){
       const good=x.status==="valid"||x.status==="duplicate";
       add(past,"p",x.code+" · "+x.status+" · "+x.reason,good?"fmGood":"fmBad")
     }
     add(past,"small",r.rows.length+" total checks including software. "+r.raw.distinct+" cumulative distinct model solutions.");
     if(r.reply){
       const detail=add(past,"details");
       add(detail,"summary","Exact prompt and reply");
       const actual=doc.evidence.inputs[k][t][j]?.reply||r.reply;
       add(detail,"pre",r.prompt);add(detail,"pre",actual.text||actual.done_reason);
       if(actual.text!==r.reply.text)add(detail,"small","The checker removed the terminal <|eot|> marker only.")
     }
   }
   $("Scenario").replaceChildren();
   for(const c of bankTask.scenarios)$("Scenario").add(new Option(c,c));
   choice()
 }
 const keys=Object.keys(models);
 for(const k of [...keys,"relay","pool","solo"])$("Who").add(new Option(name(k),k));
 $("Task").onchange=rank;$("Measure").onchange=rank;
 $("Who").onchange=()=>{$("Sources").value="model";inspect()};
 $("Which").onchange=inspect;$("Sources").onchange=inspect;$("Scenario").onchange=choice;
 $("Choose").onclick=()=>document.getElementById("sChooseOpen").click();
 $("Claim").onclick=()=>document.getElementById("sCheckClaimOpen").click();
 function openMix(){
   document.getElementById("sPersonalOpen").click();
   document.getElementById("psNumbers").click()
 }
 $("Prepare").onclick=()=>{openMix();document.getElementById("npLunch").click()};
 $("Misses").ontoggle=()=>{
   if(!$("Misses").open||$("Gap").options.length)return;
   const {trials,valid,missed,gaps,total,sole}=core.stockGaps(doc);
   text("GapSummary","Across "+trials.toLocaleString("en-US")+" lunch entries, including repeated attempts and software edits, the experiment missed "+
     missed.length+" of "+valid.length+" valid non-kit mixes. We checked every combination of up to six cartons B through G.");
   text("GapCount","Of "+total.toLocaleString("en-US")+" feasible whole-number settings at least as strict as the original, "+
     gaps.length+" have no solution in the saved experiment. These are hypothetical changes to the same lunch problem.");
   text("Sole","Settings with one possible mix · "+Object.entries(sole).map(([code,n])=>code+" ("+n+")").join(", ")+".");
   const panel=$("Counter"),chooser=$("Gap");
   gaps.forEach(({limits:[a,b,c,d,e]},i)=>chooser.add(new Option(a+" wraps · "+b+" fruit · "+c+" drinks · $"+d+" · "+e+" cartons",i)));
   chooser.value=String(gaps.findIndex(row=>row.limits.join()==="24,27,37,108,6"));
   function update(){
     const {codes}=gaps[+chooser.value];panel.replaceChildren();
     add(panel,"strong",codes.length===1?"Only "+codes[0]+" works.":codes.join(" and ")+" both work.");
     for(const x of codes)add(panel,"p",bank.stock.check(x).reason.replace(" All base requirements met.",""));
     const boxes=window.PersonalPlan.lunch().plan.items;
     for(const b of boxes.filter(b=>codes.some(code=>code.includes(b.name)))){
       const parts=b.values.slice(0,3).flatMap((v,j)=>+v?[v+" "+["wraps","fruit","drinks"][j]]:[]);
       add(panel,"small",b.name+" · "+parts.join(" + ")+" for $"+b.values[3])
     }
   }
   chooser.onchange=update;update();
   $("TestGap").onclick=()=>{
     openMix();window.personalNumbers.tighten(gaps[+chooser.value].limits)
   }
 };
 text("Patch","The original Glimmer pull stopped before generation. Its manifest requires Ollama 0.32.8 or newer. Glimmer ran on 0.32.15. All others used 0.32.6. The corrected news relay uses Glimmer’s actual first round. The two interrupted handoffs are archived and excluded. The relay reuses the opening answer for each task.");
   text("Locks","Protocol\n"+doc.protocol+"\n\nCompatibility amendment\n"+doc.amendmentHash+"\n\n"+keys.map(k=>models[k][0]+" · "+doc.evidence.meta[k].gpu+"\n"+models[k][1]).join("\n\n"));
 if(doc.wire){
   text("Wire","The original strict JSON parser rejected Glimmer’s terminal <|eot|> marker in all nine answers. The corrected comparison removes one terminal marker from completed replies across every model. It reuses all first answers and replaces only eight later requests with corrected feedback. Original strict Glimmer score · 0 usable rounds. Original relay · "+doc.strictScores.relay.patterns+" behaviors. Raw text is retained in the evidence file.");
   $("Locks").textContent+="\n\nTransport correction\n"+doc.wireHash
 }
 text("Cost",window.familyBilling);
 $("Verify").onclick=async()=>{
   $("Verify").disabled=true;text("Status","Rechecking recorded proposals and software edits…");
   try{const count=await core.verify(doc);text("Status","Matched "+count.toLocaleString("en-US")+" checks and all score totals. Shared rounds counted in both views.")}
   catch{text("Status","Could not verify this record. Do not rely on it.")}
   finally{$("Verify").disabled=false}
 };
 $("Download").onclick=()=>{
   const link=add(document.body,"a");
   link.href=URL.createObjectURL(new Blob([JSON.stringify(doc)],{type:"application/json"}));
   link.download="family-corrected.json";link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
 };
 $("Measure").add(new Option("Solutions no rival model found","exclusiveCodes"));
 function replayOrder(){
   const reads=$("ReplayTask"),count=$("Slots"),root=$("Audit");
   for(const o of $("Task").options)reads.add(new Option(o.text,o.value));
   for(let i=1;i<=12;i++)count.add(new Option(String(i),String(i)));
   count.value="4";
   const labels={popular:"Most model support",rare:"Least model support",blind:"Different parts first",random:"Random draw · expected",verified:"Check everything first"};
   function draw(){
     const groups=tasks.filter(x=>reads.value==="all"||x===reads.value).map(id=>({
        id,task:[...reads.options].find(o=>o.value===id).text,
        result:window.BlindRank.study(doc,Object.keys(models),id,Number(count.value))
     }));
     const sum=f=>groups.reduce((n,g)=>n+f(g.result),0);
     const k=sum(r=>r.blind.codes.length),total=sum(r=>r.inspected),max=sum(r=>r.patterns);
     root.replaceChildren();
     add(root,"p",sum(r=>r.submitted)+" submissions · "+sum(r=>r.banned)+" banned · "+total+" distinct candidates after removing repeats.");
     add(root,"strong","If we can test "+k+(k===1?" candidate":" candidates"));
     add(root,"small","Each bar counts distinct working behaviors. Different parts first favors low overlap with the usual plan and earlier picks. It ignores votes.");
     for(const [key,title] of Object.entries(labels)){
       if(key==="verified"){
         add(root,"strong","If we can test all "+total);
         add(root,"small",sum(r=>r.valid)+" working solutions covered "+max+" behaviors. Keep one per behavior up to the display limit. This can take more checks.")
       }
       const v=sum(r=>r[key].behaviors),w=sum(r=>r[key].working),line=add(root,"div","","fmLine");
       const fmt=x=>Number.isInteger(x)?x:x.toFixed(2);
       add(line,"span",title);add(line,"strong",fmt(v)+" of "+max);
       const bar=add(root,"div","","fmRail");
       add(bar,"span","",key==="verified"?"fmBest":"").style.width=v*100/Math.max(1,max)+"%";
       add(root,"small",fmt(w)+(w===1?" working solution":" working solutions")+(key==="random"?" on average. Uniform sampling without replacement.":""))
     }
     const gaps=groups.flatMap(({task,result})=>result.gaps.map(g=>({...g,task,result})));
     const rescued=gaps.filter(g=>g.codes.length),unique=rescued.filter(g=>g.models.length===1);
     const recap=add(root,"div","","fmPin");recap.id="fmSaves";
     add(recap,"strong","Where the ordinary solution failed");
     add(recap,"p","The nine models together covered "+rescued.length+" of "+gaps.length+" misses."+(unique.length===1?" One change had a solution from just one model.":unique.length?" In "+unique.length+" cases just one model had a solution.":""));
     for(const g of unique){
       add(recap,"strong",g.change+" · "+name(g.models[0]));
       add(recap,"p",g.result.facts[g.codes[0]].reason);
       add(recap,"small","Usual plan before the change · "+g.result.ordinary.replace(" All base requirements met.",""));
       add(recap,"small","Shortlists with a fix · "+(g.rescuedBy.map(x=>labels[x]).join(", ")||"none"))
     }
     if(gaps.some(g=>g.models.length<=1)){
       const btn=add(recap,"button","Can software find a different fix?","primary");
       btn.id="fmFindOther";
       const output=add(recap,"div");output.id="fmOther";
       btn.onclick=()=>{
         output.replaceChildren();
         add(output,"p","For each change with at most one successful model, set aside its fixes. Test all allowed codes against the original requirements and that one change.");
         for(const group of groups){
           const search=window.BlindRank.challenge(doc,group.id,group.result);
           if(!search.checked)continue;
           add(output,"strong",group.task+" · "+search.checked+" checked · "+search.valid+" meet the original requirements");
           for(const {change,removed,others} of search.answers){
             add(output,"p",change+(removed.length?" without "+removed.join(", "):"")+" · "+others.length+(others.length===1?" fix":" fixes"));
             for(const row of others){
               add(output,"small",row.reason+" "+(row.prior?"Seen in the full archive.":"Absent from the nine-model experiment."))
             }
           }
         }
         add(output,"p","Each change is separate. These are software results. A plan absent from the archive may have appeared elsewhere.");
         output.scrollIntoView({block:"center"})
       }
     }
     const ledger=add(root,"details");add(ledger,"summary","Show all changes that broke the usual plan");
     for(const g of gaps){
       add(ledger,"strong",g.task+" · "+g.change);
       add(ledger,"p",g.codes.length?g.codes.join(", ")+" from "+g.models.map(name).join(", "):"No passing model alternative");
       add(ledger,"small","Shortlists with a fix · "+(g.rescuedBy.map(x=>labels[x]).join(", ")||"none"))
     }
     for(const {task,result:r} of groups){
       const d=add(root,"details");add(d,"summary",task+" · see the choices");
       for(const [key,title] of Object.entries(labels)){
         if(key==="random")continue;
         add(d,"strong",title+" · "+r[key].behaviors+" behaviors");
         add(d,"p",r[key].codes.map(code=>code+(r.facts[code].pass?" ✓":" ×")).join("   ")||"No choices")
       }
       for(const [code,x] of Object.entries(r.facts).sort()){
         const box=add(d,"div","","fmRank");
         add(box,"strong",code+" · "+x.votes+(x.votes===1?" model":" models")+(x.pass?" · Passed":" · Failed"),x.pass?"fmGood":"fmBad");
         add(box,"p",x.reason);
         if(x.pass)add(box,"small","Changes handled · "+(JSON.parse(x.pattern).join(" / ")||"none"))
       }
     }
   }
   reads.onchange=count.onchange=draw;draw();
   document.getElementById("psCompareOrders").onclick=()=>{
     document.getElementById("psFamilies").click();
     $("Ordering").open=true;$("Ordering").scrollIntoView({block:"start"})
   }
 }
 header();rank();replayOrder()
})();
