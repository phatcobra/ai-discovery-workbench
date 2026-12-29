// The UI sees names only to edit and explain a result. All computation stays local.
;(()=>{
 "use strict";
 const f=window.FlowCurrent,demo=window.FlowDemo,$=k=>document.getElementById("fg"+k);
 const add=(root,type,label="",cl="")=>{const el=document.createElement(type);el.textContent=label;el.className=cl;root.append(el);return el};
 const show=(k,x)=>$(k).hidden=!x,txt=(k,x)=>$(k).textContent=x;
 const clear=k=>{const el=$(k);el.replaceChildren();return el};
 const json=x=>JSON.stringify(x,null,2),jump=k=>$(k).scrollIntoView({block:"start"});
 const names={accepted:"Admitted",ineligible:"Failed initial checks","failed-base":"Failed original problem","failed-validation":"No validation pass",
   "below-minimum":"Below validation minimum",mechanism:"Shared a mechanism",duplicate:"Same behavior",correlated:"Too similar"};
 const digits=x=>Number((x*100).toFixed(2))+"%";
 const title=(r,x)=>x.word.map(i=>r.problem.actions[r.map[i]-1].name).join(" → ")||"Stop without acting";
 const fields=(root,r)=>{
   add(root,"b",r.goal);
   add(root,"p","Budget · "+r.limit+" "+r.unit);
   for(const s of r.stocks)add(root,"small",s.name+" · start "+s.start+" · need "+s.min+" · capacity "+s.cap);
   r.actions.forEach((a,i)=>add(root,"p",i+1+". "+a.name+" · "+(a.off?"excluded":a.cost+" "+r.unit)));
   const d=add(root,"details");add(d,"summary","Quantities for each step");
   add(d,"pre",json(r.actions.map(a=>({step:a.name,take:a.take,add:a.give}))))
 };
 function init(page){
   window.BackupView.init();
   const report=window.LimitsView.init();
   const indicators=window.IndicatorView.init(data=>edit(data));
   for(const id of ["senseSetup","senseOriginal"])document.getElementById(id).onclick=()=>indicators.open(problem);
   const differences=window.DifferenceView.init(()=>edit(null));
   document.getElementById("dfCurrent").onclick=document.getElementById("dfOriginal").onclick=()=>differences.open(problem);
   let run=null,problem=null,locked=null,busy=false,dirty=false,cases=[],sampleRun=false;
   const leave=()=>!dirty||confirm("Leave this discovery and replace any unsaved results? Save the full archive first if needed.");
   const mode=k=>{for(const v of ["Setup","Locked","Results"])show(v,k===v);txt("Error","");txt("Status","")};
   const active=()=>run?.rounds.at(-1);
   function bind(k,fn){
     $(k).onclick=async()=>{
       if(busy)return;
       busy=true;txt("Error","");$(k).disabled=true;
       try{await fn()}catch(e){txt("Error",e.message);txt("Status","");jump("Error")}
       finally{busy=false;$(k).disabled=false}
     }
   }
   function setup(data,prior=null){
     indicators.close();
     differences.hide();
     problem=data;locked=null;run=prior;sampleRun=false;
     clearPackets();show("Packets",prior?.version!=="blind-flow-1");
     const last=active();mode("Setup");fields(clear("Problem"),data);
     show("Extend",prior?.version!=="blind-flow-1");
     $("Complete").checked=!last||!!last.settings.complete;
     txt("TieRule",prior?.version==="blind-flow-1"?"This archive keeps the original ID tie rule. Edit as a new search to use the coverage check.":"For equal scores and validation rates, a plan can replace the first choice if it works everywhere that choice works and somewhere extra.");
     window.LimitsView.embed(document.getElementById("lmSetup"),data,undefined,prior);
     window.PoolUI.attach("clSetup",data);
     $("Ideas").value="";$("History").value=last?.settings.residuals.length?json(last.settings.residuals):"";
     $("History").readOnly=!!last;
     for(const [k,key,def] of [["Minimum","minimum",1],["Threshold","threshold",.2],["Depth","depth",2]]){
       const v=String(last?.settings[key]??def);
       if(![...$(k).options].some(o=>o.value===v))$(k).add(new Option(v,v));
       $(k).value=v;$(k).disabled=!!last&&k!=="Depth"
     }
     const {base}=f.abstract(problem).d;txt("Template",JSON.stringify([{...base,miss:[0,2,0,1,3]}]));
     $("Edit").hidden=!!last;
     if(last)txt("Status","Round "+(run.rounds.length+1)+" · prior decisions retained. Use fresh cases for this round.");
     if(last){show("Results",true);show("Again",false)}
     jump("Setup")
   }
   function read(){
     let residuals=[];
     try{residuals=JSON.parse($("History").value.trim()||"[]")}catch{throw Error("Check the historical JSON array.")}
     const submissions=$("Ideas").value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).map(x=>{
       if(!/^[1-8](?:[ ,]+[1-8]){0,5}$/.test(x))throw Error("Use one to six step numbers per line.");
       return x.split(/[ ,]+/).map(Number)
     });
     return {submissions,depth:+$("Depth").value,threshold:+$("Threshold").value,minimum:+$("Minimum").value,residuals,
       ...($("Complete").checked&&!$("Extend").hidden?{complete:true}:{})}
   }
   function form(){
     const root=clear("Fields");
     const input=(p,label,v,cap)=>{
       const x=add(add(p,"label",label),"input");x.inputMode="numeric";x.maxLength=2;x.value=String(v);
       return ()=>{if(!/^\d{1,2}$/.test(x.value)||Number(x.value)>cap)throw Error("Enter whole numbers within each capacity. Budget is 0–60.");return +x.value}
     };
     const stock=problem.stocks.map(s=>{
       add(root,"b",s.name+" · max "+s.cap);
       const row=add(root,"div","","fgGrid");
       return [input(row,"Start",s.start,s.cap),input(row,"Need",s.min,s.cap)]
     });
     const limit=input(root,"Budget",problem.limit,60);
     cases=[];clear("Cases");
     function list(){
       const box=clear("Cases");
       cases.forEach((s,i)=>{
         add(box,"small",JSON.stringify(s));
         add(box,"button","Remove case "+(i+1)).onclick=()=>{cases.splice(i,1);list()}
       })
     }
     bind("Add",()=>{
       if(cases.length>=12)throw Error("Use at most 12 validation cases.");
       const s={start:stock.map(x=>x[0]()),min:stock.map(x=>x[1]()),limit:limit()};
       const other=f.usedCases(locked).concat(cases);
       if(other.some(p=>JSON.stringify(p)===JSON.stringify(s)))throw Error("This setting was already used. Try a different combination of starting amounts, targets and budget.");
       cases.push(s);list()
     })
   }
   function lockView(){
     mode("Locked");form();
     const box=clear("LockInfo"),a=locked.residual;
     add(box,"b",locked.candidates.length+" trials locked before validation");
     if(locked.stats.orders)add(box,"p",locked.stats.orders.sequences+" longer sequences need checks of every intermediate step.");
     add(box,"small","SHA-256 · "+locked.lock);
     if(a.n){
       add(box,"p",a.joint+" of "+a.n+" historical inputs broke all five baselines. "+a.indices.length+" isolated.");
       add(box,"small",a.rule?"Development rule over start, target and budget (zero-based indices) · "+json(a.rule):"No one- or two-bound separator established.")
     }
     txt("Raw",json({contract:locked.d,probes:locked.probes,candidates:locked.candidates}));
     jump("Locked")
   }
   function boxes(root,values){
     const box=add(root,"div","","fgBoxes");
     values.forEach((x,i)=>add(box,"i",i+1+(x?" ✓":" ×"),x?"y":""))
   }
   function inspect(){
     const r=run.rounds[+$("Round").value],x=r.rows[+$("Row").value],box=clear("Trace");
     if(!x){add(box,"p","No trials in this group. Select a different filter.");return}
     add(box,"b",title(r,x));
     add(box,"p",names[x.decision]+(x.against?" · compared with "+x.against:""));
     add(box,"small","Planned challenge · "+x.falsify.test+" · "+JSON.stringify(r.probes[x.falsify.probe]));
     if(x.cheap)add(box,"p","Stopped at "+x.cheap+". Full outcomes are unmeasured.");
     else{
       add(box,"p","Original problem · "+(x.pass?"passed":x.base.reason)+" · "+x.base.cost+" "+r.problem.unit);
       add(box,"small","Development probes · "+x.vector.length);boxes(box,x.vector);
       add(box,"small","Validation · "+x.validation.length);boxes(box,x.validation);
       const prompt=add(box,"button","Test this count without naming the plan");
       prompt.id="fgCountCheck";
       prompt.onclick=()=>window.OpinionUI.fromFlow(x.validation,r.settings.minimum,r.digest,x.id);
       add(box,"small","First failed setting · "+(x.counterexample?JSON.stringify([...r.probes,...r.validation][x.counterexample.index])+" · "+x.counterexample.reason:"none"));
       if(x.measure)add(box,"p","Closest behavior · "+x.closest+" · "+(x.measure==="agreement"?"constant-vector fallback":("Pearson r "+x.correlation.toFixed(3))));
     }
     const origins=add(box,"details");add(origins,"summary","Reveal who offered this sequence");
     add(origins,"small","Counts across every identical submission. Copies receive the same tests.");
     for(const [key,n] of Object.entries(x.sources))add(origins,"p",key+" × "+n);
     const raw=add(box,"details");add(raw,"summary","Program, outputs, shortfalls and signature");add(raw,"pre",json(x))
   }
   function choices(index=null){
     const r=run.rounds[+$("Round").value],key=$("Filter").value,menu=clear("Row");
     r.rows.forEach((x,i)=>{
       if(key==="all"||x.decision===key||(key==="mine"&&x.sources.submitted))
         menu.add(new Option(x.id+" · "+(x.word.map(j=>r.map[j]).join(" → ")||"stop")+" · "+names[x.decision],i))
     });
     if(index!==null)menu.value=String(index);
     inspect()
   }
   function browse(id){
     const j=run.rounds.findIndex(r=>r.rows.some(x=>x.id===id));
     $("Round").value=String(j);$("Filter").value="all";
     choices(run.rounds[j].rows.findIndex(x=>x.id===id));
     $("Log").open=true;jump("Log")
   }
   function comparison(record){
     const box=clear("Comparison"),r=run.rounds[0],{cases,audit}=record;
     show("Comparison",true);
     const [ordinary,pick]=audit,n=cases.length,total=x=>x.pass.reduce((a,b)=>a+b,0);
     const unique=(a,b)=>a.pass.filter((v,i)=>v&&!b.pass[i]).length;
     add(box,"small","DISPATCH EXPERIMENT · TWO ROUNDS · RECORDED SIMULATIONS","psTag");
     add(box,"h2",total(pick)>total(ordinary)?"The selected plan won more cases":"Keep the ordinary plan for now");
     add(box,"p","Both plans faced the same "+n+" situations after selection. The search gained "+unique(pick,ordinary)+" case and lost "+unique(ordinary,pick)+".");
     for(const [i,x] of audit.entries()){
       const group=add(box,"div","","fgLine");
       add(group,"b",(i?"Selected":"Ordinary")+" · "+total(x)+" of "+n+" passed");
       add(group,"small",title(r,x));boxes(group,x.pass)
     }
     const differences=add(box,"details");add(differences,"summary","Where did the result change?");
     for(const [i,s] of cases.entries())if(ordinary.pass[i]!==pick.pass[i]){
       const changes=r.problem.stocks.flatMap((v,j)=>["start","min"].flatMap(k=>s[k][j]===r.d.base[k][j]?[]:[v.name+(k==="min"?" required":" at start")+" "+s[k][j]]));
       if(s.limit!==r.d.base.limit)changes.push("Budget "+s.limit);
       add(differences,"b","Case "+(i+1)+" · "+(pick.pass[i]?"Only selected passed":"Only ordinary passed"));
       add(differences,"p",changes.join(" · "));
       const x=r.rows.find(t=>t.id===(ordinary.pass[i]?pick:ordinary).id);
       add(differences,"small","The other plan failed on "+window.FlowKernel.verify(r.d,x.program,s).reason+".")
     }
     const method=add(box,"details");add(method,"summary","How were these plans chosen?");
     add(method,"p","The ordinary plan passed the most development probes among the short plans. The search chose its alternative using a separate validation set. They share a step. The first archive entry had no earlier winner to compare against.");
     for(const [i,t] of run.rounds.entries())add(method,"p","Round "+(i+1)+" · "+t.rows.length+" proposed · "+t.rows.filter(x=>!x.cheap).length+" fully tested · "+t.rows.filter(x=>x.rank).length+" added.");
     for(const x of audit)add(method,"button","Inspect "+x.id).onclick=()=>browse(x.id);
     add(method,"pre",json({assessment:cases,results:audit}));
     add(box,"small","One known problem, simulated changes. The last 12 cases did not select the plans. This small comparison cannot establish general superiority.");
     add(box,"h3","Search record")
   }
   function auditFilter(){
     const box=clear("AuditResult");
     if(!$("Audit").open||!run)return;
     const index=+$("AuditRound").value,r=run.rounds[index],size=+$("AuditSize").value;
     const lookup=id=>run.rounds[Number(id[1])-1].rows.find(x=>x.id===id);
     let result;
     try{result=window.DiversityCost.compare(run,index,size)}catch(e){add(box,"p",e.message);return}
     const {archive,all,lost,absent,missingPrior}=result,n=r.validation.length;
     const panel=add(box,"div","","fgGood");
     if(!all.codes.length)add(panel,"b","No plan met the performance bar in this round.");
     else if(!archive.limited&&!all.limited){
       const delta=all.hits-archive.hits;
       add(panel,"b",delta?"Allowing similar plans covers "+delta+" more "+(delta===1?"case":"cases")+".":"The best lists cover the same number of cases.");
       add(panel,"p","With up to "+size+" plans ready, the archive covers "+archive.hits+" of "+n+". Allowing similar plans covers "+all.hits+" of "+n+".");
     }else add(panel,"b","Over 30 different patterns. Only individual cases were compared.");
     add(box,"small","Both sides require the original problem, at least one pass and the same validation minimum. We retest earlier admissions on this round’s cases. Each pattern counts once.");
     if(missingPrior.length)add(box,"small","Earlier entries below that bar here · "+missingPrior.join(", "));
     const inspectId=(root,id)=>{
       const x=lookup(id);
       add(root,"button",id+" · "+title(r,x)).onclick=()=>browse(id);
       add(root,"small",names[x.decision]+(x.against?" · compared with "+x.against:""))
     };
     for(const [label,v] of [["Admitted plans",archive],["Also allow similar plans",all]]){
       if(v.limited||!v.codes.length)continue;
       add(box,"h3",label+" · "+v.hits+" / "+n);
       const check=v.fixed.map(id=>v.passes[v.codes.indexOf(id)]);
       boxes(box,r.validation.map((s,j)=>check.some(pattern=>pattern[j]==="1")));
       for(const id of v.fixed)inspectId(box,id);
       const {numerator:a,denominator:b,plans}=v.floor;
       if(!a)add(box,"small","At least one change defeats every list.");
       else if(a<b){
         const mix=add(box,"details");
         add(mix,"summary","Different lists protect at least "+a+" of "+b+" equal groups");
         add(mix,"p","Split the groups before the same change hits everyone. Some groups may still have no solution.");
         for(const t of plans)add(mix,"p",t.weight+" / "+b+" · "+t.ids.map(i=>v.codes[i]).join(" + "));
         for(const id of new Set(plans.flatMap(t=>t.ids.map(i=>v.codes[i]))))if(!v.fixed.includes(id))inspectId(mix,id)
       }
     }
     if(absent.length)add(box,"p","No qualifying plan works in "+(absent.length===1?"case ":"cases ")+absent.map(i=>i+1).join(", ")+".");
     if(lost.length){
       add(box,"h3","Which cases needed a rejected plan?");
       add(box,"small","Consider each case separately here. The same short list may not cover them all. Tap a plan to see the reason for its rejection.");
       for(const {caseIndex:j,witness} of lost){
         const item=add(box,"details");
         add(item,"summary","Case "+(j+1)+" · "+witness);
         const situation=r.validation[j];
         add(item,"p","Budget · "+situation.limit+" "+r.problem.unit);
         r.problem.stocks.forEach((s,i)=>add(item,"small",s.name+" · start "+situation.start[i]+" · need "+situation.min[i]));
         inspectId(item,witness)
       }
     }
   }
   $("Audit").ontoggle=$("AuditRound").onchange=$("AuditSize").onchange=auditFilter;
   function showTie(panel,r,x){
     const t=x.tie;
     if(!t)return;
     const wrap=add(panel,"div","","fgTies");
     add(wrap,"p",t.alternatives+" distinct alternative"+(t.alternatives===1?"":"s")+" tied on score and validation.");
     const detail=(id,p,changed)=>{
       const other=r.rows.find(z=>z.id===id),card=add(wrap,t.alternative&&changed?"details":"div","","fgLine");
       if(card.tagName==="DETAILS")add(card,"summary","Why another tied plan was replaced");
       const cost=other.base.cost-x.base.cost;
       add(card,"b",changed?(cost?"Saves "+cost+" "+problem.unit+" and keeps every success":"Keeps every success and adds more"):
         p.onlySecond!=="0"?"When the alternative wins":p.onlyFirst==="0"?"Same results everywhere":"This plan covers the other one");
       add(card,"p","Alternative · "+title(r,other)+" · "+other.base.cost+" "+problem.unit);
       const counts=add(card,"div","","fgCards");
       for(const [n,label] of [[p.onlyFirst,"Selected only"],[p.onlySecond,"Other only"],[p.both,"Both pass"]]){
         const group=add(counts,"div");add(group,"b",BigInt(n).toLocaleString("en-US"));add(group,"small",label)
       }
       const explain=(e,label)=>{
         if(!e)return;
         const s=e.situation,changes=[];
         for(const [i,v] of problem.stocks.entries()){
           if(s.start[i]!==v.start)changes.push(v.name+" at start "+s.start[i]);
           if(s.min[i]!==v.min)changes.push(v.name+" required "+s.min[i])
         }
         if(s.limit!==problem.limit)changes.push("budget "+s.limit+" "+problem.unit);
         add(card,"p",label+" · "+changes.join(", ")+".");
       };
       explain(p.firstExample,"Only the selected plan passes");
       explain(p.secondExample,"Only the alternative passes");
       add(card,"button","Inspect "+other.id).onclick=()=>browse(other.id)
     };
     if(t.alternative)detail(t.counter,t.alternative,false);
     detail(t.comparison,t.proof,t.replaced);
     add(panel,"small","Counts cover legal starting amounts and targets with budgets from 0 to 60. Examples change only the listed values. These settings need not be equally likely.");
     if(t.counter)add(panel,"small","Neither plan covers every success of the other. The archive cannot settle which situation you will face.")
   }
   // Locate the first step that can overflow on a verified separating case.
   // The upper trajectory on one coordinate is attainable by choosing the
   // largest return at each step. All earlier prefixes must be safe.
   function explainOrder(box,r){
     const chosen=r.rows.find(x=>x.rank===1),t=chosen?.tie,example=t?.proof.firstExample;
     if(example?.reason!=="capacity")return;
     const alt=r.rows.find(z=>z.id===t.comparison),s=example.situation;
     if(s.limit!==r.d.base.limit||JSON.stringify(s.min)!==JSON.stringify(r.d.base.min))return;
     const changed=s.start.flatMap((n,j)=>n===r.d.base.start[j]?[]:[j]);
     if(changed.length!==1)return;
     const names=i=>r.problem.actions[r.map[i]-1].name;
     const before=s.start.slice();
     for(const [step,id] of alt.word.entries()){
       const m=r.d.moves[id];
       for(let j=0;j<before.length;j++){
         before[j]+=Math.max(...m.give.map(v=>v[j]))-m.take[j];
         if(before[j]<=r.d.cap[j])continue;
         const col=changed[0],stock=r.problem.stocks;
         add(box,"b","Try starting with "+s.start[col]+" instead of "+r.d.base.start[col]+" · "+stock[col].name);
         add(box,"p","The alternative can overflow at step "+(step+1)+" (“"+names(id)+"”). "+stock[j].name+" can reach "+before[j]+" with room for "+r.d.cap[j]+".");
         const takes=chosen.word.findIndex(i=>r.d.moves[i].take[j]>Math.max(...r.d.moves[i].give.map(v=>v[j])));
         if(takes>=0&&takes<chosen.word.indexOf(id,takes+1))add(box,"p","The selected plan makes room first · "+names(chosen.word[takes])+".");
         return
       }
     }
   }
   function extraResults(r){
     const box=clear("Extra"),stats=r.stats.orders;
     show("Extra",!!stats);
     if(!stats)return;
     const short=new Set(),long=new Map(),groups=new Map();
     for(const row of r.rows){
       if(!row.pass)continue;
       if(row.sources.ordinary||row.sources.reverse)short.add(JSON.stringify(row.word));
       if(row.sources.orders)long.set(JSON.stringify(row.word),row)
     }
     for(const x of long.values()){
       const key=JSON.stringify(window.FlowSuperset.describe(r.d,x.word));
       if(!groups.has(key))groups.set(key,[]);
       groups.get(key).push(x)
     }
     add(box,"h3",long.size&&!short.size?"The longer search found a way":"What did extra steps add?");
     const cutoff=r.settings.depth+1;
     add(box,"p","Up to "+cutoff+" steps · "+short.size+" working sequences. Longer search · "+long.size+".");
     for(const [n,label] of [[long.size,"passed the original problem"],[groups.size,"different ways of handling changes"]]){
       const note=n+" "+label;
       add(box,"small",note);
       const bar=add(box,"meter");bar.max=Math.max(1,stats.sequences);bar.value=n;bar.setAttribute("aria-label",note)
     }
     add(box,"small",stats.expanded+" of "+stats.groups+" longer combinations met the budget and final quantity bounds. Tested "+stats.sequences+" orderings.");
     if(!groups.size)return;
     explainOrder(box,r);
     const inspect=add(box,"details");add(inspect,"summary","See the different outcomes");
     add(inspect,"small","Grouped by identical success across all allowed starting amounts, targets and budgets. Each example passed the original problem. Check validation and archive decisions separately.");
     for(const group of groups.values()){
       const x=group.find(y=>y.rank)||group[0],v=window.FlowSuperset.describe(r.d,x.word);
       const item=add(inspect,"div","","fgLine");
       add(item,"b",title(r,x));add(item,"small",group.length+" sequences · "+BigInt(v.count).toLocaleString("en-US")+" settings passed");
       add(item,"button","Check "+x.id).onclick=()=>browse(x.id)
     }
   }
   function results(){
     differences.hide();
     mode("Results");locked=null;
     window.LimitsView.embed(document.getElementById("lmOriginal"),problem,undefined,run);
     window.PoolUI.attach("clOriginal",problem);
     clear("GuardPane");show("GuardPane",false);
     $("Guard").textContent="Find a backup for a different situation";
     show("Comparison",false);
     const r=active(),pass=r.rows.filter(x=>x.pass),eligible=r.rows.filter(x=>!x.cheap);
     const leaders=r.rows.filter(x=>x.rank!==null).sort((x,y)=>x.rank-y.rank);
     txt("Banner","Round "+run.rounds.length+" · "+(sampleRun?"Practice replay":r.kind==="simulation"?"Simulated cases":"User-supplied cases"));
     txt("Goal",r.problem.goal);
     const counts=clear("Counts");
     for(const [n,t] of [[r.rows.length,"proposed"],[eligible.length,"fully tested"],[leaders.length,"admitted"]]){
       const card=add(counts,"div");add(card,"b",String(n));add(card,"small",t)
     }
     const box=clear("Leaders");
     extraResults(r);
     $("Audit").open=false;clear("AuditResult");
     const rounds=clear("AuditRound");
     run.rounds.forEach((_,i)=>rounds.add(new Option(String(i+1),i)));
     rounds.value=String(run.rounds.length-1);
     if(!leaders.length)add(box,"p","No new plan cleared every gate. Prior entries remain in the archive.","fgGood");
     for(const x of leaders){
       const panel=add(box,"div","","fgGood");
       add(panel,"small","Rank "+x.rank+" · "+x.id);
       add(panel,"b",title(r,x));
       add(panel,"p",x.validation.reduce((n,v)=>n+v,0)+" of "+x.validation.length+" validation cases passed · "+x.base.cost+" "+problem.unit);
       boxes(panel,x.validation);
       const metric=x.tie?add(panel,"details"):panel;
       if(x.tie)add(metric,"summary","How the tie happened");
       add(metric,"small","Score "+x.score.toFixed(3)+" = "+digits(x.validity)+" passed × "+x.novelty.toFixed(3));
       if(x.closest===null)add(metric,"small","First archive entry. The multiplier starts at 1.");
       else add(metric,"small","Difference factor "+x.novelty.toFixed(3)+" against "+x.closest+".");
       if(x.validity<1)add(panel,"small","Some cases failed. This plan is not reliable across all tested situations.");
       showTie(panel,r,x);
       add(panel,"button","Check this plan").onclick=()=>browse(x.id)
     }
     add(box,"small",pass.length+" passed the original problem, including repeats. "+f.history(run).length+" in the archive across all rounds.");
     if(run.rounds.length>1)for(const x of f.history(run))add(box,"button","Inspect archived plan "+x.id).onclick=()=>browse(x.id);
     const method=clear("Method");
     add(method,"small",run.version==="blind-flow-1"?"Earlier archive · ties use the original trial ID.":"Coverage check · an equal score and validation fraction permit a switch only for a strict gain with no lost setting. Other ties keep the ID order.");
     add(method,"p",r.probes.length+" development probes · "+r.validation.length+" validation cases. Each eligible proposal was checked on every case before removing repeats.");
     add(method,"p","Minimum validation · "+(r.settings.minimum?digits(r.settings.minimum):"one pass")+" · maximum similarity "+r.threshold+". Any shared physical direction excludes a later plan.");
     for(const [k,v] of Object.entries(names)){
       const n=r.rows.filter(x=>x.decision===k).length;
       if(n)add(method,"small",n+" · "+v)
     }
     add(method,"small","Freeze · "+r.lock);
     const dev=add(method,"details");add(dev,"summary","Inspect the rules, scenarios and search counts");
     fields(dev,problem);add(dev,"pre",json({d:r.d,probes:r.probes,validation:r.validation,stats:r.stats,historyCount:r.residual.n,anomalies:r.residual.indices,developmentRule:r.residual.rule}));
     const grid=clear("Cells");
     for(const cell of r.grid){
       const [a,b,c]=cell.cell.split("/");
       const btn=add(grid,"button",cell.id+" · "+cell.hits+"/"+cell.vector.length);
       add(btn,"small",a+" effects · "+b+" steps · "+c);
       btn.onclick=()=>browse(cell.id)
     }
     $("GridBox").open=$("Log").open=false;
     const menu=clear("Round");run.rounds.forEach((_,i)=>menu.add(new Option(String(i+1),i)));
     menu.value=String(run.rounds.length-1);
     const options=clear("Filter");
     for(const [k,v] of Object.entries({all:"All proposals",mine:"Includes a submitted plan",...names}))options.add(new Option(v,k));
     $("Filter").onchange=()=>choices();$("Round").onchange=()=>{options.value="all";choices()};$("Row").onchange=inspect;choices();
     txt("Saved","Includes every trial and its verification record. Keep it private. Reopening replays every check.");
     const isStudy=run.rounds.length===2&&run.rounds.every((t,i)=>t.digest===window.FlowRecord.rounds[i].digest);
     if(isStudy)comparison(window.FlowRecord);
     $("Again").hidden=run.rounds.length>=8||isStudy;
     if(isStudy)txt("Saved","Recorded search closed after the final comparison. Save both selection rounds, or edit a copy to start a separate search.");
     jump("Results")
   }
   async function example(){
     if(!leave())return;
     const q=await f.freeze(demo.problem,demo.settings);
     run=await f.finish(q,demo.cases,"simulation");
     problem=active().problem;sampleRun=true;dirty=false;results();window.scrollTo(0,0)
   }
   bind("Demo",example);
   async function tiedExample(tower){
     if(!leave())return;
     const saved=window.BackupRecords[2];
     const raw=tower?saved.problem:{goal:"Dispatch one parcel",unit:"hours",limit:6,
       stocks:["Depot","Counter","Delivered"].map((name,i)=>({name,cap:1,start:+(i===0),min:+(i===2)})),
       actions:[{name:"Send direct",cost:2,take:[1,0,0],give:[[0,0,1]]},
         {name:"Hand off",cost:1,take:[1,0,0],give:[[0,1,0]]},{name:"Return",cost:1,take:[0,1,0],give:[[1,0,0]]}]};
     const fr=await f.freeze(raw,{depth:tower?3:1,minimum:1,submissions:tower?[]:[[2,3,2,3,1]]});
     run=await f.finish(fr,[tower?saved.validation[0]:{start:[1,0,0],min:[0,0,1],limit:7}],"simulation");
     problem=active().problem;sampleRun=true;dirty=false;results();jump("Results")
   }
   bind("Parcel",()=>tiedExample(false));bind("Tower",()=>tiedExample(true));
   async function longerExample(i){
     if(!leave())return;
     const raw=window.LimitRecords.tasks[i];
     const fr=await f.freeze(raw,{depth:3,minimum:1,complete:true});
     run=await f.finish(fr,[{...fr.d.base,limit:raw.limit+1}],"simulation");
     problem=active().problem;sampleRun=true;dirty=false;results();jump("Results")
   }
   bind("Bikes",()=>longerExample(0));bind("Gears",()=>longerExample(6));
   bind("Guard",()=>{
     const opening=$("GuardPane").hidden;
     if(opening&&!$("GuardPane").childElementCount)window.BackupView.open($("GuardPane"),run,()=>show("Again",false));
     show("GuardPane",opening);
     txt("Guard",opening?"Hide backup checks":"Find a backup for a different situation");
     jump(opening?"GuardPane":"Guard")
   });
   bind("Study",async()=>{
     if(!leave())return;
     txt("Status","Replaying both rounds and the separate comparison…");
     const checked=await window.FlowStudy.replay(demo,window.FlowRecord);
     run=checked.run;problem=active().problem;sampleRun=false;dirty=false;results()
   });
   function edit(data){
     if(!leave()||!window.ActionUI.editBlind(data))return;
     page("Action");document.getElementById("apEdit").scrollIntoView({block:"start"})
   }
   bind("Mine",()=>edit(null));bind("Edit",()=>edit(problem));bind("Change",()=>edit(problem));
   const replies=()=>[$("ReplyA").value.trim(),$("ReplyB").value.trim()];
   function clearPackets(){
     for(const k of ["Ordinary","Alternative","ReplyA","ReplyB"])$(k).value="";
     show("Requests",false)
   }
   bind("ClearReplies",clearPackets);
   bind("Prepare",async()=>{
     const config=read();
     const pair=await window.BlindPacket.prepare(problem,config,run);
     if(json(config)!==json(read()))throw Error("Rules changed. Prepare the requests again.");
     $("Ordinary").value=pair.ordinary;$("Alternative").value=pair.alternate;
     show("Requests",true);txt("Status","Ready. Review each request before copying.")
   });
   for(const k of ["Ordinary","Alternative"])bind("Copy"+k,async()=>{
     try{await navigator.clipboard.writeText($(k).value);txt("Status","Copied. Use a new chat.")}
     catch{$(k).focus();$(k).select();txt("Status","Choose Copy for the selected text.")}
   });
   $("Setup").oninput=()=>{dirty=true};
   bind("Freeze",async()=>{
     const config=read();txt("Status","Freezing rules and proposals…");
     const pair=replies();
     const snap=pair.some(Boolean)?await window.BlindPacket.freeze(problem,config,run,pair):await f.freeze(problem,config,run);
     if(json(config)!==json(read())||json(pair)!==json(replies()))throw Error("The rules changed. Freeze the revised inputs.");
     locked=snap;dirty=true;lockView()
   });
   bind("Cancel",()=>{locked=null;mode("Setup");if(run)show("Results",true);jump("Setup")});
   async function finish(data,kind){
     txt("Status","Testing all eligible plans…");
     run=await f.finish(locked,data,kind);dirty=true;sampleRun=false;results()
   }
   bind("Simulate",()=>finish(f.sample(locked),"simulation"));bind("Validate",()=>finish(cases,"supplied"));
   bind("Again",()=>setup(active().problem,run));
   bind("Save",()=>{
     const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([f.save(run)],{type:"application/json"}));
     a.download="blind-discovery-"+active().digest.slice(0,10)+".json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
     if($("Setup").hidden)dirty=false;
     txt("Saved","Download requested for completed rounds. Check your files before leaving.")
   });
   $("Open").onclick=()=>{if(!busy)$("Input").click()};
   $("Input").onchange=async()=>{
     const file=$("Input").files[0];$("Input").value="";
     if(!file||busy||!leave())return;
     busy=true;
     try{
       if(file.size>64000000)throw Error();
       run=await f.restore(await file.text());problem=active().problem;
       sampleRun=false;dirty=false;results();txt("Saved","Replayed every round. The file cannot prove who supplied the data.")
     }catch{txt("Error","This archive did not replay. Check the file, size and version.");jump("Error")}
     finally{busy=false}
   };
   return {open:()=>{if(!problem&&!busy){
     if(location.hash==="#indicator"||(!location.hash&&document.body.hasAttribute("data-start-indicator")))indicators.open();
     else if(location.hash==="#limits"||(!location.hash&&document.body.hasAttribute("data-start-limits")))report();
     else if(location.hash==="#differences"||(!location.hash&&document.body.hasAttribute("data-start-differences")))differences.open();
     else $("Demo").click()
   }},use:data=>{
     if(busy||!leave())return;
     page("Flow");setup(data);dirty=true
   },dirty:()=>busy||dirty}
 }
 window.FlowView={init}
})();
