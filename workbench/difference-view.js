;(()=>{
"use strict";
const $=k=>document.getElementById("df"+k),C=window.FlowCondition,K=window.FlowKernel;
const labels=["Choir","Tiles","Towers","Sky images","Parfaits","Rainwater","Print","Audio","Bicycle lamps","Striped cuffs","Wagons","Kites","Skate laces","Telemetry","Clockwork","Museum","Pocket maps","Gallery","Puppets","Lantern game","Racing shells","Battery"];
const add=(p,t,c="",cls="")=>{const n=document.createElement(t);n.className=cls;n.textContent=c;p.append(n);return n};
const num=n=>BigInt(n).toLocaleString("en-US"),jump=x=>x.scrollIntoView({block:"start"});
const clear=k=>{const p=$(k);p.replaceChildren();return p};
const btn=(p,t,fn)=>{const b=add(p,"button",t);b.type="button";b.onclick=fn;return b};
const pretty=x=>JSON.stringify(x,null,2);
const reasons={stock:"not enough to take",budget:"over budget",capacity:"too much to store",target:"target not met"};
function init(mine){
 let current=null,raw,d,map,r,t,condition,shown,lastPair;
 const select=$("Source");
 labels.forEach((s,i)=>select.add(new Option(s+" · example",String(i))));
 select.value="19";
 const name=i=>raw.actions[map[i]-1].name;
 const text=word=>word.map(name).join(" → ")||"Stop without acting";
 const wordInput=w=>w.length?w.map(i=>map[i]).join(" "):"0";
 const names=()=>[...raw.stocks.map(x=>x.name),"Budget ("+raw.unit+")"];
 function changes(root,s){
   const a=names(),v=[...s.start,s.limit,...s.min],old=[...d.base.start,d.base.limit,...d.base.min];
   const captions=a.concat(raw.stocks.map(x=>"Required "+x.name));
   const diff=v.flatMap((x,j)=>x===old[j]?[]:[captions[j]+" "+old[j]+" → "+x]);
   add(root,"div",diff.length?diff.join(" • "):"Original amounts and budget",diff.length?"dfChange":"bkStep")
 }
 function path(root,word,s){
   const list=add(root,"div");
   if(!word.length)add(list,"b","Already complete. No action needed.");
   word.forEach((i,j)=>add(list,"div",(j+1)+". "+name(i),"bkStep"));
   const proof=add(root,"details");add(proof,"summary","Check each step and outcome");
   add(proof,"small","Initial · "+s.start.join(", ")+" in the order below. Each range shows the minimum and maximum possible after that step.");
   word.forEach((i,j)=>{
     const x=K.verify(d,K.compile(d,word.slice(0,j+1)),s);
     add(proof,"b",String(j+1)+". "+name(i));
     add(proof,"p",raw.stocks.map(({name},k)=>name+" "+x.low[k]+(x.low[k]===x.high[k]?"":"–"+x.high[k])).join(" · "));
     add(proof,"small",x.cost+" "+raw.unit+" used · "+x.completed+"/"+x.paths+" paths completed")
   });
   add(proof,"p","Final minimums · "+s.min.join(", "))
 }
 function inputs(s){
   const root=clear("Numbers");
   [...s.start,s.limit].forEach((n,i)=>{
     const label=add(root,"label",names()[i]+" (0–"+(d.cap[i]??60)+")"),x=add(label,"input");
     x.inputMode="numeric";x.maxLength=2;x.value=String(n)
   })
 }
 function show(x,label,go=true){
   shown={...x};inputs(x.s);clear("InputError");
   const root=clear("Inspect");
   add(root,"div",label,"dfLabel");changes(root,x.s);
   shown.decision=C.decide(d,{report:t,condition},x.s);
   if(x.selected===null){
     add(root,"h3","No guaranteed plan in four steps");
     add(root,"p","Longer plans or a decision after inspecting the result might still work.")
   }else{
     const choice=t.records[x.selected],n=x.good.length;
     add(root,"h3",(n===1?"Only 1":num(n))+" of "+num(t.programs)+" plans "+(n===1?"works":"work"));
     add(root,"p",(choice.word.length>2?"Every plan of two steps or fewer fails. ":"")+choice.cost+" of "+x.s.limit+" "+raw.unit+" used.");
     path(root,choice.word,x.s);
     const orders=C.orders(d,choice.word,x.s);shown.orders=orders;
     if(orders.length>1){
       const ok=orders.filter(x=>x.pass).length;
       const detail=add(root,"details");add(detail,"summary","Does order matter? "+ok+" of "+orders.length+" orders work");
       add(detail,"small","Same steps and total cost. A single possible failure rules an order out.");
       for(const x of orders){
         add(detail,"p",text(x.word),"bkStep");
         add(detail,"b",x.pass?"Works for every outcome":"Fails at step "+x.at+" · "+reasons[x.reason])
       }
     }
     if(n>1)add(root,"small","Showing a shortest plan. Ties favor lower cost and then numeric order.");
     if(shown.decision.choice==="unresolved")add(root,"small","The single backup rule leaves this case open. The broader search found the plan above.");
     if(shown.decision.choice==="fallback"&&String(shown.decision.word)!==String(choice.word))
       add(root,"small","The same backup also works · "+text(shown.decision.word));
     if(x===t.rare){
       const count=condition.firstSuccess;
       add(root,"small",count.status==="complete"?"Checking every affordable length here gives "+num(count.wins)+(count.wins==="1"?" winning sequence":" winning sequences")+" when we stop at the first success.":"The longer search reached the device limit. Further solutions are unknown.")
     }
   }
   if(go)jump(root)
 }
 function context(){
   const root=clear("Context");
   add(root,"p",raw.goal);
   add(root,"p","Budget · "+d.base.limit+" "+raw.unit);
   for(const s of raw.stocks)add(root,"p",s.name+" · start "+s.start+" · need at least "+s.min+" · maximum "+s.cap);
   raw.actions.forEach((a,i)=>{
     add(root,"b",i+1+". "+a.name+(a.off?" · excluded":""));
     add(root,"p",a.cost+" "+raw.unit+" · take ["+a.take.join(", ")+"] · give "+a.give.map(t=>"["+t.join(", ")+"]").join(" or "))
   });
   add(root,"small","Amounts must fit at every step. Every listed outcome remains possible every time. Steps may repeat. The plan cannot change midway. Starting amounts can change independently. Check that these combinations make sense in real life. Only numbers and enabled actions enter the search.")
 }
 function summary(){
   const top=clear("Top");add(top,"p",raw.goal.split(/[.!?](?:\s|$)/)[0]);
   add(top,"b",num(t.total)+" combinations checked","dfNum");
   const bar=add(top,"div");bar.id="dfBar";
   for(const k of ["ordinary","additional"])add(bar,"div").style.width=(100*Number(t[k])/Number(t.total))+"%";
   for(const [k,label] of [["ordinary","solved within two steps"],["additional","needed three or four steps"],["uncovered","still unresolved after four steps"]]){
     const line=add(top,"div","","dfPill");add(line,"strong",num(t[k]));add(line,"span",label)
   }
   add(top,"small","The targets stay fixed. These counts give every allowed combination equal weight. They are not real-world odds.");
   $("Nearest").hidden=$("Rare").hidden=!t.rare;$("When").hidden=!condition;
   if(t.rare)show(t.rare,"Fewest options when short plans fail",false);
   else{add(top,"p","No extra coverage from longer plans here.");show(t.start,"Original situation",false)}
 }
 function scope(){
   const root=clear("Box");
   if(!condition)return;
   const {box,size,sole,evidence}=condition;
   add(root,"small","Applies to the Fewest options example, even if you changed the numbers above.");
   add(root,"strong",text(t.records[t.rare.selected].word));
   add(root,"p","This sequence works across all "+num(size)+" combinations below. "+(sole?"It is the only one through four steps.":"No plan through two steps works there."));
   names().forEach((name,i)=>add(root,"div",name+" · "+box.lo[i]+(box.hi[i]===box.lo[i]?"":" to "+box.hi[i]),"bkStep"));
   add(root,"small","This is one sufficient range. We extended each limit in turn. Other ranges may work too.");
   const rule=condition.fallback;
   const block=add(root,"div","","fgGood");
   add(block,"b","When to switch");
   add(block,"p","Try a plan of two steps or fewer first. If all fail, the sequence above is guaranteed here even if another long plan also works.");
   add(block,"p",names().map((name,i)=>name+" "+rule.box.lo[i]+(rule.box.hi[i]===rule.box.lo[i]?"":"–"+rule.box.hi[i])).join(" · "));
   add(block,"strong","This rule covers "+num(rule.size)+" of "+num(t.additional)+" extra cases.");
   add(block,"small","With the short plans, that covers "+num(BigInt(rule.size)+BigInt(t.ordinary))+" of "+num(t.total)+" combinations. Outside these limits check again.");
   if(evidence.length)add(root,"b","Try one change beyond a boundary");
   for(const e of evidence)btn(root,names()[e.axis]+" "+(e.dir===1?"+1":"−1"),()=>{
     show(C.checkCase(d,t.records,e.s),"Another plan becomes possible")
   })
 }
 function explainPair(root,p){
   const z=p.counts;
   for(const [k,tr] of [["A",p.a],["B",p.b]])add(root,"p",k+" · "+text(tr.word)+" · "+(tr.base.pass?"works at the start":"fails at the start"));
   add(root,"strong",num(z.total)+" combinations");
   for(const [key,label] of [["both","Both work"],["onlyA","Only A works"],["onlyB","Only B works"],["neither","Neither works"]])
     add(root,"div",label+" · "+num(z[key]),"bkStep");
   if(z.onlyA==="0"&&z.onlyB==="0")add(root,"p","Same pass and fail pattern here. Steps, cost or final amounts can still differ.");
   for(const side of ["A","B"]){
     const w=z["witness"+side];if(!w)continue;
     add(root,"b","Closest case for "+side+" alone · "+w.distance+" total units changed");
     changes(root,w.s);
     const loser=side==="A"?p.b:p.a;
     add(root,"small","The other plan fails · "+reasons[loser["at"+side].reason]);
     const detail=add(root,"details");add(detail,"summary","Check this case");
     add(detail,"pre",pretty({inputs:w.s,A:p.a["at"+side],B:p.b["at"+side]}))
   }
 }
 function split(){
   const root=clear("Split");
   add(root,"p",num(t.basePassing)+" plans worked at the start. They had "+num(t.probeGroups)+" patterns on the original checks. "+num(t.splitGroups)+" patterns split under these changes.");
   if(t.hidden){
     const {a,b}=t.hidden;
     add(root,"small","Both of these passed and failed exactly the same original checks. Here is where they differ.");
     explainPair(root,C.pair(d,t.records[a].word,t.records[b].word,r))
   }else add(root,"small","No pair that passed the original situation and matched on the earlier checks separated within this range.")
 }
 function invalidate(){clear("PairOutput");lastPair=null}
 function parse(value){
   const x=value.trim();if(x==="0")return [];
   if(!/^[1-8](?:[ ,]+[1-8]){0,5}$/.test(x))throw Error("Use 0 or one to six step numbers separated by spaces.");
   return x.split(/[ ,]+/).map(v=>{
     const i=map.indexOf(Number(v));if(i<0)throw Error("Step "+v+" is missing or excluded.");return i
   })
 }
 function pair(){
   invalidate();
   const root=$("PairOutput");
   try{
     const scope=$("Scope").value;
     lastPair=C.pair(d,parse($("A").value),parse($("B").value),scope==="fixed"?r:99,scope==="goals");
     explainPair(root,lastPair);
   }catch(e){add(root,"p",e.message,"dfErr")}
   jump(root)
 }
 function prepPair(){
   const steps=clear("Steps");
   raw.actions.forEach((a,i)=>add(steps,"small",i+1+". "+a.name+(a.off?" (excluded)":"")));
   const a=t.hidden?.a??t.start.selected,b=t.hidden?.b??t.rare?.selected;
   $("A").value=a==null?"0":wordInput(t.records[a].word);
   $("B").value=b==null?"0":wordInput(t.records[b].word);
   $("Scope").value="fixed";invalidate()
 }
 function load(){
   clear("Error");$("Body").hidden=true;lastPair=null;
   try{
     const i=select.value;
     raw=i==="mine"?current:window.DifferenceData.problems[+i];
     ({map,d}=window.FlowLoop.abstract(raw));r=Number($("Radius").value);
     ({report:t,condition}=C.analyze(d,r));
     for(const k of ["What","Why","When","Compare","Rules","StudyBox"])$(k).open=false;
     context();summary();scope();split();prepPair();
     $("Body").hidden=false
   }catch(e){add($("Error"),"p",e.message)}
 }
 function visibility(on){
   $("Panel").hidden=!on;$("Open").setAttribute("aria-expanded",String(on))
 }
 function open(data=null){
   if(data){
     if(!current)select.add(new Option("My current problem","mine"),0);
     current=data;select.value="mine";
   }
   visibility(true);load();requestAnimationFrame(()=>jump($("Panel")))
 }
 $("Open").onclick=()=>{if($("Panel").hidden)open();else visibility(false)};
 $("Close").onclick=()=>{visibility(false);jump($("Open"))};
 $("Mine").onclick=()=>mine();
 $("Source").onchange=$("Radius").onchange=load;
 $("Start").onclick=()=>show(t.start,"Original situation");
 $("Nearest").onclick=()=>show(t.closest,"Closest case needing more than two steps");
 $("Rare").onclick=()=>show(t.rare,"Fewest options when short plans fail");
 $("Pair").onclick=pair;
 $("Swap").onclick=()=>{const a=$("A"),b=$("B");[a.value,b.value]=[b.value,a.value];pair()};
 $("A").oninput=$("B").oninput=$("Scope").onchange=invalidate;
 $("Check").onclick=()=>{
   try{
     const v=Array.from($("Numbers").querySelectorAll("input"),(el,i)=>{
       if(!/^\d{1,2}$/.test(el.value)||+el.value>(d.cap[i]??60))throw Error("Use whole numbers within the displayed limits.");
       return +el.value
     });
     const s={limit:v.pop(),start:v,min:d.base.min.slice()};
     show(C.checkCase(d,t.records,s),"Your specific situation · separate test")
   }catch(e){$("InputError").textContent=e.message}
 };
 $("Save").onclick=()=>{
   const blob=new Blob([pretty({problem:raw,d,map,report:t,condition,shown,lastPair})],{type:"application/json"});
   const a=document.createElement("a");a.download="plan-changes.json";a.href=URL.createObjectURL(blob);
   document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 };
 const study=clear("Study"),rows=window.DifferenceData.study;
 add(study,"p","With each amount and budget changing by at most 1, three or four steps covered 100 extra cases out of 1,560. In 10 of those, only one sequence worked. All ten used the same step four times.");
 add(study,"small","Exploratory simulations. The first 16 problems are reused, the last six were designed to stress this test. Tap a result to reproduce it at one unit.");
 rows.forEach((x,i)=>btn(study,labels[i]+" · "+x.additional+" extra / "+x.total,()=>{
   select.value=String(i);$("Radius").value="1";open()
 }));
 return {open,hide:()=>visibility(false)}
}
window.DifferenceView={init}
})();
