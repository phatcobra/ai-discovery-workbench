;(()=>{
 "use strict";
 const I=window.IndicatorSearch,F=window.FlowLoop;
 const $=id=>document.getElementById("sense"+id);
 const show=(id,v)=>$(id).hidden=!v,clear=id=>{$(id).replaceChildren();return $(id)};
 const set=(id,text)=>$(id).textContent=text,scroll=id=>$(id).scrollIntoView({block:"start"});
 const add=(root,tag,txt,cls="")=>{
   const el=document.createElement(tag);if(txt!==undefined)el.textContent=txt;
   el.className=cls;root.append(el);return el
 };
 const button=(root,text,fn)=>{const b=add(root,"button",text);b.type="button";b.onclick=fn;return b};
 const methods={none:"No checking",axis:"One cutoff",pair:"Cutoff on one or two",pattern:"Match listed counts",adaptive:"Change the cutoff",full:"See everything"};
 const brief={none:"Choose all actions in advance.",axis:"Compare one amount to the same minimum each time.",
   pair:"Compare one amount, a sum or a difference to the same minimum every time.",
   pattern:"Check whether one amount is on a fixed list. The list may skip values.",
   adaptive:"You can change the quantity and cutoff each time.",full:"Each paid check reveals all current amounts."};
 const many=(n,a,b=a+"s")=>n+" "+(n===1?a:b);
 function init(edit){
   const tasks=[window.LimitRecords.tasks[4],...window.IndicatorDesigns,...window.LimitRecords.tasks.filter((_,i)=>i!==4)];
   const titles=["Skate rentals","Bead pouches","Jars in a carrier","Badge blanks","Bicycle lamps","Striped cuffs","Wagons","Festival kites","Telemetry","Clockwork displays","Museum intake"];
   const nums=a=>a.join(", ");
   let problem,map,run,stats,chosen,history=[],current=null;
   const label=i=>problem.stocks[i].name;
   const money=x=>x+" "+problem.unit;
   function question(q){
     if(q==="none")return "Use a fixed sequence";
     if(q==="full")return "Read all amounts";
     if(q==="adaptive")return "Choose a cutoff as needed";
     const [i,j,s,t]=q;
     if(s===null){
       const levels=[];
       for(let k=1;k<=problem.stocks[i].cap;k++)if(t&(1<<k))levels.push(k);
       return label(i)+" = "+levels.join(" or ")+"?"
     }
     if(s===-1&&t===1)return label(i)+" > "+label(j)+"?";
     return label(i)+(s===0?"":(s===1?" + ":" − ")+label(j))+" ≥ "+t+"?"
   }
   const mask=()=>Array.from($("Allowed").querySelectorAll("input")).flatMap((x,i)=>x.checked?[i]:[]);
   const family=()=>$("Method").value;
   const maximum=()=>$("Once").checked?1:Infinity;
   function totals(){
     const box=clear("Totals");
     for(const text of ["Method","At most 1 check","Repeat allowed"])add(box,"span",text,"senseOn");
     for(const [k,text] of Object.entries(methods)){
       if(!stats[k].all)continue;
       const one=I.stats(run,k,1);
       for(const x of [text,one.cost??"—",stats[k].cost??"—"])add(box,"span",x,k===family()?"senseOn":"")
     }
     set("Unit","Worst cost in "+problem.unit+". Each check costs "+run.price+". A dash means no guaranteed plan within "+run.d.base.limit+". "+
       (!run.patterns?"Listed counts need selected capacities of 8 or less. ":"")+
       (!run.allowed.length?"No amounts selected. Only fixed actions or the full-inspection comparison are available.":""))
   }
   function walk(){
     const panel=clear("Walk"),{row,plan}=chosen;
     let id=0,cost=0,checks=0,seq=null;
     while(true){
       const step=plan.steps[id];
       if(step.op===-1){
         const result=add(panel,"div","","fgGood senseEnd");
         add(result,"strong","Done · all targets met");
         add(result,"p",money(cost)+" used on this path · "+many(checks,"check"));
         add(result,"small",problem.stocks.map((s,i)=>{
           const v=step.worlds.map(x=>x[i]),a=Math.min(...v),b=Math.max(...v);
           return s.name+" "+a+(a===b?"":"–"+b)
         }).join(" · "));break
       }
       if(step.op===-2){
         const q=question(step.query||row.sensor);
         if(checks===history.length){
           const prompt=add(panel,"div","","senseRead");
           add(prompt,"small","Check "+(checks+1)+" · "+cost+" spent · add "+run.price+" to read");
           add(prompt,"strong",q);add(prompt,"small","Pick a possible reading to follow this branch.");
           const opts=add(prompt,"div","","fgGrid");
           step.next.forEach((_,i)=>button(opts,row.sensor==="full"?nums(step.worlds[i]):i===1?"Yes":"No",()=>{
             history.push(i);walk();scroll("Walk")
           }));break
         }
         const branch=history[checks++];
         add(panel,"p",q+" → "+(row.sensor==="full"?nums(step.worlds[branch]):branch?"Yes":"No"),"senseRead");
         cost+=run.price;seq=null;id=step.next[branch]
       }else{
         if(!seq)seq=add(panel,"ol");
         const a=problem.actions[map[step.op]-1];
         add(seq,"li",a.name+" · "+a.cost);cost+=a.cost;id=step.next[0]
       }
     }
     $("Undo").disabled=!history.length;$("Restart").disabled=!history.length
   }
   function select(){
     history=[];chosen=current.available[+$("Pick").value];
     const {plan,row}=chosen,box=clear("Question");
     add(box,"strong",plan.reads?question(row.sensor):"No check needed on this plan");
     add(box,"p","At most "+money(plan.cost)+" · up to "+many(plan.reads,"check"));
     if(row.sensor==="full")add(box,"small","Order · "+problem.stocks.map(x=>x.name).join(", "));
     walk();if($("Prices").open)prices()
   }
   function prices(){
     const box=clear("Changes");
     if(!current?.available.length)return;
     const other=I.stats(run,$("Against").value,maximum()).wins[0];
     if(!other){add(box,"p","No plan in that group met the original limit. Choose another comparison.");return}
     const a=window.IndicatorPrices.vary(run,chosen.plan,other.plan);
     if(!a){add(box,"p","Too many combinations for this display. Try a smaller example.");return}
     add(box,"strong",a.cases.length+" cost combinations");
     add(box,"p","Your plan costs less in "+a.cheaper+", ties in "+a.tie+" and costs more in "+a.dearer+".");
     add(box,"p","Within the budget of "+a.limit+" · both plans "+a.both+" · yours alone "+a.only+" · comparison alone "+a.lost+" · neither "+a.neither+".");
     const x=a.cases.find(v=>v.key==="lost")||a.cases.find(v=>v.left>v.right)||a.cases.find(v=>v.key==="only");
     if(x){
       const note=add(box,"div","","fgLine");
       add(note,"b","One example · yours "+x.left+" vs "+x.right);
       x.prices.forEach((p,i)=>{
         if(p!==a.base[i])add(note,"small",(i===map.length?"Each check":problem.actions[map[i]-1].name)+" · "+a.base[i]+" → "+p)
       })
     }
   }
   function prepare(){
     const test=clear("Tests"),k=family(),best=current.cost;
     const send=(kind,cost,once,msg)=>button(test,msg,()=>window.preparePressure(window.IndicatorQuestions.spec(run,kind,cost,once)));
     const limit=best??run.d.base.limit;
     send(k,limit,$("Once").checked,"Prepare at "+money(limit));
     if(best>0)send(k,best-1,$("Once").checked,"One unit below · "+money(best-1));
     if(k!=="axis"&&stats.axis.all)send("axis",limit,$("Once").checked,"Compare one cutoff · "+money(limit));
     if(!["none","full"].includes(k)&&!$("Once").checked&&best!==null)
       send(k,limit,true,"Allow one check · "+money(limit))
   }
   function change(){
     const k=family(),a=I.stats(run,k,maximum());current=a;totals();
     const list=clear("Pick"),choices=a.available;
     $("Once").disabled=k==="none";
     show("Choice",choices.length>0);
     show("Prices",choices.length>0);
     const against=clear("Against");
     for(const [name,text] of Object.entries(methods))if(stats[name].all)against.add(new Option(text,name));
     against.value=k!=="axis"&&I.stats(run,"axis",maximum()).cost!==null?"axis":"full";
     set("Explain",brief[k]+(choices.length?"":" No guaranteed solution with these restrictions."));
     choices.forEach(({row,plan},i)=>list.add(new Option((i+1)+". "+plan.cost+" · "+many(plan.reads,"check")+" · "+question(row.sensor),i)));
     if(choices.length)select();
     const box=clear("Diversity");
     if(["adaptive","full","none"].includes(k))add(box,"p","Choose a fixed question method to compare instruments.");
     else{
       add(box,"p",a.won+" of "+a.all+" questions "+(a.won?"can reach "+money(a.cost)+".":"can guarantee success."));
       add(box,"p",many(a.distinctWon,"distinct signal")+" among the best questions across "+run.states.length+" reachable states. Swapping yes and no everywhere counts as the same signal.");
       add(box,"p","The best plans shown have "+many(a.representatives.length,"different decision tree")+". Two plans count as the same when they take the same actions and split possible states into the same groups, even if they label a branch differently.");
       add(box,"small","One plan per cost and check trade-off per question. Tied action orders can be omitted. A plan that never checks will work with any question.")
     }
     prepare()
   }
   function draw(){
     stats=Object.fromEntries(Object.keys(methods).map(k=>[k,I.stats(run,k)]));
     const select=clear("Method");
     for(const [k,text] of Object.entries(methods))if(stats[k].all)select.add(new Option(text,k));
     const order=["none","axis","pattern","pair","adaptive","full"];
     let k=order.filter(k=>stats[k].cost!==null).sort((a,b)=>stats[a].cost-stats[b].cost)[0]||"none";
     const box=clear("Top"),a=stats[k];
     add(box,"small","Best cost when repeat checks are allowed");
     if(a.cost===null){
       add(box,"strong","No guaranteed plan within this budget.");
       add(box,"p","Even reading everything cannot guarantee the targets with these rules.")
     }else{
       const {row,plan}=a.wins[0];
       add(box,"strong",plan.reads?question(row.sensor):"A fixed plan is enough");
       add(box,"p","Guaranteed within "+money(plan.cost)+" · up to "+many(plan.reads,"check"));
       const axis=stats.axis.cost;
       if(["pattern","pair"].includes(k)){
         add(box,"small",(axis===null?"A single cutoff cannot guarantee success.":"One fixed cutoff needs "+money(axis)+".")+
           " "+a.won+" of "+a.all+" questions in this group match the best cost. The displayed winners use "+many(a.representatives.length,"decision tree")+".")
       }else if(k==="adaptive"||k==="full")add(box,"small","No tested fixed question matched this cost.")
     }
     show("Go",a.cost!==null);show("Top",true);show("Detail",true);show("Totals",true);show("Unit",true);
     select.value=k;$("Once").checked=false;change()
   }
   function invalidate(){
     run=null;for(const name of ["Go","Top","Detail","Totals","Unit","Error"])show(name,false);
     set("Status","Settings changed. Tap Recalculate.")
   }
   function error(e){show("Error",true);set("Error",e.message);set("Status","");scroll("Error")}
   function calculate(){
     invalidate();
     try{
       const price=$("Price").valueAsNumber,limit=$("Budget").valueAsNumber;
       const x=F.abstract({...problem,limit,readCost:price});
       const result=I.solve(x.d,price,mask());
       if(result.status!=="complete")throw Error(result.reason);
       run=result;problem=x.problem;map=x.map;
       set("Status","");draw();scroll("Pane")
     }catch(e){error(e)}
   }
   function setup(p,allow=null){
     problem=F.abstract(p).problem;
     set("Goal",problem.goal);
     $("Price").value=problem.readCost;$("Budget").value=problem.limit;
     const facts=clear("Contract"),permitted=clear("Allowed");
     problem.stocks.forEach((s,i)=>{
       add(facts,"p",s.name+" · start "+s.start+" · need "+s.min+" · capacity "+s.cap);
       const l=add(permitted,"label","","senseTick"),c=add(l,"input");c.type="checkbox";
       c.checked=!allow||allow.includes(i);l.append(s.name)
     });
     add(facts,"small","Take and add quantities in the order above. Every listed outcome can occur on every use. Repeated actions are allowed.");
     for(const a of problem.actions){
       add(facts,"b",a.name+(a.off?" · excluded":" · "+money(a.cost)));
       if(!a.off)add(facts,"p","Take "+nums(a.take)+" · add "+a.give.map(nums).join(" or "))
     }
     for(const id of ["Facts","Controls","Compare","Count"])$(id).open=false;
     calculate()
   }
   function close(){show("Pane",false);$("Open").setAttribute("aria-expanded","false")}
   function open(p,allow=null){
     show("Pane",true);$("Open").setAttribute("aria-expanded","true");
     if(p){
       const old=$("Task").querySelector('option[value="custom"]');
       if(!old)$("Task").add(new Option("My problem","custom"));
       tasks.custom=p;$("Task").value="custom";setup(p,allow)
     }else if(!problem)setup(tasks[0]);
     scroll("Pane")
   }
   titles.forEach((text,i)=>$("Task").add(new Option(text,i)));
   $("Task").onchange=()=>setup(tasks[$("Task").value]);
   $("Open").onclick=()=>$("Pane").hidden?open():close();
   $("Close").onclick=()=>{close();scroll("Open")};
   $("Go").onclick=()=>scroll("Detail");
   $("Method").onchange=change;$("Once").onchange=change;$("Pick").onchange=select;
   $("Prices").ontoggle=()=>{if($("Prices").open)prices()};
   $("Against").onchange=prices;
   $("Undo").onclick=()=>{history.pop();walk();scroll("Walk")};
   $("Restart").onclick=()=>{history=[];walk();scroll("Walk")};
   $("Run").onclick=calculate;
   for(const id of ["Price","Budget","Allowed"])$(id).oninput=invalidate;
   $("Edit").onclick=()=>{try{edit(F.abstract({...problem,limit:$("Budget").valueAsNumber,readCost:$("Price").valueAsNumber}).problem)}catch(e){error(e)}};
   $("Mine").onclick=()=>edit(null);
   for(const id of ["fgMine","fgDemo","fgStudy","fgOpen","lmOpen","bkReportOpen","fgBikes","fgGears","fgParcel","fgTower"])
     document.getElementById(id).addEventListener("click",close,true);
   $("Save").onclick=()=>{
     const data={format:"indicator-1",problem,map,run};
     const file=new Blob([JSON.stringify(data)],{type:"application/json"});
     const a=add($("Pane"),"a");a.href=URL.createObjectURL(file);a.download="checked-questions.json";a.click();a.remove();
     setTimeout(()=>URL.revokeObjectURL(a.href),30000)
   };
   $("File").onchange=async()=>{
     const f=$("File").files[0];if(!f)return;
     $("File").disabled=true;
     try{
       if(f.size>16000000)throw Error();
       const data=JSON.parse(await f.text()),x=F.abstract(data.problem);
       const replay=I.solve(x.d,x.problem.readCost,data.run.allowed);
       if(replay.status!=="complete"||JSON.stringify(data)!==JSON.stringify({format:"indicator-1",problem:x.problem,map:x.map,run:replay}))throw Error();
       open(data.problem,data.run.allowed);
       set("Status","Recalculated every result. The source of this file is unverified.")
     }catch{error(Error("Could not reproduce the saved calculation. Use an unchanged file from this page."))}
     finally{$("File").value="";$("File").disabled=false}
   };
   return {open,close}
 }
 window.IndicatorView={init}
})();
