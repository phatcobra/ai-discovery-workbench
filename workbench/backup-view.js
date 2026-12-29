// The editor owns the labels. The search receives only the numeric projection.
;(()=>{
 "use strict";
 const B=window.Backup,C=window.BackupCompare,$=k=>document.getElementById(k);
 const show=el=>el.scrollIntoView({block:"start"});
 const add=(el,tag,caption="",cls="")=>{
   const n=document.createElement(tag);n.textContent=caption;n.className=cls;el.append(n);return n
 };
 const btn=(el,label,f)=>{const b=add(el,"button",label);b.type="button";b.onclick=f;return b};
 const pretty=x=>JSON.stringify(x,null,2);
 const name=(ctx,i)=>ctx.problem.actions[ctx.map[i]-1].name;
 const get=(p,id)=>p.plans.find(x=>x.id===id)||p.rows.find(x=>x.id===id);
 const steps=(ctx,id)=>id?get(ctx.p,id).word.map(i=>name(ctx,i)).join(" → ")||"No action":"No plan";
 const reason={ordinary:"This is the protected ordinary plan.",accepted:"This plan qualified as a distinct backup.",
   "no-rescue":"It added no successes over the ordinary plan in the selection cases.",
   "below-minimum":"Even with the ordinary plan, it fell below the required success rate during selection.",
   "no-anchor":"There was no working ordinary plan to compare against.",
   mechanism:"It shared an effect with a protected plan.",duplicate:"Its pattern of successes repeated a protected plan.",
   correlated:"Its success pattern was too closely related to a protected plan."};
 function evidence(root,ctx,s,label){
   const {problem,p}=ctx,report=C.inspect(p,s),{counts:t,choices:z,route}=report;
   root.hidden=false;root.replaceChildren();
   const box=add(root,"div","","bkResult");
   add(box,"div",label,"bkTitle");
   add(box,"h3",!route?"No plan in this pool worked":z.fixed?"Keep the ordinary plan":z.short?"A short plan works":"This case needed a longer plan");
   add(box,"p",problem.goal.split(/[.!?](?:\s|$)/)[0]);
   const assumptions=add(box,"details");
   add(assumptions,"summary","Starting amounts, targets and budget");
   for(const [i,a] of problem.stocks.entries())
     add(assumptions,"small",a.name+" · start "+s.start[i]+" · need "+s.min[i]+" · max "+a.cap);
   add(assumptions,"small","Budget "+s.limit+" "+problem.unit);
   const more=add(box,"div");
   function plan(id){
     more.replaceChildren();
     const x=get(p,id),v=report.verified[id];
     add(more,"b",v.cost+" of "+s.limit+" "+problem.unit+" · "+v.paths+" possible outcome"+(v.paths===1?"":"s"));
     if(!x.word.length)add(more,"p","The starting amounts already meet the targets.");
     x.word.forEach((j,k)=>add(more,"div",k+1+". "+name(ctx,j),"bkStep"));
     add(more,"small",report.evidence.unresolved.includes(id)?"A useful backup in this case. Its correlation with the ordinary plan was undefined, so its difference is unconfirmed.":reason[x.decision]||x.decision);
     const proof=add(more,"details");
     add(proof,"summary","What did this plan guarantee?");
     problem.stocks.forEach((a,i)=>add(proof,"p",a.name+" · at least "+v.low[i]+" left · need "+s.min[i]));
     add(proof,"small","Every listed outcome met the limits for this situation.");
     add(proof,"pre",pretty({trial:id,steps:x.word.map(i=>p.d.moves[i]),result:v,effects:x.signature,selection:x.decision}))
   }
   if(route)plan(route);
   add(box,"p",t.working+" of "+t.total+" distinct procedures worked here. "+t.shortWorking+" of "+t.short+" short procedures worked.");
   if(t.working>0)add(box,"small",(t.effects===1?"All working procedures had the same set of physical effects.":t.effects+" distinct sets of physical effects.")+" Counts describe this pool only.");
   if(report.candidates.length>1){
     const detail=add(box,"details");add(detail,"summary","Compare other working procedures");
     const select=add(add(detail,"label","Procedure"),"select");
     for(const id of report.candidates)select.add(new Option(id+" · "+steps(ctx,id),id));
     select.value=report.candidates.find(id=>JSON.stringify(get(p,id).word)===JSON.stringify(get(p,route).word));
     select.onchange=()=>{plan(select.value);show(box)}
   }
   const methods=add(box,"details");add(methods,"summary","Which searches solved this case?");
   for(const [key,text] of [["fixed","Ordinary"],["guarded","With strict backups"],["loose","With one coverage backup"],["short","All short procedures"],["all","All frozen procedures"]])
     add(methods,"p",text+" · "+steps(ctx,z[key]));
   add(methods,"p","Require measurable correlation · "+steps(ctx,report.measuredChoice));
   if(p.anchor&&!z.fixed)add(methods,"small","Ordinary plan failed on "+report.verified[p.anchor].reason+".");
   add(methods,"small","The displayed choice keeps the ordinary plan when possible, then tries short procedures, then the full pool. It is a case-specific result. A plan outside the strict archive stays outside it.");
   add(box,"small","A simulation depends on the exact quantities and outcomes you supplied. A change can invalidate the plan.");
   window.LimitsView.embed(add(box,"div"),problem,s,null,p.seen);
   return report
 }
 function init(){
   const open=$("bkReportOpen"),root=$("bkReport"),out=$("bkScenario");
   let epoch=0;
   async function pick(i,j){
     const n=++epoch;
     out.hidden=false;out.textContent="Replaying the frozen search…";
     try{
       const record=window.BackupRecords[i],ctx=await C.replay(record);
       if(n!==epoch)return;
       evidence(out,ctx,record.cases[j],"Problem "+(i+1)+" · Case "+(j+1)+" · recorded simulation");
       btn(out,"Back to the five cases",()=>show($("bkBeyond")));
       show(out)
     }catch(e){out.textContent=e.message;show(out)}
   }
   function toggle(on){
     root.hidden=!on;open.setAttribute("aria-expanded",String(on));
     if(on&&!$("bkAggregate").childElementCount)window.BackupReport.render($("bkAggregate"),window.BackupRecords,pick);
     if(!on)epoch++;
     show(on?root:open)
   }
   open.onclick=()=>toggle(root.hidden);
   $("bkClose").onclick=()=>toggle(false);
   for(const key of ["fgMine","fgOpen","fgStudy","fgDemo"])$(key).addEventListener("click",()=>{if(!root.hidden)toggle(false)},true)
 }
 function open(root,run,closeRound){
   const policies=B.fromRun(run),p=policies.at(-1),ctl=B.controller(p),last=run.rounds.at(-1);
   const ctx={problem:last.problem,map:last.map,p};
   root.replaceChildren();
   const panel=add(root,"div","","bkResult");
   add(panel,"h3","When should I switch?");
   if(p.anchor){
     add(panel,"b","Ordinary · "+steps(ctx,p.anchor));
     const screen=C.screen(p);
     add(panel,"p",screen.measurable.length?"Backups with different effects and measured low correlation":"No backup established both different effects and low correlation.");
     screen.measurable.forEach(id=>add(panel,"p",id+" · "+steps(ctx,id)));
     for(const id of screen.unresolved)add(panel,"small","Unconfirmed · "+steps(ctx,id)+". A constant pass pattern prevented a correlation measurement.");
     const result=p.validation.map(x=>ctl.select(x));
     const count=k=>result.filter(x=>x[k]).length;
     add(panel,"small","Selection cases · "+result.length+". Ordinary "+count("fixed")+" · original backup filter "+count("guarded")+" · all short plans "+count("short")+" · full pool "+count("all")+".")
   }else add(panel,"p","No short plan solved the original problem. Only the short and full searches can give case-specific results.");
   const rules=add(panel,"details");add(rules,"summary","How is this different from the fixed-plan ranking?");
   add(rules,"p","The ordinary plan is chosen first from procedures of up to two steps. A backup can fail on the original problem and still help when resources change. It must cover a selection miss, meet the combined minimum and differ from every protected plan. The broader search checks all frozen procedures again without using that filter.");
   add(rules,"small","Selection cases helped choose the backups. These scores cannot establish future performance.");
   add(rules,"pre",pretty(ctl.rules));
   const form=add(panel,"div");form.id="bkForm";
   add(form,"h3","What if the numbers change?");
   const input=(row,caption,maximum)=>{
     const n=add(add(row,"label",caption),"input");n.inputMode="numeric";n.maxLength=2;
     return {n,read:()=>{if(!/^\d{1,2}$/.test(n.value)||+n.value>maximum)throw Error("Use a whole number from 0 to "+maximum+" for "+caption+".");return +n.value}}
   };
   const fields=ctx.problem.stocks.map(a=>{
     add(form,"div",a.name+" · capacity "+a.cap,"bkLabel");
     const grid=add(form,"div","","fgGrid");
     return [input(grid,"Start",a.cap),input(grid,"Need",a.cap)]
   });
   const budget=input(form,"Budget in "+ctx.problem.unit,60);
   const fill=s=>{fields.forEach(([a,b],i)=>{a.n.value=s.start[i];b.n.value=s.min[i]});budget.n.value=s.limit};
   fill(p.d.base);
   const select=add(add(form,"label","Start from a saved situation"),"select");
   select.add(new Option("Original problem",""));
   p.validation.forEach((_,i)=>select.add(new Option("Selection case "+(i+1),i)));
   add(panel,"small","Checking a change closes this search to new rounds. Save your archive first if you may want to continue from the earlier result. Keep explored situations out of future validation.");
   const result=add(panel,"div","","bkFocus");result.id="bkAnswer";result.hidden=true;
   const checks=[];
   const save=btn(panel,"Save backup checks",()=>{
     const file={version:B.version,archive:JSON.parse(window.FlowCurrent.save(run)),policies,checks};
     const url=URL.createObjectURL(new Blob([JSON.stringify(file)],{type:"application/json"}));
     const a=add(panel,"a");a.download="backup-checks-"+last.digest.slice(0,10)+".json";a.href=url;a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)
   });
   save.hidden=true;
   const go=btn(form,"Check this situation",()=>{
     try{
       if(checks.length>=16)throw Error("This preview holds 16 checks. Save them, then reopen the original archive to start a separate preview.");
       const s={start:fields.map(x=>x[0].read()),min:fields.map(x=>x[1].read()),limit:budget.read()};
       const r=evidence(result,ctx,s,"Exploratory check · on this device");
       checks.push(r);closeRound();save.hidden=false;
       add(result,"small","Checks saved in this tab · "+checks.length+". Download the separate evidence file below before leaving. It contains private data and is for inspection only.")
     }catch(e){result.hidden=false;result.textContent=e.message}
     show(result)
   });go.id="bkRun";go.className="primary";
   form.oninput=()=>{result.hidden=true};
   select.onchange=()=>{fill(select.value===""?p.d.base:p.validation[+select.value]);result.hidden=true}
 }
 window.BackupView={init,open}
})();
