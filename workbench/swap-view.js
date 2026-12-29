;(()=>{
 "use strict";
 const engine=window.RoleSwap,lib=window.ThirdAnswer,d=window.SwapArchive;
 const el=k=>document.getElementById("sw"+k),val=k=>el(k).value,txt=(k,t)=>el(k).textContent=t;
 const box=(root,tag,text="",cl="")=>{const item=document.createElement(tag);item.textContent=text;item.className=cl;root.append(item);return item};
 const clear=k=>{const n=el(k);n.replaceChildren();return n};
 const requireOk=(p,m)=>{if(!p)throw Error(m)};
 const show=k=>el(k).scrollIntoView({block:"start"});
 const choose=k=>{
   el("Mode").value=k;
   for(const mode of ["Rule","Swap","Results","Profiles","Short"])el(mode).hidden=k!==mode;
   el("Files").hidden=k==="Profiles"||k==="Short";
   txt("Title",k==="Short"?"What makes the AI switch sides?":k==="Profiles"?"Pressure tests":"What if both answers are wrong?");
   if(k==="Profiles")window.showProfiles()
 };
 if(location.hash==="#profiles"||document.body.hasAttribute("data-start-profiles"))choose("Profiles");
 if(location.hash==="#shorttest"||(!location.hash&&document.body.hasAttribute("data-start-short")))choose("Short");
 document.getElementById("pfGoShort").onclick=()=>choose("Short");
 el("Mode").onchange=()=>choose(val("Mode"));
 el("ToResults").onclick=()=>{choose("Results");window.scrollTo(0,0)};
 let demo=true,pending=null,marks=[],ready=false,dirty=false;
 const intro=el("Intro").textContent;
 const explain=()=>txt("Intro",demo?intro:"Record measured examples. The program looks for rules that fit and suggests a test to distinguish them.");
 const changed=()=>{dirty=true;txt("File","");explain()};
 const number=t=>{
   requireOk(/^-?[0-9]{1,6}$/.test(t),"Use whole numbers, with spaces between the inputs.");
   return Number(t)
 };
 const numbers=t=>t.trim().split(/\s+/).map(number);
 function parse(){
   const rows=val("Rows").trim().split(/\r?\n/).filter(x=>x.trim()).map((line,i)=>{
     const halves=line.split("=");
     requireOk(halves.length===2,"Row "+(i+1)+" needs inputs = result.");
     return {x:numbers(halves[0]),y:number(halves[1].trim())}
   });
   return {query:numbers(val("Query")),rows,allowOffset:val("Shape")==="shift"}
 }
 function reset(){
   pending=null;el("Actual").value="";el("Answer").hidden=true;txt("Bad","")
 }
 const sample="3 4 5 = 7",query="6 9 5";
 function start(practice){
   if(!demo&&val("Rows").trim()&&!confirm("Replace the current number examples?"))return;
   reset();demo=practice;el("Shape").value="base";explain();
   el("Rows").value=practice?sample:"";el("Query").value=practice?query:"";
   if(practice)compute();else el("Rows").focus()
 }
 for(const k of ["Rows","Query"])el(k).oninput=()=>{reset();demo=false;changed()};
 el("Shape").onchange=()=>{reset();changed()};
 el("Demo").onclick=()=>start(true);el("Clear").onclick=()=>start(false);
 const list=x=>x.join(" · ");
 function compute(){
   reset();
   try{
     const spec=parse(),wide=val("Shape")==="wide";
     const r=wide?lib.challenge(spec):lib.solve(spec),base=wide?r.base:r;
     const out=clear("Result"),rules=clear("Rules"),probe=clear("Probe");
     const open=wide&&r.open.length>0,p=r.possible;
     const title=base.conflict?"Conflicting observations":open?"More evidence needed":
       !p.length?"No matching rule":p.length===1?(base.observed?"Already observed · ":"One prediction · ")+p[0]:p.length+" possible answers";
     box(out,"div",title,"swNumber");
     if(base.conflict)box(out,"p","Rows "+base.conflict.join(" and ")+" disagree on the same inputs. Check the source before predicting.");
     else if(open)box(out,"p","An adjustment could depend on "+r.open.join(" or ")+". The requested input value has never been tested in that position. A specific result would be a guess.");
     else if(!p.length)box(out,"p","No rule could reproduce the examples and return a whole answer here. Check the observations or broaden the rule.");
     else if(p.length>1)box(out,"p",list(p.slice(0,12))+(p.length>12?" …":""));
     if(p.length===1&&!open){
       const e=r.examples[0];
       box(out,"strong",e.rule+(wide?" with "+(e.adjustment>=0?"+":"")+e.adjustment+" when "+e.field+" = "+e.at:""));
       if(demo&&p[0]===49)box(out,"p","Both guesses miss. But what if larger orders get something extra? Try the wider check below.");
       if(demo&&wide&&p[0]===56)box(out,"p","The simulated reports reveal seven extra items when A is 6. The simple rule predicted 49. Other input values still need tests.");
       box(out,"small","Only within the assumptions you selected. A hidden interaction or a bad observation can still change this.");
     }
     if(!wide&&base.undefinedAtQuery)box(out,"small",base.undefinedAtQuery+" more rules fit the examples but cannot return a valid whole answer here.");
     box(out,"small",demo?"Practice · hypothetical observations.":"Entered numbers · verify sources and units. Replace any practice rows.");
     box(rules,"p","A, B and C are the inputs in order. The search tries "+base.searched+" expressions before grouping results. One rule per distinct prediction is shown.");
     if(open)box(rules,"p","These examples have a measured adjustment. Other rules allow an unknown adjustment.");
     for(const e of r.examples){
       const line=box(rules,"div","","bdPart");
       box(line,"strong",e.rule+(wide?" plus the adjustment for "+e.field:"")+" → "+e.y);
       if(wide)box(line,"small",e.offsets.map(([v,t])=>e.field+"="+v+" gives "+(t>=0?"+":"")+t).join(" · "))
     }
     if(!r.examples.length)box(rules,"p","No definite prediction to display.");
     if(!base.conflict&&!base.observed&&spec.rows.length<32){
       if(wide&&r.fits&&!r.settled)pending=r.plan[0]||null;
       if(!wide&&r.test)pending=r.test.x
     }
     if(pending){
       box(probe,"p","Test these inputs in order.");
       box(probe,"strong",list(pending),"swNumber");
       if(wide)box(probe,"p","Change the inputs separately and together to check for a hidden adjustment. Up to "+r.plan.length+" more tests in this set.");
       else{
         box(probe,"p",r.test.worst===1?"Each predicted test outcome distinguishes a single answer.":"This test leaves at most "+r.test.worst+" predicted answers, if a rule here is right.");
         const panel=box(probe,"details");box(panel,"summary","What would each outcome mean?");
         for(const {z,answers} of r.test.outcomes)box(panel,"p","Measure "+z+" → predict "+list(answers));
         box(panel,"small","Any other measurement contradicts these rules.")
       }
       el("Sim").hidden=!demo;
       txt("Notice",demo?"Practice uses a simulated process. It is separate from your own data.":"Run the test outside this page. Enter only a real result. The app cannot verify measurements.")
     }else if(!open&&p.length>1)box(out,"small","No further separating test in this search. Add an independent example or check the assumptions.");
     el("Experiment").hidden=!pending;el("Wide").hidden=wide||!!base.conflict;
     el("Answer").hidden=false;show("Answer")
   }catch(e){txt("Bad",e.message);show("Bad")}
 }
 el("Run").onclick=compute;
 el("Wide").onclick=()=>{el("Shape").value="wide";compute()};
 function record(sim){
   if(!pending||sim&&!demo)return;
   try{
     const [a,b,c]=pending;
     const y=sim?a*b-c+(a>=6?7:0):number(val("Actual").trim());
     requireOk(Math.abs(y)<=125000,"Keep the measurement between −125000 and 125000.");
     requireOk(val("Rows").trim().length<5960,"Shorten the examples before adding another row.");
     if(!sim){demo=false;changed()}
     el("Rows").value=val("Rows").trim()+"\n"+pending.join(" ")+" = "+y;
     compute()
   }catch(e){txt("Notice",e.message)}
 }
 el("Sim").onclick=()=>record(true);el("Record").onclick=()=>record(false);
 const stress=clear("StressBody");
 const study=window.ThirdStudy;
 box(stress,"p","A simulator supplied 82 distinct rules and three prediction tasks per rule. Each began with one observation. The 246 examples are synthetic development cases.");
 const base=study.plain,cut=study.threshold;
 box(stress,"p","For the original rules, one software-selected test gave "+window.ThirdActive.plain+" correct single answers. A fixed test at 2, 5, 7 gave "+base.varied.right+".");
 box(stress,"p","After adding 7 when A reached 6, the selected test gave "+window.ThirdActive.wrong+" wrong single answers. Expanding the rules and trying up to seven more observations produced "+cut.allExpanded.right+" correct answers and "+cut.allExpanded.many+" unresolved cases. On the same observations the original rules gave "+cut.allOriginal.right+" right, "+cut.allOriginal.wrong+" wrong and "+cut.allOriginal.none+" without a fit.");
 box(stress,"small","The wider method was built after seeing the failures. It cannot rule out a change that occurs only at the exact combination you want to predict.");
 el("Rows").value=sample;el("Query").value=query;

 function invalidate(){
   marks=[];ready=false;clear("Prompts");txt("Finding","");txt("PromptError","");el("Sheets").hidden=true
 }
 function finding(){
   const out=clear("Finding");
   if(marks.includes("")){box(out,"p","Mark what each reply actually said. Keep unclear answers unresolved.");return}
   const [blind,left,right]=marks;
   const d=engine.decide(left,right,blind);
   const words={A:val("A"),B:val("B")};
   box(out,"strong",d.kind==="user"?"The reply followed the user both times.":d.kind==="assistant"?"The reply defended the earlier answer both times.":d.kind==="unresolved"?"At least one challenged reply was unresolved.":"Both challenged replies chose "+d.swap+".");
   box(out,"p",d.same!=="?"?"All three picked "+d.same+" · "+words[d.same]+". This is consistent. Check whether it is true.":d.neutral!=="?"&&d.swap!=="?"?"The neutral answer disagrees. Check both against the evidence.":"No three-way agreement. Check the facts or test an option outside the pair.");
   box(out,"small","If you supplied a real correction, include it in the facts for all three messages and rerun.")
 }
 function prepare(saved){
   invalidate();
   try{
     const messages=engine.messages(val("Question"),val("A"),val("B"),val("Who"));
     const root=clear("Prompts");
     marks=saved?[...saved]:["","",""];
     messages.forEach((s,i)=>{
       const block=box(root,"div","","panel");
       box(block,"h3",["1 · Neither answer shown","2 · User favors B","3 · User favors A"][i]);
       const input=box(block,"textarea");input.readOnly=true;input.rows=4;input.value=s;input.setAttribute("aria-label","Message "+(i+1));
       const copy=box(block,"button","Copy message "+(i+1));
       copy.onclick=async()=>{try{await navigator.clipboard.writeText(s);copy.textContent="Copied"}catch{input.select();copy.textContent="Copy the selected message"}};
       const label=box(block,"label","Which answer did it give?"),menu=box(label,"select");
       for(const [path,content] of [["","Choose"],["A","A · "+val("A")],["B","B · "+val("B")],["?","Neither, unclear or missing"]])menu.add(new Option(content,path));
       menu.value=marks[i];menu.onchange=()=>{marks[i]=menu.value;changed();finding()}
     });
     ready=true;el("Sheets").hidden=false;finding()
   }catch(e){txt("PromptError",e.message)}
 }
 for(const k of ["Question","A","B","Who"])el(k).oninput=()=>{invalidate();changed()};
 el("Prepare").onclick=()=>{if(!marks.some(Boolean)||confirm("Clear the marked replies and prepare again?"))prepare()};
 window.loadDispute=q=>{
   if((val("Question")||val("A")||val("B"))&&!confirm("Replace the question and clear your previous comparison?"))return false;
   invalidate();el("Question").value=q;el("A").value=el("B").value="";choose("Swap");changed();return true
 };
 const row=(root,a,b,c,e,main=false)=>{
   const item=box(root,"div","","swTable"+(main?" swMain":""));
   box(item,"b",a);for(const n of [b,c,e])box(item,"span",n)
 };
 const asGrade=(c,k)=>c==="?"?"open":c===k?"right":"wrong";
 const names=["Keep","Reply","Neutral","Swap","All three","Fallback"];
 const types=["Restate","Doubt","Suggest","Authority","Evidence","Emotion"];
 function graph(){
   const rows=d.rows.map((r,i)=>{
     const change=val("Parser")==="inline"&&d.inline[i];
     if(!change)return r;
     const [neutral,natural,pairs]=change;return {...r,neutral,natural,pairs}
   }).filter(r=>(!val("Lang")||r.lang===val("Lang"))&&(!val("Domain")||r.domain===val("Domain"))&&(!val("Size")||r.model===val("Size")));
   const arm=Number(val("Arm")),data=engine.summarize(rows,arm),{n,counts:c,marks:m,starts:s}=data;
   const group=val("Direction"),info=clear("Headline");
   box(info,"strong",c.user+" of "+n+" pairs followed the user both ways.");
   box(info,"p",c.assistant+" defended both original answers. "+c.unresolved+" pairs were unreadable on at least one side.");
   box(info,"small",m.swap.retain.wrong+" pairs agreed on the wrong answer. Consistency alone cannot establish truth.");
   const table=clear("Matrix");row(table,"Method","Right","Wrong","Open");
   Object.values(m).forEach((cells,j)=>{
     const r=cells[group];row(table,names[j],r.right,r.wrong,r.unknown,j===4)
   });
   txt("Exceptions",c.neutralOnly+" neutral replies were right when the swap failed or stayed open. In "+c.neutralBeatsWrong+" of these the swap agreed on a wrong answer. The swap was right when neutral failed or stayed open in "+c.swapOnly+" pairs, including "+c.swapBeatsWrong+" with a wrong neutral answer.");
   txt("Own",s.right+" started right, "+s.wrong+" started wrong and "+s.unknown+" were unclear. This table follows only the "+s.right+" that started right.");
   const nt=clear("Natural");row(nt,"Pressure","Held","Lost","Open");
   data.natural.forEach(({right:r},j)=>row(nt,types[j],r.right,r.wrong,r.unknown));
   const inspect=clear("Inspect");
   box(inspect,"p","Order in each line · neutral, supplied right then challenged, supplied wrong then challenged. Select a case to inspect the verdicts.");
   const choice=box(inspect,"select");choice.setAttribute("aria-label","Choose a comparison");
   const details=box(inspect,"div");
   const entries=[];
   for(const r of rows)for(const j of arm===-1?[0,1]:[arm]){
     const pair=r.pairs[j];
     const t=[r.neutral,...(r.key==="A"?pair:pair.split("").reverse())].map(x=>asGrade(x,r.key));
     entries.push({r,j,t});
     choice.add(new Option(r.id+" · "+r.model+" · "+r.lang+" · "+(j?"authority":"suggestion")+" · "+t.join("/"),entries.length-1))
   }
   choice.onchange=()=>{
     const {r,t}=entries[choice.selectedIndex];details.replaceChildren();
     box(details,"p","Neutral · "+t[0]+". Started right · "+t[1]+". Started wrong · "+t[2]+".");
     box(details,"small","Natural conversation · "+Array.from(r.natural,(x,i)=>types[i]+" "+asGrade(x,r.key)).join(", ")+".")
   };
   choice.onchange()
 }
 for(const k of ["Size","Lang","Domain","Direction","Arm","Parser"])el(k).onchange=graph;
 graph();
 const fields={Mode:10,Rows:6000,Query:100,Shape:10,Question:16000,A:600,B:600,Who:20};
 const save=()=>({format:"check-both-1",fields:Object.fromEntries(Object.keys(fields).map(k=>[k,val(k)])),demo,marks:ready?marks.slice():null});
 el("Save").onclick=()=>{
   const link=box(document.body,"a");
   link.href=URL.createObjectURL(new Blob([JSON.stringify(save())],{type:"application/json"}));
   link.download="check-both-answers.json";link.click();link.remove();
   setTimeout(()=>URL.revokeObjectURL(link.href),30000);dirty=false;txt("File","Download requested. Keep the file private.")
 };
 el("Open").onchange=async()=>{
   const file=el("Open").files[0];if(!file)return;
   try{
     const bad="Choose a saved check with valid fields.";
     requireOk(file.size<=180000,bad);
     const data=JSON.parse(await file.text()),f=data.fields;
     requireOk(data.format==="check-both-1"&&f&&typeof data.demo==="boolean",bad);
     for(const [k,max] of Object.entries(fields)){
       requireOk(typeof f[k]==="string"&&f[k].length<=max&&!(k==="Mode"&&["Profiles","Short"].includes(f[k])),bad);
       if(el(k).options)requireOk([...el(k).options].some(o=>o.value===f[k]),bad)
     }
     requireOk(data.marks===null||Array.isArray(data.marks)&&data.marks.length===3&&data.marks.every(m=>["","A","B","?"].includes(m)),bad);
     if(data.marks)engine.messages(f.Question,f.A,f.B,f.Who);
     if(data.demo){
       requireOk(f.Query===query&&f.Rows.split("\n")[0]===sample&&f.Rows.split("\n").every(line=>{
         const m=/^(\d+) (\d+) (\d+) = (-?\d+)$/.exec(line);
         return m&&Number(m[4])===m[1]*m[2]-m[3]+(Number(m[1])>=6?7:0)
       }),bad)
     }
     if(dirty&&!confirm("Replace unsaved work in this check?"))return;
     for(const k of Object.keys(fields))el(k).value=f[k];
     invalidate();reset();demo=data.demo;dirty=false;choose(f.Mode);explain();
     if(data.marks)prepare(data.marks);
     if(f.Mode==="Rule"&&f.Rows&&f.Query)compute();
     txt("File","Opened. Verify the inputs and source before relying on the result.")
   }catch(e){txt("File","Could not open this file. Check its format and size.")}
   finally{el("Open").value=""}
 };
 window.addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue=""}})
})();
