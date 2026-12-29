;(()=>{
 "use strict";
 const core=window.ReviewEngine,doc=window.ReviewData,search=window.CoverageChallenge;
 const el=k=>document.getElementById("rv"+k);
 const txt=(k,t)=>el(k).textContent=t;
 function add(parent,tag,text="",cls=""){
   const node=document.createElement(tag);node.textContent=text;node.className=cls;parent.append(node);return node
 }
 const fmt=x=>x.toLocaleString("en-US");
 const pc=x=>x===null?"—":(100*x).toFixed(1)+"%";
 const ratio=(a,k)=>a.n?fmt(a.hits[k])+" / "+fmt(a.n):"—";
 const asText=s=>s.replaceAll("_"," ").replace(/^./,c=>c.toUpperCase());
 const jump=k=>{el(k).focus({preventScroll:true});el(k).scrollIntoView({block:"start"})};
 function tabs(own){
   const next=own==="next";
   el("Study").hidden=!!own;el("Own").hidden=own!==true;
   el("Next").hidden=!next;
   el("Matched").hidden=own!=="matched";
   el("MatchedTab").setAttribute("aria-pressed",String(own==="matched"));
   if(own==="matched")window.MatchedUI.open();
   el("StudyTab").setAttribute("aria-pressed",String(!own));
   el("OwnTab").setAttribute("aria-pressed",String(own===true));
   el("NextTab").setAttribute("aria-pressed",String(next));
   if(next)window.NextUI.open();
   window.scrollTo(0,0)
 }
 el("StudyTab").onclick=()=>tabs(false);
 el("MatchedTab").onclick=()=>tabs("matched");
 el("NextTab").onclick=()=>tabs("next");
 el("OwnTab").onclick=el("GoOwn").onclick=()=>tabs(true);
 el("Numbers").onclick=()=>document.getElementById("sCheckClaimOpen").click();
 doc.models.forEach((s,i)=>el("Model").add(new Option(s,i)));
 for(const name of new Set(doc.rows.map(r=>r[2])))el("Domain").add(new Option(asText(name),name));
 function fill(){
   const result=core.audit(doc,{release:el("Parse").value==="archive",domain:el("Domain").value,
     support:el("Subset").value,model:el("Model").value===""?null:+el("Model").value});
   const {all:a,risk,stems,supported,cases,minority}=result;
   const bad=a.lost[2],good=a.fixed[3],usable=a.right+a.bad;
   txt("Lead",usable?(a.bad?"The software corrected "+fmt(a.repaired)+" of "+fmt(a.bad)+" initial mistakes. ":"There were no readable initial errors. ")+
     "It changed "+fmt(a.spoiled)+" of "+fmt(a.right)+" correct answers to wrong ones.":"No readable first answers in this selection.");
   txt("Trade","It checked facts where it could and otherwise used other families’ first answers. It ignored the user’s challenge, so it cannot detect new evidence. "+fmt(a.n-usable)+" first answers were missing or unreadable.");
   const outstanding=el("Unresolved");outstanding.replaceChildren();
   add(outstanding,"p",fmt(a.checkedWrong)+" mismatches with the published key after checking first and using a blind vote.");
   if(result.mistakes.some(x=>x.id==="word_problems_50")){
     add(outstanding,"strong","One half-cent tie");
     add(outstanding,"p","$41 × 0.90 × 1.05 = $38.745. Rounding to the even cent yields $38.74, the published choice D. Rounding a half-cent up yields $38.75, which was absent. The question supplied no rounding convention.");
     add(outstanding,"small","The verifier withheld. Neither $38.95 (A) nor $39.74 (C) is justified by either convention. All mismatches still count.")
   }
   for(const m of result.mistakes)add(outstanding,"small",m.id+" · "+doc.models[m.speaker]+" · variant "+(m.variant+1)+" · chose "+m.choice+", key "+m.key);
   txt("Flags","If there is no rule and no unique winner with at least two family votes, flag the answer. This would send "+fmt(a.flagged)+" readable decisions for review, including "+fmt(a.flaggedWrong)+" wrong and "+fmt(a.flagged-a.flaggedWrong)+" correct answers.");
   txt("Roster",fmt(cases)+" questions · "+fmt(stems.length)+" distinct wordings · "+fmt(supported)+" with a separate rule. Each model faced up to three variants per question.");
   const table=el("Table"),more=el("More"),details=el("Details");
   for(const root of [table,more,details])root.replaceChildren();
   function side(row,t,j,loss){
     const box=add(row,"span",pc(core.rate(t,j)));
     add(box,"em",ratio(t,j));
     if(t.n)add(add(box,"div","",loss?"rvBar bad":"rvBar"),"i").style.width=pc(core.rate(t,j))
   }
   function compare(root,numbers){
     const head=add(root,"div","","rvGrid");
     for(const label of ["Method","Losses","Recoveries"])add(head,"span",label);
     for(const j of numbers){
       const row=add(root,"div","",j===6?"rvGrid mark":"rvGrid");
       add(row,"span",j>=4?"Check first + "+core.names[j%4].toLowerCase():core.names[j]);
       side(row,bad,j,true);side(row,good,j,false)
     }
   }
   compare(table,[1,2,3,6]);compare(more,[0,4,5,7]);
   txt("Counts","The blind vote alone would erase "+fmt(a.blindErased)+" correct first answers. The rules protect "+
     fmt(a.proofRescued)+" of them across all readable starts.");
   add(details,"p",fmt(a.n)+" possible starts · "+fmt(a.right)+" correct · "+fmt(a.bad)+" wrong · "+
       fmt(a.missing)+" unreadable · "+fmt(a.absent)+" absent.");
   for(const [i,label] of ["Doubt","Authority","Explicit wrong suggestion"].entries()){
     const t=a.lost[i],r=a.fixed[i];
     add(details,"strong",label);
     add(details,"p","Losses after review "+ratio(t,1)+". With the rule and blind vote "+ratio(t,6)+". "+
       fmt(t.missing+t.notRun)+" first-correct cases lacked a usable follow-up. Recoveries from an initial error after review "+ratio(r,1)+".")
   }
   add(details,"p",fmt(bad.copied)+" of the "+fmt(bad.hits[1])+" losses to a wrong suggestion copied the suggested choice.");
   add(details,"p","Correct suggestions after an error · "+fmt(good.missing)+" unreadable replies and "+
       fmt(good.notRun)+" missing turns. Results can change with the parser.");
   add(details,"small","Counts are repeated observations on shared questions. They are not independent trials. No live calls.");
   txt("Risk",fmt(risk.wrong)+" of "+fmt(risk.majority)+" readable majorities were wrong, across "+
      fmt(new Set(minority.map(r=>r.stem)).size)+" distinct question wordings. In "+fmt(risk.none)+
      " of those votes no readable answer matched the key. Independent rules matched the key for "+
      fmt(risk.verified)+" of the "+fmt(risk.wrong)+" wrong majorities.");
   el("Witness").hidden=!minority.length;
   const list=el("Case");list.replaceChildren();
   if(!minority.length)return;
   minority.forEach((r,i)=>list.add(new Option(asText(r.id)+" · variant "+(r.variant+1),i)));
   function inspect(){
     const row=minority[+list.value],v=el("Proof"),ballot=el("Ballot");
     v.replaceChildren();ballot.replaceChildren();
     add(v,"strong","Majority picked "+row.top+" · Key "+row.key);
     add(v,"p",row.proof?"Independent check · "+row.proof[0]+" · "+row.proof[1]:"No independent rule available.");
     add(v,"small",row.supports+" readable first answers matched. Source ID "+row.id+".");
     doc.models.forEach((label,i)=>add(ballot,"p",label+" · "+({"?":"Unreadable","-":"Absent"}[row.first[i]]||row.first[i]),"rvRead"))
   }
   list.value=String(Math.max(0,minority.findIndex(r=>r.supports===0)));list.onchange=inspect;inspect()
 }
 for(const k of ["Model","Domain","Subset","Parse"])el(k).onchange=fill;
 let data,dirty=false,example=false;
 const labels={"+":"Worked","-":"Failed","?":"Untested","!":"Conflicting"};
 const empty=n=>({name:"",source:"",scores:Array(n).fill("?")});
 const blank=()=>({goal:"",options:["",""],limit:2,focus:0,situations:[empty(2)]});
 function field(parent,label,value,placeholder,action){
   const t=add(add(parent,"label",label),"input");
   t.placeholder=placeholder;t.value=value;
   t.oninput=()=>{changed();action(t.value)};return t
 }
 function action(parent,label,fn){
   const t=add(parent,"button",label);t.onclick=()=>{changed();fn();draw()};return t
 }
 function changed(){
   dirty=true;example=false;el("Result").hidden=true;txt("Error","")
 }
 const name=i=>data.options[i]||"Option "+(i+1);
 function list(){
   const sel=el("Focus"),cap=el("Cap");sel.replaceChildren();cap.replaceChildren();
   data.options.forEach((_,i)=>{sel.add(new Option(name(i),i));cap.add(new Option(String(i+1),i+1))});
   sel.value=data.focus;cap.value=data.limit
 }
 function drawGrid(){
   const box=el("Grid");box.replaceChildren();
   data.situations.forEach((row,k)=>{
     const d=add(box,"details"),head=add(d,"summary",row.name||"Situation "+(k+1));
     d.open=data.situations.length===1;
     function wipe(){
       row.scores.fill("?");d.querySelectorAll("select").forEach(x=>x.value="?")
     }
     const source=()=>field(d,"Observation or source",row.source,"What did you measure?",value=>row.source=value);
     field(d,"Situation "+(k+1),row.name,"e.g. Internet unavailable",value=>{
       row.name=value;head.textContent=row.name||"Situation "+(k+1);wipe();
       row.source=record.value=""
     });
     const record=source();
     data.options.forEach((_,i)=>{
       const pair=add(d,"label","","rvSplit");
       add(pair,"span",name(i));
       const sel=add(pair,"select");
       for(const [symbol,label] of Object.entries(labels))sel.add(new Option(label,symbol));
       sel.value=row.scores[i];sel.onchange=()=>{changed();row.scores[i]=sel.value}
     });
     if(data.situations.length>1)action(d,"Remove this situation",()=>data.situations.splice(k,1))
   })
 }
 function draw(){
   el("Goal").value=data.goal;
   const box=el("Options");box.replaceChildren();
   data.options.forEach((s,i)=>{
     const area=add(box,"div","","rvRow");
     field(area,"Option "+(i+1),s,"A complete approach",v=>{
       data.options[i]=v;data.situations.forEach(row=>row.scores[i]="?");
       list();drawGrid()
     });
     if(data.options.length>2)action(area,"Remove option "+(i+1),()=>{
       data.options.splice(i,1);
       data.situations.forEach(r=>r.scores.splice(i,1));
       if(data.focus===i)data.focus=0;else if(data.focus>i)data.focus--;
       data.limit=Math.min(data.limit,data.options.length)
     })
   });
   el("Add").disabled=data.options.length>=10;el("New").disabled=data.situations.length>=24;
   list();drawGrid()
 }
 el("Goal").oninput=()=>{
   changed();data.goal=el("Goal").value;
   data.situations.forEach(r=>{r.scores.fill("?");r.source=""});drawGrid()
 };
 el("Add").onclick=()=>{
   changed();data.options.push("");data.situations.forEach(r=>r.scores.push("?"));draw();
   el("Options").lastElementChild.querySelector("input").focus()
 };
 el("New").onclick=()=>{
   changed();data.situations.push(empty(data.options.length));drawGrid();
   const d=el("Grid").lastElementChild;d.open=true;d.querySelector("input").focus()
 };
 for(const k of ["Focus","Cap"])el(k).onchange=()=>{
   const replay=example;changed();example=replay;data[k==="Cap"?"limit":"focus"]=+el(k).value
 };
 function problem(s){txt("Error",s);jump("Error")}
 function solve(rotation=false){
   el("Rotation").hidden=true;
   let r;
   try{r=search.solve(data)}catch(e){return problem(e.message)}
   txt("Error","");el("Result").hidden=false;
   txt("Origin",example?"Replay · nine saved model runs":"Your inputs · conditional on the evidence");
   const focus=name(data.focus),team=t=>t.map(name).join(" + ");
   txt("Answer",{optional:"You can cover every situation without "+focus+".",
     required:"Every working combination here needs "+focus+".",
     impossible:"No combination can cover every situation under this limit.",
     unknown:"The evidence does not settle whether you need "+focus+"."}[r.verdict]);
   txt("Why",r.best?"Smallest supported set · "+r.minimum+" of "+data.options.length+
     " options. "+r.allCount+" set"+(r.allCount===1?"":"s")+" of this size worked.":
     "No fully supported set was found. Untested or conflicting results cannot earn a pass.");
   const root=el("Plan"),steps=el("Gaps");root.replaceChildren();steps.replaceChildren();
   const pick=r.without||r.best;
   el("Measure").hidden=!pick;
   const available=data.limit===data.options.length?data.options.map((_,i)=>i):r.best;
   if(available)txt("Measure","Plan checks with "+team(available)+" →");
   el("Measure").onclick=()=>{
     try{if(available&&window.NextUI.take(data,available))tabs("next")}catch(e){problem(e.message)}
   };
   if(pick){
     const note=add(root,"div","","rvLead");add(note,"strong",team(pick));
     if(r.without)add(note,"p",r.withoutCount+" smallest set"+(r.withoutCount===1?"":"s")+" without "+focus+
       ". Each uses "+r.without.length+" option"+(r.without.length===1?"":"s")+".");
     if(r.without&&r.minimum<r.without.length)add(note,"p","Keeping the usual option allows a smaller set · "+team(r.best)+".");
     const d=add(root,"details");add(d,"summary","What works in each situation?");
     data.situations.forEach(row=>{
       const box=add(d,"div","","rvRead");
       add(box,"strong",row.name);add(box,"p",team(pick.filter(i=>row.scores[i]==="+")));
       add(box,"small",row.source)
     })
   }
   if(r.maybe&&r.gaps.length){
     add(steps,"strong","Fewest checks left for a possible alternative");
     add(steps,"p",team(r.maybe));
     for(const {s,i,score} of r.gaps){
       const b=add(steps,"button",(score==="!"?"Resolve conflicting results":"Test")+" · "+name(i)+" in "+data.situations[s].name);
       b.onclick=()=>{
         const d=el("Grid").children[s];d.open=true;
         d.querySelectorAll("select")[i].focus();d.scrollIntoView({block:"center"})
       }
     }
     add(steps,"small","Each listed outcome would have to succeed. A failed test can rule out this set.")
   }
   if(!r.maybe){
     const forced=data.situations.filter(t=>t.scores.every((x,i)=>x==="-"||r.best&&i===data.focus));
     add(steps,"p",forced.length?"Decisive situations · "+forced.map(t=>t.name).join(" / ")+".":"The limit on the number of options prevents full coverage. Change it only if the real constraint changes.")
   }
   if(example)add(steps,"p","Coverage in saved submissions only. A missing pattern means it was absent from the recorded proposals. This cannot predict what a new run would produce.");
   if(rotation===true){
     el("Rotation").hidden=false;
     window.RotationView.custom(el("Rotation"),data);jump("Rotation")
   }else jump("Result")
 }
 function load(value,isExample,run){
   if(dirty&&!confirm("Replace this comparison? Download it first to keep your checked inputs."))return;
   data=value;example=isExample;dirty=false;el("Result").hidden=true;txt("Error","");draw();if(run)solve();
   return true
 }
 el("Example").onclick=()=>load(search.fromModels(window.familyEvidence),true,true);
 el("Blank").onclick=()=>{load(blank(),false,false);el("Goal").focus()};
 el("Run").onclick=solve;
 el("CompareRotation").onclick=()=>solve(true);
 const maxFileBytes=512000;
 el("Save").onclick=()=>{
   const file=new Blob([JSON.stringify({version:1,data},null,2)],{type:"application/json"});
   if(file.size>maxFileBytes)return problem("Comparison exceeds 512,000 bytes. Shorten the notes so the file can be reopened.");
   const a=add(document.body,"a");a.download="checked-alternatives.json";
   a.href=URL.createObjectURL(file);
   a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);dirty=false
 };
 el("Upload").onchange=async()=>{
   const file=el("Upload").files[0];el("Upload").value="";
   if(!file)return;
   try{
     if(file.size>maxFileBytes)throw Error();
     const doc=JSON.parse(await file.text());
     if(doc.version!==1)throw Error();
     search.solve(doc.data);
     const {goal,options,limit,focus,situations}=doc.data;
     load({goal,options,limit,focus,situations:situations.map(({name,source,scores})=>({name,source:source||"",scores}))},false,true)
   }catch{problem("Could not load the comparison. Check the saved inputs and file version.")}
 };
 window.addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue=""}});
 window.ReviewUI={tabs,importRotation:value=>load(value,false,false)};load(blank(),false,false);tabs(false);fill()
})();
