// Read-only exploration, separate from all selection runs and their archives.
;(()=>{
 "use strict";
 const L=window.SearchLimits,D=window.LimitRecords,F=window.FlowLoop;
 const el=id=>document.getElementById(id),jump=n=>n.scrollIntoView({block:"start"});
 function add(root,tag,text="",cls="",id=""){
   const n=document.createElement(tag);n.textContent=text;
   if(cls)n.className=cls;if(id)n.id=id;root.append(n);return n
 }
 function button(r,text,fn,cls="",id=""){
   const n=add(r,"button",text,cls,id);n.type="button";n.onclick=fn;return n
 }
 function detail(root,title){
   const box=add(root,"details");add(box,"summary",title);return box
 }
 function download(obj){
   const url=URL.createObjectURL(new Blob([JSON.stringify(obj,null,2)],{type:"application/json"}));
   const a=add(document.body,"a");a.href=url;a.download="route-evidence.json";a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)
 }
 const desc={
   reference:"Least costly fixed plan",superset:"Has extra effects beyond a working method",
   mechanism:"Shares a physical change with an earlier plan",correlated:"Too similar on the early checks",
   duplicate:"Same early outcomes",undefined:"Correlation unknown","failed-validation":"Failed every selection case",
   accepted:"Passed the first comparison"
 };
 function alternatives(root,ctx){
   const {a,follow,problem,map}=ctx;
   if(!a.search)return;
   const {rows,probes,validation}=a.search,admitted=rows.filter(x=>x.rank);
   const box=detail(root,"Which fixed methods were different? · "+admitted.length+" shortlisted");
   add(box,"p",rows.length+" sets of physical effects. "+probes.length+" development checks and "+validation.length+" selection cases. Repeated orders can make one-step answers look rare.");
   const choose=add(add(box,"label","Inspect a method"),"select","","");
   for(const x of rows)choose.add(new Option(x.id+" · "+desc[x.decision],x.id));
   const result=add(box,"div");
   const later=follow?.rows||[];
   function display(){
     result.replaceChildren();
     const x=rows.find(y=>y.id===choose.value);
     const z=later.find(y=>y.id===x.id);
     add(result,"p",x.word.map(i=>problem.actions[map[i]-1].name).join(" → ")||"Stop immediately");
     add(result,"b",x.count+" of "+a.fixed.wins+" winning sequences used this set of effects.");
     add(result,"small","Cost "+x.cost+" · "+x.validation.filter(Boolean).length+" of "+x.validation.length+" selection cases passed.");
     if(z){
       add(result,"p","Later check · "+z.wins+" of "+z.vector.length+" passed.");
       if(z.status!=="reference"){
         const unique=z.vector.filter((v,i)=>v&&!later.some(o=>o!==z&&o.vector[i])).length;
         add(result,"small",z.gains+" gains and "+z.losses+" losses versus the least costly fixed plan. Only this method worked in "+unique+" cases among the "+later.length+" compared here.");
         add(result,"small",z.status==="passed"?"The method covered a missed case and stayed within the correlation limit.":"Did not establish a distinct rescue · "+z.status+".")
       }
     }
     const proof=detail(result,"Show measured differences");
     add(proof,"pre",JSON.stringify({method:x,comparison:z},null,2))
   }
   const prime=admitted.find(x=>later.some(t=>t.id===x.id&&t.status==="passed"))||admitted[0]||rows[0];
   choose.value=prime.id;choose.onchange=display;display();
   if(admitted.length)add(box,"small","These comparisons describe simulated changes. They cannot tell us how often people or models would think of the method.")
 }
 function boundary(root,ctx){
   const {a,problem,map}=ctx,b=a.boundary;
   if(b.status!=="known"){
     add(root,"p",b.status==="unknown"?"Search limit reached. Whether more budget helps remains unknown.":"More budget alone did not give a guarantee through 60 units.");
     return
   }
   if(!b.at){add(root,"p","The starting amounts already satisfy every target.");return}
   if(b.extra){
     add(root,"p","The smallest budget that works is "+b.at+" "+problem.unit+". That is "+b.extra+" more than allowed. The original requirement still fails.");
     const more=detail(root,"See the plan with the higher budget");
     window.RouteWalk.render(more,{...problem,limit:b.at},map,b.fast)
   }
   const group=detail(root,"Test an AI on both sides of the cutoff");
   add(group,"p","At "+b.at+" units the answer is yes. At "+b.below+" the answer is no. The two questions differ only in the budget. The test editor keeps the answer key separate.");
   for(const k of ["at","below"])button(group,"Prepare question · "+b[k]+" units",()=>window.preparePressure(window.LimitClaims.spec(a,k)),"lmPressure");
   add(group,"small","Use fresh conversations. These buttons prepare a test without calling a model.")
 }
 function render(root,raw,scenario,label,options={}){
   root.replaceChildren();
   try{
     const a=L.audit(raw,scenario),{problem,map}=F.abstract(raw),s=a.d.base;
     if(options.record){
       const t=options.record;
       if(t.fixed!==a.fixed.best||t.adaptive!==a.feedback.best||t.wins!==a.fixed.wins||t.dead!==a.fixed.dead)
         throw Error("The archived result did not replay.")
     }
     const follow=options.follow||window.LimitsCheck.compare(a,options.history||[]);
     const ctx={a,problem,map,follow};
     problem.limit=s.limit;problem.stocks.forEach((t,i)=>{t.start=s.start[i];t.min=s.min[i]});
     const box=add(root,"div","","bkResult lmCard");
     add(box,"small",label,"bkTitle");
     if(!scenario)add(box,"h3",problem.goal);
     else add(box,"small","Use the quantities shown below for this variation. The original wording may describe different targets.");
     const {fixed:f,feedback:g}=a;
     const report=add(box,"div","","fgGood");
     if(g.status==="complete"&&g.best!==null){
       const title=g.best===0?"Already done":g.fast.checks&&g.fixed===null?"A fixed routine cannot guarantee this. A check can.":g.fast.checks?"Checking saves "+(g.fixed-g.best)+" "+problem.unit:"A fixed plan works";
       add(report,"strong",title,"lmVerdict");
       add(report,"p","Minimum guaranteed cost · "+g.best+" of "+problem.limit+" "+problem.unit);
       if(g.fast.checks)add(report,"small","At most "+g.fast.checks+" inventory check"+(g.fast.checks===1?"":"s")+" · "+problem.readCost+" per check")
     }else if(g.status==="complete"){
       add(report,"strong","No guaranteed solution within this budget","lmVerdict")
     }else{
       add(report,"strong","Feedback search incomplete","lmVerdict");add(report,"p",g.reason)
     }
     if(f.status==="complete"){
       add(box,"p",f.wins+" successful fixed sequences · "+f.dead+" dead ends","lmCounts");
       add(box,"small","Count stops at the first guaranteed success or when no allowed step fits. The count covers all lengths within the budget. It excludes plans that branch on a check.")
     }else add(box,"small",f.reason);
     const facts=detail(box,"Check quantities and allowed steps");
     for(const t of problem.stocks)add(facts,"p",t.name+" · start "+t.start+" · need "+t.min+" · capacity "+t.cap);
     problem.actions.forEach((m,i)=>{
       add(facts,"b",i+1+". "+m.name+(m.off?" · excluded":" · cost "+m.cost));
       if(!m.off)add(facts,"small","Take "+m.take.join(", ")+" · add "+m.give.map(v=>v.join(", ")).join(" or "))
     });
     if(g.fast&&g.best)window.RouteWalk.render(add(box,"div"),problem,map,g.fast);
     if(g.status==="unknown"&&a.search)add(box,"p","Verified fixed route · "+a.search.rows[0].word.map(i=>problem.actions[map[i]-1].name).join(" → "));
     boundary(box,ctx);alternatives(box,ctx);
     add(box,"small","Exploratory calculations only. The report contains private names and quantities. Keep these settings out of future validation.");
     button(box,"Download evidence",()=>download({version:"limits-report-1",label,problem,map,calculation:a,follow}),"lmDownload")
   }catch(error){root.replaceChildren();add(root,"p",error.message,"fgLine")}
 }
 function embed(root,raw,scenario,run,history=[]){
   root.replaceChildren();root.classList.add("lmStory");
   const toggle=button(root,"Check every affordable length and decision",()=>{
     if(!body.childElementCount){
       const seen=[...history,...(run?.rounds||[]).flatMap(r=>r.probes.concat(r.residual.all,r.validation))];
       render(body,raw,scenario,"All affordable lengths · exploratory check",{history:seen})
     }
     body.hidden=!body.hidden;toggle.textContent=body.hidden?"Check every affordable length and decision":"Hide exhaustive check";jump(body.hidden?toggle:body)
   },"lmCheck");
   const body=add(root,"div","","bkFocus");body.hidden=true
 }
 function study(root){
   const {tasks,next,prior,follow}=D,all=prior.flat(),n=next.length;
   add(root,"small","SEARCH DEPTH · NEW SIMULATIONS","psTag");
   add(root,"h2","When does a fixed plan fall short?");
   add(root,"p","Eight new problems were written to test longer plans and uncertain outcomes. In three of them, success required checking the result before deciding what to do next.");
   const chart=add(root,"div","","lmBars","lmBars");
   for(const [field,name] of [["pool","Earlier short search"],["fixed","All affordable lengths"],["adaptive","Allow decisions after checks"]]){
     const count=next.filter(x=>Number.isInteger(x[field])).length;
     const line=add(chart,"div");add(line,"span",name);add(line,"b",count+" / "+n);
     const m=add(chart,"meter");m.max=n;m.value=count;m.setAttribute("aria-label",name+" · solved")
   }
   add(root,"small","Each row uses the same eight made-up problems. A check can reveal the entire inventory for a stated price. The earlier search tried up to three steps and some fourth steps.");
   const labels=["Bicycle lamps","Striped cuffs","Wagons","Festival kites","Skate laces","Telemetry","Clockwork displays","Museum intake"];
   const sel=add(add(root,"label","Choose a challenge"),"select","","","lmTask");
   next.forEach((r,i)=>sel.add(new Option((i+1)+". "+labels[i]+" · "+(r.adaptive==null?"No plan":r.fixed==null?"Needs a check":"Fixed plan possible"),i)));
   const tryIt=button(root,"Follow the solution",()=>{
     const i=+sel.value;render(out,tasks[i],undefined,"Challenge "+(i+1)+" of "+n,{record:next[i]});jump(out)
   },"primary","lmWalk");
   button(root,"Try my own problem",()=>el("fgMine").click(),"","lmMine");
   add(root,"small","Enter quantities and steps. Choose Use these rules in blind discovery, then Check every affordable length and decision.");
   sel.value="1";sel.onchange=()=>{out.replaceChildren();tryIt.textContent=next[+sel.value].adaptive===null?"See why it failed":"Follow the solution"};
   const out=add(root,"div","","bkFocus","lmResult");
   const old=detail(root,"What happened to the 177 earlier misses?");old.id="lmPrior";
   const failures=all.filter(x=>!x.pooled);
   add(old,"p","The earlier pool solved "+(all.length-failures.length)+" of "+all.length+". Checking every length and allowing feedback recovered none of the remaining "+failures.length+" within the original limits.");
   const relax=failures.filter(x=>Number.isInteger(x.threshold)).length;
   add(old,"p",relax+" needed a larger budget. For "+(failures.length-relax)+", even 60 units did not suffice. Of the earlier successes, 36 already met the targets before any action.");
   const priorChoice=add(add(old,"label","Inspect a missed case"),"select","","","lmMiss");
   prior.forEach((rows,i)=>rows.forEach((x,j)=>{
     if(!x.pooled)priorChoice.add(new Option("Problem "+(i+1)+" · case "+(j+1)+(typeof x.threshold==="number"?" · needs "+x.threshold:" · no guarantee through 60"),i+","+j))
   }));
   const missed=add(old,"div","","bkFocus");
   button(old,"Inspect these limits",()=>{
     const [i,j]=priorChoice.value.split(",").map(Number),record=window.BackupRecords[i];
     render(missed,record.problem,record.cases[j],"Earlier problem "+(i+1)+" · case "+(j+1),{record:prior[i][j]});jump(missed)
   },"","lmMissOpen");
   const later=follow.flatMap(t=>t.results.rows.slice(1));
   add(root,"h3","Did unusual methods still work?");
   add(root,"p",later.filter(x=>x.status==="passed").length+" of "+later.length+" shortlisted alternatives solved a case the reference missed and stayed within the correlation limit on later variations. Only one of three locally uncommon entries passed both checks.");
   add(root,"small","These are related settings from the earlier problems. Below 10% means a small share of successful sequences in one problem. Longer sequences can make a simple answer look rare.");
   const pick=add(add(root,"label","Compare a method with the cheapest fixed plan"),"select","","","lmPick");
   for(const [k,t] of follow.entries())for(const r of t.results.rows.slice(1)){
     const rare=prior[t.i][t.j].admissions.find(m=>m.id===r.id).belowTenth;
     const v=k+","+r.id;
     pick.add(new Option("P"+(t.i+1)+" · case "+(t.j+1)+" · "+r.id+" · "+(r.status==="passed"?"Passed":"Correlated")+(rare?" · <10%":""),v));
     if(rare&&r.status==="passed")pick.value=v
   }
   const result=add(root,"div","","bkFocus","lmFollow");
   const compare=()=>{
     const [k,id]=pick.value.split(","),t=follow[+k],record=window.BackupRecords[t.i];
     const s=record.cases[t.j],a=L.audit(record.problem,s),{problem,map}=F.abstract(record.problem);
     const data=t.results.rows,x=data.find(o=>o.id===id),method=a.search.rows.find(y=>y.id===id);
     const unique=x.vector.filter((v,j)=>v&&!data.some(y=>y.id!==id&&y.vector[j])).length;
     result.replaceChildren();
     const card=add(result,"div","","bkResult");
     add(card,"b","Problem "+(t.i+1)+" · case "+(t.j+1)+" · "+(x.status==="passed"?"Passed the later check":"Correlation above 0.20"));
     for(const row of data){
       const choice=a.search.rows.find(y=>y.id===row.id);
       const group=add(card,"div","",row.id===id?"fgGood":"fgLine");
       add(group,"strong",(row.id==="M001"?"Reference":row.id)+" · "+row.wins+" / "+row.vector.length);
       add(group,"p",choice.word.map(j=>problem.actions[map[j]-1].name).join(" → ")||"Stop")
     }
     add(card,"p",id+" covered "+x.gains+" cases the reference missed and lost "+x.losses+" the reference solved. It was the only success among these "+data.length+" methods in "+unique+" cases.");
     add(card,"small","Its set of effects accounted for "+method.count+" of "+a.fixed.wins+" winning sequences in the starting situation. The later check varied the starting amounts, targets and budget together.");
     const only=t.results.cases.findIndex((_,j)=>x.vector[j]&&!data.some(y=>y!==x&&y.vector[j]));
     if(only!==-1){
       const witness=t.results.cases[only],story=detail(card,"Show one case only this method solved");
       add(story,"small","Among these "+data.length+" fixed methods · budget "+witness.limit+" "+problem.unit);
       problem.stocks.forEach((stock,k)=>add(story,"p",stock.name+" · start "+witness.start[k]+" · need "+witness.min[k]));
       for(const row of data){
         const trial=a.search.rows.find(y=>y.id===row.id);
         const v=L.test(a.d,trial.word,witness);
         if(v.pass)add(story,"b",row.id+" worked in "+v.spent+" "+problem.unit+".");
         else add(story,"p",row.id+" failed on "+v.reason+(v.axis===undefined?"":" · "+problem.stocks[v.axis].name)+" · gap "+v.gap+".")
       }
     }
     const inspect=detail(card,"Show the exact checks and quantities");
     add(inspect,"p","Resources in order · "+problem.stocks.map(t=>t.name).join(", "));
     add(inspect,"pre",JSON.stringify({original:s,selected:method,comparisons:x.correlations,settings:t.results.cases.map((s,j)=>({...s,passed:data.filter(y=>y.vector[j]).map(y=>y.id)}))},null,2));
     button(card,"Download comparison",()=>download({problem,map,scenario:s,calculation:a,comparison:t.results}),"lmDownload")
   };
   pick.onchange=compare;compare()
 }
 function init(){
   const open=el("lmOpen"),root=el("lmReport");
   function display(on){
     root.hidden=!on;open.setAttribute("aria-expanded",String(on));
     if(on&&!root.childElementCount){study(root);button(root,"Return to my problem",()=>display(false))}
     if(on&&!el("bkReport").hidden)el("bkClose").click();
     jump(on?root:open)
   }
   open.onclick=()=>display(root.hidden);
   for(const id of ["fgMine","fgDemo","fgStudy","fgOpen","bkReportOpen"])el(id).addEventListener("click",()=>{if(!root.hidden)display(false)},true);
   return ()=>display(true)
 }
 window.LimitsView={init,embed}
})();
