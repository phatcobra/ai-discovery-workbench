// The evidence editor remains the only place to credit an open-ended trial.
;(()=>{
 "use strict";
 const by=id=>document.getElementById(id);
 const add=(p,k,t="",cls="")=>{const x=document.createElement(k);x.textContent=t;x.className=cls;p.append(x);return x};
 const option=(p,value,t)=>{add(p,"option",t).value=value};
 const jump=p=>p.scrollIntoView({block:"start"});
 const button=(p,t,fn)=>{const b=add(p,"button",t);b.onclick=fn;return b};
 const save=(data,name)=>{
   const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
   const a=add(document.body,"a");a.download=name+".json";a.href=url;a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)
 };
 const select=(p,t)=>add(add(p,"label",t),"select");
 const n=x=>x.toLocaleString("en-US");
 const mark={pass:"Passed",unknown:"Needs evidence",fail:"Failed",mixed:"Conflicting results",blocked:"Excluded"};
 function review(state,bind,choose){
   const box=by("psWhole");box.replaceChildren();
   const rounds=state.events.filter(e=>e.type==="round");
   box.hidden=!rounds.some(e=>e.ledger);
   if(box.hidden)return;
   const literal=!!state.rules.literal;
   add(box,"h3",literal?"Every wording check":"Look beyond the first cards");
   const round=select(box,"Search round");
   rounds.forEach((e,i)=>{if(e.ledger)option(round,i+1,"Round "+(i+1))});
   round.value=round.lastChild.value;
   const area=add(box,"div");
   function open(){
     area.replaceChildren();
     const audit=window.PersonalSearch.inventory(state,+round.value);
     const all=audit.entries,valid=all.filter(x=>x.gate==="eligible"&&!x.block);
     const matches=valid.filter(x=>x.status==="pass");
     const available=valid.filter(x=>x.selectable);
     const count=add(area,"p","","clSummary");
     count.textContent=literal?n(valid.length)+" distinct options · "+n(matches.length)+" passed every check · "+n(matches.filter(x=>x.selectable).length)+" more matches to review":
       n(valid.length)+" different plans · "+n(available.length)+" more to inspect";
     add(area,"small",literal?"Tried ordered joins through "+audit.depth+" fragments. A phrase match cannot verify meaning or tone.":
       "Every eligible plan had its branches checked for structure. An actual result still needs evidence. Add a plan to record a trial.");
     if(audit.truncated)add(area,"p","Reached the 1,600-proposal search limit. Repeated model submissions are logged separately. Other combinations may exist.","bdFlag");
     const d=add(area,"details");add(d,"summary","Browse all "+n(all.length)+" proposals");
     const status=select(d,"Show");
     option(status,"extra","Outside my cards");option(status,"all","All eligible");
     option(status,"pass","Meets every check");option(status,"unknown","Needs evidence");
     option(status,"fail","Failures and conflicts");option(status,"skip","Duplicates and exclusions");
     status.value=literal&&matches.length?"pass":available.length?"extra":"all";
     const field=add(add(d,"label","Find words or steps"),"input");field.type="search";field.placeholder="Type any part of a plan";
     const cards=add(d,"div"),pageSize=5;
     let offset=0;
     const clean=s=>s.normalize("NFKC").toLowerCase().replace(/\s+/g," ").trim();
     function render(){
       cards.replaceChildren();
       const filter=status.value;
       const list=(filter==="skip"?all.filter(x=>x.gate!=="eligible"||x.block):valid.filter(x=>
         filter==="all"||filter==="extra"&&x.selectable||x.status===filter||filter==="fail"&&x.status==="mixed"))
         .filter(x=>clean(x.text).includes(clean(field.value)));
       const last=Math.min(list.length,offset+pageSize);
       add(cards,"small",list.length?(offset+1)+"–"+last+" of "+n(list.length):"No matches");
       for(const item of list.slice(offset,last)){
         const cell=add(cards,"div","","clItem");
         const banned=item.block||item.gate!=="eligible";
         const label=banned?(item.block?"Excluded":item.gate==="duplicate"?"Duplicate":item.gate==="length"?"Too long":"Excluded"):mark[item.status];
         add(cell,"small","#"+(item.index+1)+" · "+label+(item.current?" · "+item.current:""));
         add(cell,"p",item.text);
         if(item.branches)add(cell,"small",item.plan.length+(item.plan.length===1?" step":" steps")+" · "+item.branches+(item.branches===1?" possible path":" possible paths"));
         if(item.vector&&literal)add(cell,"small",item.vector.map((v,i)=>window.PersonalSearch.describe(state.rules.checks[i])+" · "+mark[v]).join("\n"));
         if(item.selectable){
           const btn=add(cell,"button","Add to review");
           bind(btn,()=>choose(audit.round,item.index))
         }
       }
       const go=x=>{offset+=x;render();jump(cards)};
       const bar=add(cards,"div","","psRow");
       if(offset)button(bar,"Previous five",()=>go(-pageSize));
       if(last<list.length)button(bar,"Next five",()=>go(pageSize))
     }
     status.onchange=field.oninput=()=>{offset=0;render()};render();
     button(d,"Download the full round",()=>save({kind:"proposal-review-1",head:state.head,rules:state.rules,...audit},"all-proposals"));
     add(d,"small","Private report with wording, original checks and origins. Use Save search to resume. Unrecorded options stay out of later rounds.")
   }
   round.onchange=open;open()
 }
 const reason={pass:"works",stock:"missing input",target:"target missed",capacity:"capacity exceeded",budget:"over budget"};
 function result(box,r){
   box.replaceChildren();
   const {counts:c,cases,entries,controls,problem:p,map}=r;
   const title=w=>w.map(i=>p.actions[map[i]-1].name).join(" → ")||"Do nothing";
   const settings=select(box,"Situation");
   cases.forEach((x,i)=>option(settings,i,(i?"Change "+i:"Original")+(x.uniqueOrder?" · one winning order":x.mustCombine?" · needs a combination":x.full?" · solved":" · no short plan")));
   const panel=add(box,"div");
   function draw(){
     panel.replaceChildren();
     const j=+settings.value,x=cases[j];
     const winners=[...controls,...entries].filter(e=>e.matrix[j]).sort((a,b)=>a.cost-b.cost||a.word.length-b.word.length);
     const best=winners[0],hero=add(panel,"div","","clItem clWin");
     if(best){
       add(hero,"b",title(best.word));
       add(hero,"p",best.cost+" of "+x.s.limit+" "+p.unit+" · "+winners.length+" working "+(winners.length===1?"sequence":"sequences"));
       if(x.uniqueOrder)add(hero,"small","This is the only solution through two steps. Both steps fail on their own. Reversing them fails too.");
       else if(x.mustCombine)add(hero,"small","Every solution through two steps needs two different actions.");
       if(!x.shown&&x.all)add(hero,"small","No fixed plan on the first cards solved this case.")
       if(!x.all)add(hero,"small","Only an extra control worked. The idea generator normally rules out a repeated action.")
     }else add(hero,"b","No sequence through two steps guarantees success.");
     const details=add(panel,"details");add(details,"summary","Check each action and order");
     add(details,"small","Starting amounts → required minimum · maximum");
     p.stocks.forEach((t,i)=>add(details,"small",t.name+" · "+x.s.start[i]+" → "+x.s.min[i]+" · "+t.cap));
     for(const e of [...winners,...[...controls,...entries].filter(t=>!t.matrix[j])]){
       const row=add(details,"div","","clLine");add(row,"b",title(e.word));
       add(row,"small",e.cost+" "+p.unit+" · "+reason[e.reasons[j]]+" · "+(e.shown===undefined?"extra control":e.shown?"on first cards":"outside first cards"))
     }
     const inputs=add(panel,"details");add(inputs,"summary","Inspect the original rules");
     add(inputs,"small","The title is for display only. The solver received numbered steps and quantities.");
     add(inputs,"pre",JSON.stringify(p,null,2));
   }
   settings.onchange=draw;draw();
   add(box,"h3","Across "+c.cases+" situations");
   bars(box,c);
   add(box,"small","The first two rows use one action or two different actions. The last also checks stopping immediately and repeating one action. Every outcome has to work.");
   add(box,"small",c.unbound+" plans contain steps with no quantity rules. These stay unscored. "+c.conditional+" branching plans were checked separately under both trigger values. See the download for details.");
   button(box,"Save the simulation",()=>save(r,"checked-orders"))
 }
 function bars(box,c){
   for(const [name,k] of [["First cards","shown"],["All fixed proposals","all"],["With extra controls","full"]]){
     const line=add(box,"div","","clLegend");add(line,"span",name);add(line,"b",n(c[k])+" / "+n(c.cases));
     add(add(box,"div","","clBar"),"span").style.width=100*c[k]/c.cases+"%"
   }
 }
 let cache;
 async function demo(){
   const box=by("psPoolDemo");box.textContent="Checking the saved problems…";
   try{
     const replay=await (cache??=window.PoolCheck.replay(window.DifferenceData.problems.slice(0,16)));
     box.replaceChildren();
     const count=replay.totals;
     add(box,"h2","What did the shortlist miss?");
     add(box,"p","The first cards missed "+(count.all-count.shown)+" solvable situations. Try the two-color print and check why the order matters.");
     const pick=select(box,"Development example");
     replay.results.forEach((r,i)=>option(pick,i,(i===6?"Two-color print":r.problem.goal.split(".")[0]).slice(0,85)));
     pick.value="6";
     const out=add(box,"div");pick.onchange=()=>result(out,replay.results[+pick.value]);pick.onchange();
     const a=add(box,"details");add(a,"summary","All 16 problems · "+count.cases+" situations");
     bars(a,count);
     add(a,"p","On the 16 original inputs, the first cards solved "+count.shownBase+", the full fixed list solved "+count.allBase+" and including the controls solved "+count.fullBase+". For the berry parfaits, try layering one glass twice.");
     add(a,"p","One exact order was necessary in "+count.uniqueOrder+" situations. In "+count.mustCombine+", two different steps were essential.");
     add(a,"small","The solver gets each situation before choosing. These are earlier simulated problems and variations. They do not estimate performance on future tasks. No AI was called.");
     button(a,"Download all 16 comparisons",()=>save(replay,"shortlist-simulations"));
     button(box,"Try my own quantities",()=>by("fgMine").click());
     add(box,"small","Enter quantities and actions. Choose Use these rules in blind discovery, then Check every two-step order.")
   }catch(e){box.textContent=e.message;cache=null}
 }
 function attach(id,data){
   const root=by(id);root.replaceChildren();
   const out=add(root,"div");
   const b=button(root,"Check every two-step order",async()=>{
     b.disabled=true;
     try{const r=await window.PoolCheck.checkProblem(data);if(!out.isConnected)return;result(out,r);jump(out)}
     catch(e){out.textContent=e.message}
     finally{b.disabled=false}
   });
   root.insertBefore(b,out)
 }
 window.PoolUI=Object.freeze({review,demo,attach})
})();
