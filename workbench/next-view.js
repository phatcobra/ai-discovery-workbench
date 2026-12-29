;(()=>{
 "use strict";
 const N=window.NextCheck, el=k=>document.getElementById("nc"+k);
 const clear=k=>{const v=el(k);v.replaceChildren();return v};
 const txt=(k,t)=>{el(k).textContent=t};
 const add=(p,tag,t="",cls="")=>{const a=document.createElement(tag);a.textContent=t;a.className=cls;p.append(a);return a};
 const jump=k=>el(k).scrollIntoView({block:"start"});
 const fail=e=>{txt("Error",e.message);jump("Error")};
 const word=b=>b===null?"Unavailable":b?"Yes":"No";
 const labels={"+":"Worked","-":"Failed","?":"Untested","!":"Conflicting"};
 let game=null,reading=null,mode="",draft=null,dirty=false,prepared=false,known=null;
 const replace=()=>!dirty||confirm("Replace this plan? Save first to keep your readings.");
 const resetLog=()=>!reading?.events.length||confirm("Start a new run? This clears the recorded answers.");
 function describe(data){
   window.SwitchUI?.changed();
   el("Errors").value=String(data.errors);
   txt("Goal",data.goal);
   txt("Origin",(mode==="personal"?"Your table":"Practice · simulated")+" · "+data.rows.length+" situations · "+data.options.length+" options");
   const ref=clear("Reference");
   for(const [j,r] of data.rows.entries()){
     const t=add(ref,"details","","rvRead");add(t,"summary",r.name);add(t,"small",r.source);
     for(const [v,name] of Object.entries(labels)){
       const names=data.options.filter((_,i)=>r.scores[i]===v);
       if(names.length)add(t,"p",name+" · "+names.join(" / "))
     }
     for(const test of data.tests)add(t,"small",test.name+" "+word(test.truth[j]))
   }
 }
 function inspect(){
   const {data}=game,i=+el("Choice").value,h=game.challenge(reading.state,i),w=clear("Witness");
   const result=reading.safe.includes(i)?"Works across the remaining situations.":h["-"].length?
     (h["-"].length===reading.possible.length?"Fails in every remaining situation.":"Can fail. One counterexample is "+data.rows[h["-"][0]].name+"."):
     "Still unverified. Resolve missing or conflicting evidence.";
   if(known!==null)add(w,"p","Simulated truth · B is closed. "+(data.rows[known].scores[i]==="+"?"This route works.":"This route fails."),"rvRead");
   add(w,"p",(known!==null?"From the reports alone · ":"")+result);
   add(w,"small",Object.entries(labels).map(([v,t])=>h[v].length+" "+t.toLowerCase()).join(" · "));
   const box=clear("Rows");
   for(const j of reading.possible){
     const d=add(box,"div","","rvRead"),r=data.rows[j];
     add(d,"b",r.name+" · "+labels[r.scores[i]]);add(d,"small",r.source);
     const left=reading.state.spent&(1<<j)?0:reading.state.fresh&(1<<j)?1:2;
     if(data.errors>left)add(d,"small","Sources that would have to be wrong · "+(data.errors-left))
   }
 }
 function recorded(log){
   reading=game.replay(log);
   const {possible,safe,next,events,obstacle}=reading,{data}=game;
   known=null;
   const flips=[];
   if(mode==="courier"&&events.length&&events.every((e,i)=>e.source.startsWith("Simulation "+(i+1))&&e.answer!==null)){
     known=data.rows.findIndex(r=>r.name==="Closed · B");
     events.forEach((e,i)=>{if(e.answer!==data.tests[e.q].truth[known])flips.push(i)})
   }
   const now=clear("Now"),ask=next.question!==null;
   const badSources=new Set(flips.map(i=>events[i].from??i)).size;
   const violated=known!==null&&badSources>data.errors;
   const parent=clear("Parent");
   el("ParentBox").hidden=!reading.sources.length;
   if(reading.sources.length)parent.add(new Option("Choose the origin",""));
   parent.add(new Option("A new source","new"));
   for(const {index} of reading.sources)parent.add(new Option("Same as "+events[index].source,index));
   now.classList.toggle("ncBad",violated);
   txt("Error","");txt("Status","");el("Source").value="";
   el("Undo").disabled=el("Reset").disabled=!events.length;
   el("Ask").hidden=!ask;
   add(now,"div",possible.length+(possible.length===1?" situation left · ":" situations left · ")+reading.sources.length+(reading.sources.length===1?" source":" sources"),"rvHint");
   if(reading.sources.some(o=>o.refuted))add(now,"p","A source conflicts with every listed situation. Check the original record and your assumptions.","rvDanger");
   if(ask){
     add(now,"h3",data.tests[next.question].name,"ncPick");
     add(now,"small","At most "+next.depth+" more "+(next.depth===1?"measurement":"measurements")+" with fresh sources and all checks available.");
     if(events.some(x=>x.q===next.question))add(now,"p","Check again with a fresh source. An identical copy adds no information.")
   }else if(safe.length){
     const failed=known!==null&&data.rows[known].scores[safe[0]]!=="+"; 
     add(now,"h3",failed?"Failed the simulation":violated?"Error limit exceeded":known!==null?"Passed the simulation":"Supported by the table","ncPick");
     for(const i of safe)add(now,"p",mode==="courier"?[...data.options[i]].join(" → "):data.options[i]);
     if(known!==null)add(now,"p","B is closed. "+(failed?"The reports led to a route through B.":"The route avoids B.")+" "+flips.length+" wrong "+(flips.length===1?"report":"reports")+" from "+badSources+" "+(badSources===1?"source.":"sources.")+(violated?" The guarantee no longer applies.":""));
     else add(now,"small","These choices work in every listed situation consistent with your reports and the assumed error limit.")
   }else{
     add(now,"h3","No guaranteed choice","ncPick");
     add(now,"p",!possible.length?"The reports exceed the assumed error limit for every situation. Recheck the inputs.":obstacle.length===1?"No verified success for "+data.rows[obstacle[0]].name+".":
       "These situations look identical to the available checks and have no shared verified option. "+obstacle.map(j=>data.rows[j].name).join(" / "));
     add(now,"small","Add a distinguishing measurement, resolve a conflicting result or test another option.")
   }
   const history=clear("Log"),steps=clear("Steps");
   if(!events.length)add(history,"p","No observations yet.");
   for(const [i,e] of events.entries()){
     add(steps,"span",(mode==="courier"?"BCDEFG"[e.q]:"Q"+(e.q+1))+" · "+word(e.answer)+(flips.includes(i)?" (wrong)":""),flips.includes(i)?"ncFalse":"");
     add(history,"p",(i+1)+". "+data.tests[e.q].name+" "+word(e.answer)+" · "+e.source+(e.from!==undefined?" · Same source as #"+(e.from+1):""),"rvRead")
   }
   inspect()
 }
 function compare(){
   if(prepared)return;
   const root=clear("Models"),a=N.roster(window.familyEvidence);
   add(root,"p","The top three by number of models missed "+a.lost.length+" of 22 cases. "+a.lost.join(" / ")+".");
   add(root,"p","Replace SDFT, the most popular, with SDET, the least popular. SBFT, SCGT and SDET together cover all 22.");
   add(root,"small","Models proposing each route · "+a.order.map(([r,n])=>r+" × "+n).join(" / "));
   add(root,"p","All "+a.trios.length+" working trios out of 35");
   for(const trio of a.trios)add(root,"p",trio.join(" · "));
   for(const t of a.teams){
     const d=add(root,"div","","rvRead");
     add(d,"b",t.name+" · "+(22-t.gaps.length)+"/22");
     add(d,"small",t.team.join(" / ")+" · "+(t.depth===null?"No complete plan":t.depth+" checks at most"))
   }
   add(root,"small","Saved individual model submissions only. The software designed the checks. These are new simulated conditions with one possible wrong report, even if you change the practice setting. The models originally saw only single closures.");
   prepared=true
 }
 function show(gameNow,kind,log=[]){
   gameNow.replay(log);
   mode=kind;game=gameNow;draft=null;
   const {data}=game,practice=kind!=="personal";
   describe(data);
   el("Editor").hidden=true;
   for(const k of ["Run","Audit","Edit","Save"])el(k).hidden=false;
   el("Example").hidden=kind!=="courier"||!data.errors;
   el("Three").hidden=data.errors!==2;
   el("Replay").hidden=kind!=="courier";
   el("Compare").hidden=kind!=="courier";el("Failure").hidden=!practice;
   el("Edit").hidden=practice;el("SourceBox").hidden=practice;
   const sel=clear("Choice");
   data.options.forEach((v,i)=>sel.add(new Option(v,i)));
   const depth=game.solve(game.start()).depth,fixed=game.fixed(),stats=clear("Counts");
   const verified=data.errors?N.compile({...data,errors:0}):game;
   const d=verified.solve(verified.start()).depth,tie=depth===null?null:d?(data.errors+1)*d+data.errors:0;
   for(const [n,t] of [[depth,"Adapt as you go"],[tie,"Confirm each"],[fixed.depth,"Fixed list"]]){
     const box=add(stats,"div");add(box,"b",n??"—");add(box,"span",t)
   }
   const details=clear("Explain");
   add(details,"p","Worst number of yes/no answers needed from the start. All checks must remain available. A dash means no complete guarantee.");
   add(details,"p","Adapt as you go chooses each next question from earlier reports. Confirm each follows the best plan for reliable checks. It waits for more agreeing fresh sources than could be wrong before each step. A fixed list commits to all measurements up front.");
   if(fixed.depth)add(details,"small","Example minimum fixed list · "+fixed.times.flatMap((n,i)=>n?[data.tests[i].name+" × "+n]:[]).join(" / "));
   if(kind==="courier"&&data.errors<2){
     const n=Math.round(1/N.randomCourier(data.errors)).toLocaleString("en-US");
     add(details,"p","How unusual is this strategy? About 1 in "+n+" random plans would meet this limit on every path.");
     add(details,"small","At each possible history, choose uniformly among checks whose true answers still vary. Stop as soon as a route works across all remaining cases. This calculation measures entire random plans, not a model’s creativity or the chance of a single delivery succeeding.")
   }
   if(practice){
     const stress=clear("Stress"),tests=N.stress(game);
     for(const [count,t] of tests.entries())add(stress,"p",count+" wrong · "+t.pass+" passed · "+t.fail+" failed");
     add(stress,"small","Each report here has a different source. We tried every situation and every reached set of error positions up to one beyond the assumed limit or two, whichever is larger. A tie uses the first supported option. The counts do not predict real-world rates.")
   }
   recorded(log)
 }

 function edit(data){
   mode="personal";draft=N.prepare(data);reading=null;game=null;
   describe(draft);clear("Status");clear("Error");
   for(const k of ["Run","Audit","Edit","Save","Compare","Failure","Replay"])el(k).hidden=true;
   el("Editor").hidden=false;dirty=true;
   if(!draft.tests.length&&draft.options.length>1)addQuestion();else fields()
 }
 function fields(){
   const root=clear("Inputs");el("New").disabled=draft.tests.length>=7;
   for(const [i,t] of draft.tests.entries()){
     const block=add(root,"div","","rvRead");
     const name=add(add(block,"label","Check "+(i+1)),"input");
     name.value=t.name;name.maxLength=300;name.placeholder="Is there power at the venue?";
     const menus=draft.rows.map((r,j)=>{
       const a=add(add(block,"label",r.name,"ncPair"),"select");
       for(const [label,v] of [["Select",""],["Yes","1"],["No","0"]])a.add(new Option(label,v));
       a.value=t.truth[j]??"";
       a.onchange=()=>{t.truth[j]=a.value===""?null:+a.value};
       return a
     });
     name.oninput=()=>{t.name=name.value;t.truth.fill(null);menus.forEach(m=>m.value="")};
     add(block,"button","Remove check "+(i+1)).onclick=()=>{draft.tests.splice(i,1);fields()}
   }
 }
 function addQuestion(){
   if(draft.tests.length>=7)return;
   draft.tests.push({name:"",truth:draft.rows.map(()=>null)});fields()
 }
 el("New").onclick=()=>{addQuestion();el("Inputs").lastElementChild.querySelector("input").focus()};
 el("Build").onclick=()=>{
   try{show(N.compile({...draft,errors:+el("Errors").value}),"personal");dirty=true;jump("Counts")}
   catch(e){fail(e)}
 };
 el("Edit").onclick=()=>{if(resetLog()){edit(game.data);jump("Editor")}};
 el("Choice").onchange=inspect;
 el("Compare").ontoggle=()=>{if(el("Compare").open)compare()};
 el("Errors").onchange=()=>{
   if(draft)return;
   if(!resetLog()){el("Errors").value=String(game.data.errors);return}
   show(N.compile({...game.data,errors:+el("Errors").value}),mode);
   dirty=mode==="personal"
 };
 function example(k){
   if(!replace())return;
   show(N.compile(N[k]()),k);dirty=false
 }
 el("Route").onclick=()=>example("courier");
 el("Kits").onclick=()=>example("kits");
 el("Own").onclick=()=>{
   window.ReviewUI.tabs(true);
   document.getElementById("rvOwnHelp").hidden=false
 };
 for(const [key,answer] of [["Yes",1],["No",0],["Skip",null]])el(key).onclick=()=>{
   const source=mode!=="personal"?"Practice "+(reading.events.length+1):el("Source").value;
   try{
     const value=el("Parent").value,link=mode==="personal"&&answer!==null&&reading.sources.length;
     if(link&&!value)throw Error("Choose the original source for this reading.");
     recorded([...reading.events,{q:reading.next.question,answer,source,...(link&&value!=="new"?{from:+value}:{})}]);
     dirty=mode==="personal";jump("Steps")
   }catch(e){fail(e)}
 };
 el("Reset").onclick=()=>{if(resetLog()){recorded([]);dirty=mode==="personal";jump("Now")}};
 el("Undo").onclick=()=>{recorded(reading.events.slice(0,-1));dirty=mode==="personal";jump("Now")};
 function demonstration(count,copy=false){
   const row=game.data.rows.findIndex(r=>r.name==="Closed · B"),flips=[0,2,3].slice(0,count),log=[];
   let q;
   while((q=game.replay(log).next.question)!==null){
     const flip=flips.includes(log.length),answer=game.data.tests[q].truth[row]^Number(flip);
     log.push({q,answer,source:"Simulation "+(log.length+1)+(flip?" (wrong)":""),...(copy&&log.length===2?{from:0}:{})})
   }
   recorded(log);
   jump("Steps")
 }
 el("One").onclick=()=>demonstration(1);el("Two").onclick=()=>demonstration(2);
 el("Copied").onclick=()=>demonstration(2,true);el("Three").onclick=()=>demonstration(3);
 el("Replay").ontoggle=()=>{
   if(!el("Replay").open||el("PairResult").childElementCount)return;
   const r=N.paired(),box=clear("PairResult"),total=r.both+r.rescued+r.lost+r.neither;
   add(box,"p","The two-source plan recovered "+r.rescued+" failures and kept "+r.both+" successes across "+total+" cases. It used "+(r.newQueries-r.oldQueries)+" extra readings.");
   add(box,"p","With the original six-reading limit it would finish "+(r.bySix+r.bySixWrong)+" cases, get "+r.bySixWrong+" wrong and leave "+(total-r.bySix-r.bySixWrong)+" open.");
   add(box,"small","Same closures and two false report positions. The questions can change. Each reading came from a separate simulated source.")
 };
 el("Save").onclick=()=>{
   const payload={format:"next-check-1",mode,data:game.data,events:reading.events};
   const a=add(document.body,"a");a.href=URL.createObjectURL(new Blob([JSON.stringify(payload)],{type:"application/json"}));
   a.download="my-next-check.json";a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
   txt("Status","Download requested. Includes your table, checks, sources and readings. Keep it private.");dirty=false
 };
 el("Open").onchange=async()=>{
   const f=el("Open").files[0];el("Open").value="";if(!f)return;
   try{
     if(f.size>512000)throw Error();
     const a=JSON.parse(await f.text());
     if(a.format!=="next-check-1"||!["courier","kits","personal"].includes(a.mode))throw Error();
     const g=N.compile(a.data);
     if(a.mode!=="personal"&&JSON.stringify(N[a.mode](g.data.errors))!==JSON.stringify(g.data))throw Error();
     g.replay(a.events);
     if(!replace())return;
     show(g,a.mode,a.events);dirty=false;
     txt("Status","Recalculated from your file. Check the original sources. The file cannot prove authenticity.");jump("Counts")
   }catch{fail(Error("Cannot read this saved plan. Check its version, readings and file size."))}
 };
 window.addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue=""}});
 window.NextUI={open:()=>{if(!game&&!draft)example("courier")},
   table:()=>N.prepare({...((draft||game?.data)??{}),errors:+el("Errors").value}),
   take:(data,team)=>{
   if(!replace())return false;
   edit(N.fromComparison(data,team));return true
 }}
})();
