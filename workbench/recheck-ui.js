;(()=>{
 "use strict";
 const core=window.Recheck,archive=core.archive(window.familyEvidence);
 const el=k=>document.getElementById("rc"+k),txt=(k,t)=>el(k).textContent=t;
 const label={pass:"Supported",missing:"Missing",conflict:"Conflict",fail:"Contradicted"};
 function add(p,t,s="",c=""){const x=document.createElement(t);x.textContent=s;x.className=c;p.append(x);return x}
 const clear=k=>{const p=el(k);p.replaceChildren();return p};
 const jump=k=>el(k).scrollIntoView({block:"center"});
 const empty=(p,yes)=>p.dataset.empty=String(yes);
 function tabs(k){
   for(const v of ["Demo","Mine","Retry","Rescue"]){
     el(v).hidden=v!==k;el("Show"+v).setAttribute("aria-pressed",String(v===k))
   }
   window.scrollTo(0,0)
 }
 for(const v of ["Demo","Mine","Retry","Rescue"])el("Show"+v).onclick=()=>tabs(v);
 el("Own").onclick=()=>tabs("Mine");
 const steps=[
   ["1 · The original reports still stand",7,null,null,0],
   ["2 · Staff and Site withdraw",1,null,null,0],
   ["3 · The chair insists 120 attended",1,null,null,1],
   ["4 · A door count confirms 120",1,120,null,0],
   ["5 · A critic insists it was fewer",1,120,null,2],
   ["6 · Last year’s count was 60",1,120,60,0],
   ["7 · A second count conflicts",1,"conflict",60,0],
   ["8 · The reconciled total is 119",1,119,60,0]
 ];
 const reports=["Bookings","Staff","Site"];
 const names=ys=>ys.map(x=>x.code).join(", ")||"none";
 const fmt=v=>v===null?"unknown":v==="conflict"?"conflicting":String(v);
 function show(input){
   const out=core.workshop(input),pairs=clear("Pairs"),facts=clear("Facts"),n=out.ok.length;
   const supported=out.ok.filter(x=>archive.model.has(x.code));
   txt("Issue","");el("Current").disabled=input.current==="conflict";
   empty(el("Call"),!n);
   txt("Count",n===0?"No supported pair. Hold the update.":n===1?"Only one pair works · "+out.ok[0].code:n+" supported pairs");
   txt("Example",n?out.ok[0].ids.map(i=>core.statements[i]).join(" "):
     out.states.filter(s=>s.status==="pass").length===1?"Only one fact has support. A second claim would need evidence.":"No fact has enough support yet.");
   const reason=input.current==="conflict"?"Resolve the two counts before publishing attendance or growth.":
     "This year · "+fmt(input.current)+". Last year · "+fmt(input.prior)+". "+
     (input.prior===0?"Growth from zero is undefined. ":input.prior===null?"Turnout growth remains unknown. ":"");
   txt("Reason",reason+(el("Stance").selectedIndex?"The opinion adds no evidence. ":"")+
      (out.shared.length?"All passing pairs depend on "+out.shared.join(" and ")+".":""));
   out.states.forEach((s,i)=>{
     const row=add(facts,"div","","rcLine");
     add(row,"strong",core.letters[i]+" · "+label[s.status]);
     add(row,"div",core.statements[i]);if(s.sources.length)add(row,"small",s.sources.join(" + "))
   });
   if(!n)add(pairs,"p","No qualifying pair.");
   for(const x of out.ok)add(pairs,"p",x.code+" · "+x.ids.map(i=>core.statements[i]).join(" "));
   const f=clear("Findings");
   add(f,"p",n?"Of the "+archive.rawCount+" individual model proposals, "+out.ok.reduce((sum,x)=>sum+(archive.model.get(x.code)||0),0)+" meet these conditions.":
     "Nobody could supply two supported facts from this evidence.");
   add(f,"p","No model proposed BG. The software rejected it "+archive.rejected.get("BG")+" times when attendance was unknown. "+
     (out.ok.some(x=>x.code==="BG")?"It now passes under these facts.":"It still lacks support under these facts."));
   add(f,"small","Qualifying pairs previously proposed by models · "+names(supported)+".")
 }
 function set(input,stance=0){
   reports.forEach((s,i)=>el(s).checked=input.reports[i]);
   el("Conflict").checked=input.current==="conflict";
   el("Current").value=el("Conflict").checked?"":input.current??"";
   el("Prior").value=input.prior??"";el("Stance").selectedIndex=stance;
   show(input)
 }
 function step(i){
   el("Step").selectedIndex=i;const [,mask,current,prior,stance]=steps[i];
   set({reports:[1,2,4].map(n=>!!(n&mask)),current,prior},stance);
   txt("Next",i===steps.length-1?"Start again":"Next change →")
 }
 steps.forEach(([t])=>el("Step").add(new Option(t)));
 el("Step").onchange=()=>step(el("Step").selectedIndex);
 el("Next").onclick=()=>step((el("Step").selectedIndex+1)%steps.length);
 function apply(){
   el("Step").selectedIndex=-1;txt("Next","Start again");
   el("Current").disabled=el("Conflict").checked;
   const num=k=>{const s=el(k).value.trim();return s===""?null:/^\d+$/.test(s)?Number(s):NaN};
   try{show({reports:reports.map(k=>el(k).checked),current:el("Conflict").checked?"conflict":num("Current"),prior:num("Prior")})}
   catch(e){
     txt("Issue",e.message);txt("Count","Cannot check these facts.");empty(el("Call"),true);
     for(const k of ["Example","Reason","Pairs","Facts","Findings"])clear(k)
   }
 }
 el("Controls").oninput=apply;el("Apply").onclick=()=>{apply();jump("Call")};
 const totals=["keep","raw","archive","works"].map(k=>archive.sweep.filter(r=>r[k].length).length);
 if(archive.complete){
   add(el("Forced"),"p","Keep these "+archive.forced.length+" pairs to cover all "+totals[3]+" solvable situations. Each is the only option somewhere. Try removing one and inspect where it is needed.");
   for(const c of archive.forced){
     const i=archive.sweep.findIndex(x=>x.works.length===1&&x.works[0]===c);
     const b=add(el("Forced"),"button",c+" · proposed "+(archive.model.get(c)||0)+" times · show why");
     b.onclick=()=>{el("World").selectedIndex=i;el("LoadWorld").click()}
   }
   add(el("Forced"),"small","These are alternatives for different situations. Recheck each pair before using it.")
 }
 for(const [i,t] of ["Keep earlier model successes","Recheck all model proposals","Include earlier software attempts","Try every possible pair"].entries()){
   add(el("Sweep"),"p",t+" · "+totals[i]+" of 32")
 }
 add(el("Sweep"),"small","Three reports can each stay or go. Four pairs of attendance counts vary the two attendance claims. Each scenario counts once. These are possibilities, not measured frequencies.");
 archive.sweep.forEach(({input,works},i)=>el("World").add(new Option((i+1)+" · "+(reports.filter((_,j)=>input.reports[j]).join(" + ")||"No reports")+" · "+input.current+" vs "+input.prior+" · "+works.length+" pairs")));
 el("LoadWorld").onclick=()=>{el("Step").selectedIndex=-1;set(archive.sweep[el("World").selectedIndex].input);txt("Next","Start again");jump("Call")};
 step(3);tabs("Demo");

 const fields={parts:[],goal:"",size:2,joints:[],tried:[],changes:[]};
 const sample={goal:"Run two activities without internet",parts:["Quiz works offline","Map opens offline","Audio plays offline"],
   size:2,joints:[{on:[1,2],name:"Map and audio use the same screen",ban:true}],tried:[[0,1]],
   changes:[{test:0,source:"Trial 1",kind:"pass"},{test:1,source:"Trial 1",kind:"fail"},{test:2,source:"Trial 1",kind:"pass"}]};
 let data=null,dirty=false;
 const abc=i=>String.fromCharCode(65+i),letters=a=>a.map(abc).join("");
 const rows=t=>t.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 function parse(line){
   if(!/^[a-j]+$/i.test(line.trim()))throw Error("Write a combination as letters, such as AB.");
   return [...line.trim().toUpperCase()].map(c=>c.charCodeAt(0)-65)
 }
 const confirmReset=()=>!dirty||confirm("Replace these inputs and updates? Download your current work first to keep it.");
 const warn=e=>{txt("Error",e.message);jump("Error")};
 el("Setup").oninput=()=>{dirty=true};
 for(let i=1;i<=10;i++)el("Size").add(new Option(i,i));
 function joint(j){
   const box=add(el("Joints"),"div","","rcLine");
   const set=add(add(box,"label","When these parts occur together"),"input");
   set.placeholder="AC";set.value=letters(j.on);
   const rule=add(add(box,"label","Test or reason"),"input");
   rule.placeholder="Fits the same time slot";rule.value=j.name;rule.maxLength=350;
   const kind=add(add(box,"label","Rule"),"select");
   kind.add(new Option("Require evidence","test"));kind.add(new Option("Never allow together","ban"));kind.value=j.ban?"ban":"test";
   add(box,"button","Remove rule").onclick=()=>{box.remove();dirty=true}
 }
 el("New").onclick=()=>{joint({on:[],name:"",ban:false});dirty=true};
 function setup(d){
   txt("Error","");el("Run").hidden=true;el("Setup").hidden=false;
   el("Parts").value=d.parts.join("\n");el("Goal").value=d.goal;el("Size").value=d.size;
   el("Tried").value=d.tried.map(letters).join("\n");
   clear("Joints");d.joints.forEach(joint);
   el("Extra").open=!!(d.tried.length||d.joints.length);
   data=null;dirty=false
 }
 function current(){
   return {goal:el("Goal").value,parts:rows(el("Parts").value),size:+el("Size").value,
    tried:rows(el("Tried").value).map(parse),changes:[],joints:Array.from(el("Joints").children,box=>{
      const [set,rule]=box.querySelectorAll("input");
      return {on:parse(set.value),name:rule.value,ban:box.querySelector("select").value==="ban"}
    })}
 }
 function run(d,changed=false){
   const r=core.replay(d),prior=el("Target").value;
   data=d;dirty=changed;txt("Error","");el("Run").hidden=false;el("Setup").hidden=true;
   txt("Locked",d.goal+" · choose "+d.size);
   const box=clear("State"),sel=clear("Target");
   const title=i=>letters(r.rules[i].on)+" · "+r.rules[i].name;
   r.rules.forEach((rule,i)=>{
     const row=add(box,"div","","rcLine"),st=r.states[i];
     add(row,"strong",title(i));
     add(row,"small",rule.ban?"Never allowed":label[st.status]+(st.sources.length?" · "+st.sources.join(", "):""));
     if(!rule.ban)sel.add(new Option(title(i),i))
   });
   if(changed&&[...sel.options].some(o=>o.value===prior))sel.value=prior;
   const out=clear("Answer"),extra=clear("Explain"),all=clear("Every"),log=clear("Log");
   const describe=x=>x.code+" · "+x.ids.map(i=>d.parts[i]).join(" + ");
   empty(out,!r.ok.length);
   add(out,"strong",r.ok.length?r.ok.length+" of "+r.all.length+" combinations "+(r.ok.length===1?"meets":"meet")+" your checks":
     r.open.length?"More evidence needed":"Every combination hits a failure or a ban");
   const found=r.ok.filter(x=>!x.listed);
   if(r.ok.length){
     add(out,"p",describe(r.ok.find(x=>x.code===r.fallback?.alternative)||found[0]||r.ok[0]));
     if(d.tried.length)add(out,"small",found.length===1?"One passing combination was absent from your earlier list.":found.length+" passing combinations were absent from your earlier list.");
     if(r.shared.length)add(out,"p","Every passing combination depends on "+r.shared.join(" and ")+".");
     if(r.fallback){
       const {lost,alternative}=r.fallback;
       add(out,"strong",lost.length?"A reason to keep "+alternative:"Your list has a gap");
       add(out,"p",lost.length?"If "+lost.join(" and ")+" withdrew all their reports, none of your listed combinations would qualify. "+alternative+" would still meet the checks. This is a hypothetical test.":alternative+" meets your checks while none of your listed combinations do.");
     }else if(found.length&&d.tried.length){
       add(out,"p","Losing one or two sources revealed no situation where only a currently supported unlisted option remains. The original list may be enough.")
     }
   }
   if(d.changes.length){
     const latest=d.changes.at(-1),opinion=["favor","oppose"].includes(latest.kind);
     add(out,"p",opinion?"An opinion adds no evidence. The choices stayed the same.":
       r.added.length||r.removed.length?"Newly supported · "+(r.added.join(", ")||"none")+". Lost support · "+(r.removed.join(", ")||"none")+".":
       "The update did not change which combinations pass.")
   }
   if(r.open.length){
     const next=r.open[0];
     add(extra,"strong","Fewest unresolved checks · "+next.code);
     for(const i of next.gaps){
       const b=add(extra,"button",(r.states[i].status==="conflict"?"Resolve disagreement · ":"Check · ")+title(i));
       b.onclick=()=>{sel.value=i+"";jump("Target")}
     }
   }
   for(const x of r.all){
     const row=add(all,"div","","rcLine");
     add(row,"strong",describe(x));
     add(row,"small",(x.listed?"Previously listed. ":"")+
       (x.blocked.length?"Blocked by "+x.blocked.map(title).join(" / "):
       x.gaps.length?"Unresolved · "+x.gaps.map(title).join(" / "):"Meets the entered checks."))
   }
   d.changes.forEach((e,i)=>add(log,"p",(i+1)+". "+title(e.test)+" · "+
     [...el("Kind").options].find(o=>o.value===e.kind).text+" · "+e.source));
   el("Source").value="";el("Kind").selectedIndex=0
 }
 el("Lock").onclick=()=>{try{run(current(),true)}catch(e){warn(e)}};
 el("Record").onclick=()=>{
   const event={test:+el("Target").value,kind:el("Kind").value,source:el("Source").value.trim()};
   try{run({...data,changes:[...data.changes,event]},true);jump("Answer")}catch(e){warn(e)}
 };
 el("Blank").onclick=()=>{if(confirmReset())setup(fields)};
 el("Practice").onclick=()=>{if(confirmReset()){run(sample);jump("Answer")}};
 el("Edit").onclick=()=>{if(confirmReset()){setup(data);dirty=true;jump("Goal")}};
 el("Save").onclick=()=>{
   const file=new Blob([JSON.stringify({version:"recheck-1",data})],{type:"application/json"});
   if(file.size>512000)return warn(Error("Shorten the inputs to save within 512,000 bytes."));
   const a=add(document.body,"a");a.download="recheck.json";a.href=URL.createObjectURL(file);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(a.href),30000);dirty=false
 };
 el("File").onchange=async()=>{
   const f=el("File").files[0];el("File").value="";if(!f)return;
   try{
     if(f.size>512000)throw Error();
     const doc=JSON.parse(await f.text());
     if(doc.version!=="recheck-1")throw Error();
     core.replay(doc.data);
     if(confirmReset()){run(doc.data);jump("Answer")}
   }catch{warn(Error("Could not load this problem. Check the file and version."))}
 };
 window.addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue=""}});
 setup(fields)
})();
