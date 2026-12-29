// Phone editor and policy explorer. No provider requests.
;(()=>{
 "use strict";
 const P=window.ActionPolicy,el=k=>document.getElementById("ap"+k),txt=(k,v)=>el(k).textContent=v;
 const clear=k=>{const t=el(k);t.replaceChildren();return t};
 const add=(root,t,v="",cl="")=>{const x=document.createElement(t);x.textContent=v;x.className=cl;root.append(x);return x};
 const jump=k=>el(k).scrollIntoView({block:"start"});
 const err=e=>{txt("Issue",e?.message||"");if(e)jump("Issue")};
 const num=s=>/^\d{1,2}$/.test(s.trim())?Number(s):NaN;
 let d=null,r=null,items=[],history=[],dirty=false,plans=[],returnTo=null,send=null;
 const protect=()=>!dirty||confirm("Replace this plan? Save any changes you want to keep first.");
 function invalidate(){
   dirty=true;r=null;el("Results").hidden=el("Demo").hidden=true;err()
 }
 function input(parent,caption,obj,key,n=0,change=()=>{}){
   const x=add(add(parent,"label",caption),"input");
   x.value=obj[key];x.maxLength=n||2;if(!n)x.inputMode="numeric";
   x.oninput=()=>{obj[key]=x.value;invalidate();change()};
   return x
 }
 function check(root,label,checked,fn){
   const l=add(root,"label","","apCheck"),c=add(l,"input");c.type="checkbox";c.checked=checked;
   add(l,"span",label);c.onchange=()=>{invalidate();fn(c.checked)}
 }
 const zeros=()=>d.stocks.map(()=>0);
 function newAction(name=""){return {name,cost:1,take:zeros(),give:[zeros()],off:false}}
 function actions(open=null){
   const root=clear("Actions");items=[];
   for(const [i,a] of d.actions.entries()){
     const box=add(root,"details","","apLine"),caption=add(box,"summary");
     const title=()=>{caption.textContent=(i+1)+". "+(a.name||"Name the step")+(a.off?" · excluded":"")};
     title();box.open=open===i;
     input(box,"Step name",a,"name",100,title);
     input(box,"Cost per use",a,"cost");
     check(box,"Exclude this step everywhere",a.off,v=>{a.off=v;title()});
     check(box,"Two possible outcomes",a.give.length===2,v=>{
       if(!v&&a.give[1].some(x=>Number(x)!==0)&&!confirm("Remove the second result?"))return actions(i);
       if(v)a.give.push(zeros());else a.give.pop();
       actions(i)
     });
     d.stocks.forEach((s,j)=>{
       items.push({index:j,caption:add(box,"b",s.name||"Item "+(j+1))});
       const grid=add(box,"div","","apThree");
       input(grid,"Take",a.take,j);
       a.give.forEach((v,h)=>input(grid,a.give.length===1?"Add":h?"Or add":"Add",v,j))
     });
     if(d.actions.length>1)add(box,"button","Remove this step").onclick=()=>{
       if(!confirm("Delete this step and its effects?"))return;
       d.actions.splice(i,1);invalidate();actions()
     }
   }
   el("MoreAction").hidden=d.actions.length===8
 }
 function stocks(){
   const root=clear("Stocks");
   for(const [i,s] of d.stocks.entries()){
     const box=add(root,"div","","apLine");
     input(box,"Item "+(i+1),s,"name",60,()=>items.filter(z=>z.index===i).forEach(z=>z.caption.textContent=s.name||"Item "+(i+1)));
     const row=add(box,"div","","apThree");
     input(row,"Start",s,"start");input(row,"Need",s,"min");input(row,"Capacity",s,"cap");
     if(d.stocks.length>1)add(box,"button","Remove item").onclick=()=>{
       if(!confirm("Delete this item and its amounts from every step?"))return;
       d.stocks.splice(i,1);
       for(const a of d.actions)for(const arr of [a.take,...a.give])arr.splice(i,1);
       invalidate();stocks();actions()
     }
   }
   el("MoreStock").hidden=d.stocks.length===8
 }
 function draft(){
   const amounts=v=>v.map(x=>num(String(x)));
   return P.prepare({...d,limit:num(el("Limit").value),readCost:num(el("ReadCost").value),
     stocks:d.stocks.map(s=>({name:s.name,start:num(String(s.start)),min:num(String(s.min)),cap:num(String(s.cap))})),
     actions:d.actions.map(a=>({...a,cost:num(String(a.cost)),take:amounts(a.take),give:a.give.map(amounts)}))})
 }
 function fill(data){
   d=structuredClone(data);
   for(const [id,k] of Object.entries({Goal:"goal",Unit:"unit",Limit:"limit",ReadCost:"readCost"})){
     const f=el(id);f.value=d[k];f.oninput=()=>{d[k]=f.value;invalidate()}
   }
   stocks();actions();invalidate();
   el("Edit").open=true;el("From").hidden=true;
   txt("Saved","Includes your inputs. Reopen to rebuild and check the scores. Save before editing.")
 }
 el("MoreStock").onclick=()=>{
   d.stocks.push({name:"",start:0,min:0,cap:1});
   for(const a of d.actions)for(const v of [a.take,...a.give])v.push(0);
   invalidate();stocks();actions();el("Stocks").lastChild.querySelector("input").focus()
 };
 el("MoreAction").onclick=()=>{
   d.actions.push(newAction());invalidate();actions(d.actions.length-1);
   el("Actions").lastChild.querySelector("input").focus()
 };
 function blank(title="",names=[]){
   const empty={goal:title,limit:10,unit:"minutes",readCost:0,stocks:[{name:"",start:0,min:1,cap:1}],actions:[]};
   fill(empty);d.actions=(names.length?names:[""]).map(x=>newAction(x));
   actions(0);dirty=!!title||!!names.length
 }
 let problem;
 const cost=x=>x===null?"No guarantee":problem.unit==="half-minutes"?x/2+" min ("+x+" ticks)":x+" "+problem.unit;
 const names=mask=>P.bits(problem,mask).map(i=>problem.actions[i].name).join(" + ")||"No steps needed";
 const describe=q=>q.map((n,i)=>problem.stocks[i].name+" "+n).join(" · ");
 function path(worst=false){
   const index=Number(el("Pick").value),p=plans[index],parent=clear("Path");
   const detail=add(parent,"div","","apSteps"),times=new Map();
   function time(id){
     if(times.has(id))return times.get(id);
     const {action,next}=p.steps[id];
     let t=0;
     if(action===-2)t=problem.readCost+next.reduce((m,j)=>Math.max(m,time(j)),0);
     if(action>=0)t=problem.actions[action].cost+time(next[0]);
     times.set(id,t);return t
   }
   let i=0,t=0,h=0;
   add(detail,"small","Start · "+describe(problem.stocks.map(x=>x.start)));
   while(true){
     const {action,next,possible}=p.steps[i];
     if(action===-1){
       add(detail,"b","Target reached · "+cost(t));
       add(detail,"small",possible.length===1?describe(possible[0]):"Every one of the "+possible.length+" remaining outcomes meets the target.");
       break
     }
     if(action===-2){
       t+=problem.readCost;
       if(worst)history.push(next.reduce((k,n,j)=>time(n)>time(next[k])?j:k,0));
       if(h===history.length){
         add(detail,"b","Check now · total so far "+cost(t));
         add(parent,"p","Which outcome do you see?");
         const choices=add(parent,"select");choices.id="apOutcome";choices.setAttribute("aria-label","Observed amounts");
         possible.forEach((q,j)=>choices.add(new Option(describe(q),j)));
         const msg=add(parent,"p");
         choices.onchange=()=>{msg.textContent=describe(possible[+choices.value])};choices.onchange();
         add(parent,"button","Use this outcome","primary").onclick=()=>{history.push(+choices.value);path();jump("Path")};
         break
       }
       const picked=history[h++];
       add(detail,"p","Check · "+describe(possible[picked])+" (+"+problem.readCost+")");
       i=next[picked];continue
     }
     const step=problem.actions[action];let repeat=0;
     do{t+=step.cost;repeat++;i=p.steps[i].next[0]}while(p.steps[i].action===action);
     add(detail,"p",step.name+(repeat>1?" × "+repeat:"")+" (+"+repeat*step.cost+")")
   }
   el("Back").disabled=!history.length;el("Worst").disabled=!p.checks;
   const script=P.procedure(problem,p);
   txt("Text",script??"This plan is too long for one idea. Save the file and use the interactive paths above.");
   el("Draft").hidden=!send||!script||!p.mask;
   el("Draft").onclick=()=>{try{send(script)}catch(e){err(e)}};
   add(parent,"small","Across every path, the plan needs at most "+cost(p.cost)+" and up to "+p.checks+(p.checks===1?" check.":" checks.")+(p.checks?" These limits may be reached on different paths.":""))
 }
 el("Pick").onchange=()=>{history=[];path()};
 el("Back").onclick=()=>{history.pop();path();jump("Path")};
 el("Worst").onclick=()=>{history=[];path(true);jump("Path")};
 function claim(){
   const i=+el("Remove").value,box=clear("Claim"),j=r.minimal.findIndex(p=>!(p.mask&1<<i));
   const exists=el("Remove").value!=="";
   el("Remove").disabled=el("Pressure").hidden=!exists;
   el("Use").hidden=j<0||!exists;
   if(!exists){add(box,"p","All steps are excluded.");return}
   if(!r.fast)add(box,"p","No plan meets the budget even with this step available.");
   else if(j<0)add(box,"p","Every guaranteed plan needs this step on at least one path.");
   else{
     const p=r.minimal[j];
     add(box,"b","You can do without it.");
     add(box,"p",names(p.mask)+" · at most "+cost(p.cost)+".");
     el("Use").onclick=()=>{el("Pick").value=String(plans.length-r.minimal.length+j);el("Pick").onchange();jump("Play")}
   }
 }
 el("Remove").onchange=claim;
 el("Pressure").onclick=()=>{try{window.preparePressure(P.testClaim(problem,+el("Remove").value))}catch(e){err(e)}};
 function render(){
   const h=clear("Headline");h.dataset.miss=String(!r.fast);
   add(h,"small",problem.goal);
   add(h,"h3",r.best===0?"Already at the target":r.fast?"Best guaranteed cost · "+cost(r.best):"No guaranteed plan within "+cost(problem.limit));
   const demo=JSON.stringify(problem)===JSON.stringify(P.prepare(P.sample()));
   const model=problem.unit==="half-minutes"&&problem.stocks.length===3&&problem.actions.length===4&&
     problem.actions[2].give.length===2?window.TrayStudy.predict(problem.stocks[0].start,problem.actions[2].give[1][1],problem.stocks[1].cap,problem.readCost,problem.actions[1].cost):null;
   const variant=model&&model.n>=2&&model.n<=6&&model.m>0&&JSON.stringify(problem)===JSON.stringify(P.prepare(window.TrayStudy.setup(model,problem.limit)));
   el("Demo").hidden=!(demo||variant);
   if(variant||demo){
     el("Demo").querySelector("p").textContent="One volunteer has "+model.n+" trays for eight different guests each. Reserve places for a group in "+model.slow+" ticks, or drop a tray in one tick. A drop leaves zero or "+model.m+" unclaimed. There is room for "+model.cap+". A check costs "+model.fee+" ticks. Each final handoff takes one tick."
   }
   if(demo)add(h,"p","Drop all three trays. Count once. Hand out the remaining kits by name. Even with six left, that takes five minutes in this simulation.");
   else if(variant&&model.mixed&&r.fast)add(h,"p","Mix the two methods. Reserved places alone need "+model.fixed+" ticks. Using only tray drops and handoffs needs "+model.pure+".");
   else if(r.fast)add(h,"p",r.fixed===r.best?"A fixed sequence matches the best guarantee.":r.fixed!==null?"Choosing when to check saves "+cost(r.fixed-r.best)+" in the worst case.":"Every guaranteed plan needs feedback.");
   else add(h,"p","At least one allowed outcome can defeat each strategy. Check the inputs and real constraints before changing them.");
   add(h,"small","The guarantee applies only to the rules you entered. Unlisted outcomes, costs and constraints still need evidence.");
   const scores=clear("Scores"),menu=clear("Pick");
   plans=[];history=[];
   function choice(label,p){
     if(p){menu.add(new Option(label+" · "+cost(p.cost),plans.length));plans.push(p)}
   }
   for(const [label,p] of [["Check when needed",r.fast],["Fixed sequence",r.fixedPlan],["Check after each uncertain step",r.immediate]]){
     add(scores,"b",label+" · "+cost(p?.cost??null));
     add(add(scores,"div","","apTrack"),"i").style.width=(100*(p?.cost||0)/problem.limit)+"%";
     choice(label,p)
   }
   if(r.few){
     choice("Fewest checks",r.few);
     add(scores,"p","Fewest checks needed within budget · "+r.few.checks);
     r.minimal.forEach((p,j)=>choice("Method "+(j+1)+" · "+names(p.mask),p));
     path()
   }
   el("Play").hidden=!r.fast;
   const drop=clear("Remove");
   problem.actions.forEach((a,i)=>{if(!a.off)drop.add(new Option(a.name,i))});
   if(demo||variant)drop.value="1";
   claim();
   const cuts=clear("Cuts");
   if(!r.fast)add(cuts,"p","No plan met the goal to begin with.");
   else if(!r.cuts.length)add(cuts,"p","The initial amounts already meet the goal.");
   else for(const c of r.cuts)add(cuts,"p",names(c),"apLine");
   const proof=clear("Stats");
   add(proof,"p",r.stats.stocks+" different inventories considered · "+r.stats.groups+" sets of possible inventories · "+r.stats.subproblems+" decisions evaluated including repeats across searches.");
   add(proof,"p",r.minimal.length+" minimal sets of steps meet the budget. Each works on its own. Removing any step from one of these sets makes that set insufficient.");
   for(const p of r.minimal)add(proof,"p",names(p.mask)+" · "+cost(p.cost),"apLine");
   add(proof,"small","A separate replay checks the inventory and cost of each displayed strategy on every branch. A fixed sequence cannot inspect. Immediate inspection checks after every uncertain result unless all targets are already met. The flexible search can check at any point. Names and preferences never decide feasibility.");
   el("Edit").open=false;el("Results").hidden=false;err()
 }
 function run(){
   try{problem=draft();r=P.solve(problem);render();return true}
   catch(e){el("Results").hidden=true;err(e);return false}
 }
 function example(){fill(P.sample());run();dirty=false}
 let grid=null,selected=[],at=0;
 function variant(){
   const v=selected[at],box=clear("Variant");
   add(box,"small","Setting "+(at+1)+" of "+selected.length);
   add(box,"p",v.n+" trays · 0 or "+v.m+" unclaimed per drop · room for "+v.cap+". Each check costs "+v.fee+" ticks. Reserved places cost "+v.slow+" per tray.");
   for(const [j,time] of v.costs.entries()){
     const line=add(box,"div","","apLine");
     add(line,time===v.best?"b":"span",(v.n-j)+" reserved + "+j+" dropped · "+(Number.isFinite(time)?time+" ticks":"No space")+(time===v.best?" ✓":""))
   }
   add(box,"p","Fastest guarantee · "+v.best/2+" minutes. Checking immediately after every uncertain step needs at least "+v.immediate/2+" minutes.")
 }
 function filter(){
   const k=el("Filter").value;
   selected=grid.filter(v=>k==="mix"?v.mixed:k==="late"?v.best<v.immediate:k==="usual"?v.best===v.fixed:true);
   at=0;variant()
 }
 el("Study").ontoggle=()=>{
   if(!el("Study").open||grid)return;
   grid=window.TrayStudy.sweep();
   const box=clear("Sweep");
   add(box,"h3",grid.filter(v=>v.mixed).length+" of "+grid.length.toLocaleString("en-US")+" settings required a mix to beat either method alone.");
   add(box,"p","Flexible checks beat both fixed and immediate checks in "+grid.filter(v=>v.best<v.immediate).length+" settings. A fixed plan tied for best in "+grid.filter(v=>v.best===v.fixed).length+".");
   filter()
 };
 el("Filter").onchange=filter;
 for(const [button,delta] of [["Prev",-1],["Next",1]])el(button).onclick=()=>{at=(at+delta+selected.length)%selected.length;variant()};
 el("LoadVariant").onclick=()=>{
   if(!protect())return;
   const v=selected[at];fill(window.TrayStudy.setup(v,v.best));el("Study").open=false;
   if(run()){dirty=false;jump("Demo")}
 };
 el("Example").onclick=()=>{if(protect()){example();jump("Demo")}};
 el("Blank").onclick=()=>{if(protect()){blank();jump("Edit");el("Goal").focus()}};
 el("Run").onclick=()=>{if(run())jump("Headline")};
 el("Save").onclick=()=>{
   try{
     const a=add(document.body,"a");a.download="plan-with-checks.json";
     a.href=URL.createObjectURL(new Blob([P.save(problem)],{type:"application/json"}));a.click();a.remove();
     setTimeout(()=>URL.revokeObjectURL(a.href),30000);dirty=false;
     txt("Saved","Download requested. Check your files. Reopening recalculates the plan.")
   }catch(e){err(e)}
 };
 el("Open").onclick=()=>el("File").click();
 el("File").onchange=async()=>{
   const file=el("File").files[0];el("File").value="";if(!file)return;
   try{
     if(file.size>180000)throw Error();
     const data=P.restore(await file.text());
     if(!protect())return;
     fill(data);if(run()){dirty=false;txt("Saved","Recalculated from your file. Check the assumptions before using it.");jump("Headline")}
   }catch{err(Error("Cannot verify this file. Reopen a saved plan with checks."))}
 };
 el("Return").onclick=()=>returnTo?.();
 window.ActionUI={draft,editBlind(data){
   if(!protect())return false;
   returnTo=send=null;el("Return").hidden=true;
   if(data)fill(data);else blank();
   return true
 },open(input=null,back=null,transfer=null){
   if(input){
     if(!protect())return false;
     const title=input.goal.replace(/\s+/g," ").trim().slice(0,240);
     const raw=[...new Set(input.names.map(x=>x.replace(/\s+/g," ").trim()).filter(x=>x&&x.length<=100))].slice(0,8);
     blank(title,raw);
     txt("From","Only the first 240 characters of the goal and up to eight short step names were copied. Enter and verify every effect, limit, exclusion and cost. No outcome or past score transfers.");
     el("From").hidden=false;returnTo=back;send=transfer
   }else if(!d)example();
   el("Return").hidden=!returnTo;return true
 },dirty:()=>dirty}
})();
