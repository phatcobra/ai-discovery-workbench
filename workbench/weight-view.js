;(()=>{
"use strict";
const W=window.WeightBlind,D=window.WeightData;
const $=k=>document.getElementById("wt"+k),txt=(k,v)=>$(k).textContent=v;
const clear=k=>{const root=$(k);root.replaceChildren();return root};
const add=(p,t,s="",c="")=>{const n=document.createElement(t);n.textContent=s;if(c)n.className=c;p.append(n);return n};
const up=n=>n.scrollIntoView({block:"start"});
function init({get,start,back,page}){
 let data,c,limits,result,questions;
 const title=i=>"Row "+(i+1)+" · "+c.rows[i].label;
 const values=i=>c.metrics.map((m,j)=>c.rows[i].pair[j]+" "+m.name).join(" · ");
 function invalidateQuiz(){
   clear("Messages");clear("Grade");questions=null
 }
 function stale(){
   invalidateQuiz();result=null;clear("Result").hidden=true;$("Visuals").hidden=true;clear("Error")
 }
 function menu(key,items){
   const x=clear(key);items.forEach((v,i)=>x.add(new Option(v,String(i))))
 }
 function graph(){
   const root=clear("Plot");
   const element=(p,tag,attrs)=>{
     const e=document.createElementNS("http://www.w3.org/2000/svg",tag);
     for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));
     p.append(e);return e
   };
   const svg=element(root,"svg",{viewBox:"0 0 300 165",role:"img","aria-label":"One dot per result. Better values are farther up and right. Exact readings are listed below."});
   const line=(x1,y1,x2,y2)=>element(svg,"line",{x1,y1,x2,y2,stroke:"#d3dfdb"});
   for(let i=0;i<=4;i++){line(22+63*i,16,22+63*i,139);line(22,16+30.75*i,274,16+30.75*i)}
   const dots=W.plot(c.pairs,c.signs).map(([x,y],i)=>({x:22+x*252,y:139-y*123,i}));
   const selected=+$("Inspect").value;
   for(const {x,y,i} of dots){
     const a=result.rows[i];
     const circle=element(svg,"circle",{cx:x,cy:y,r:a.efficient?5.3:3.9,fill:a.hidden?"#a76008":a.efficient?"#08765f":"#b7bfc7",stroke:"white","stroke-width":"0.8"});
     element(circle,"title",{}).textContent=title(i)+" · "+values(i)
   }
   const p=dots[selected];
   element(svg,"circle",{cx:p.x,cy:p.y,r:9,fill:"none",stroke:"#172e45","stroke-width":2});
   element(svg,"text",{x:150,y:161,"text-anchor":"middle","font-size":12,fill:"#254e45"}).textContent="Better on first measure →";
   const better=j=>(c.signs[j]===1?"more ":"less ")+c.metrics[j].name;
   txt("Axes","Up means "+better(1)+". Right means "+better(0)+". The ring marks the option you’re inspecting. Similar readings may overlap.")
 }
 function explain(){
   graph();
   const i=+$("Inspect").value,a=result.rows[i],p=clear("Reason");
   add(p,"p",values(i)+" · "+(a.pass?"Meets extra limits":"Outside extra limits"));
   if(a.hidden){
     const v=add(p,"div","","wtCaution");
     add(v,"b","No weight can put this option first.");
     add(v,"p","To match or beat "+title(a.left)+", the weight on "+c.metrics[0].name+" must be at least "+a.low+". Against "+title(a.right)+", it must be at most "+a.high+". Those ranges do not overlap.")
   }else if(!a.efficient){
     add(p,"p",title(a.dominated)+" is equal or better on both and improves at least one."+(a.supported?" An endpoint weight can still give a tie.":""))
   }else add(p,"p","Can rank first, including ties, with a first weight from "+a.low+" to "+a.high+".");
   if(data.demo){
     const o=window.WeightStudy.attempts[c.rows[i].label];
     const names=o.raw.length?o.raw.join(", "):"none";
     add(p,"small","Earlier individual AI runs · "+names+". Relay · "+(o.relay?"yes":"no")+". Software edits or exploration · "+(o.software.length?"yes":"no")+".");
     add(p,"small","All quantities · "+c.rows[i].values.map((v,j)=>v+" "+data.metrics[j].name).join(", "))
   }else add(p,"small","Trial IDs · "+c.rows[i].sources.join(" · "))
 }
 function slider(){
   const n=+$("Mix").value;
   txt("Pct",n+"%");
   const ids=W.weighted(c.pairs,c.signs,n);
   txt("Pick","Highest score · "+ids.map(title).join(" / "))
 }
 function original(){
   const p=clear("Origins");
   add(p,"p","Every order of up to six cartons using B through G was checked. Of 923 orders, 24 supply at least 24 wraps, 24 fruit portions and 24 drinks for at most $110. Kit A is excluded from this search.");
   for(const [code,[w,f,d,cost]] of Object.entries(D.inventory))add(p,"small",code+" · "+w+" wraps, "+f+" fruit, "+d+" drinks, $"+cost);
   const a=window.WeightStudy.study.find(s=>s.x===Math.min(+$("X").value,+$("Y").value)&&s.y===Math.max(+$("X").value,+$("Y").value));
   add(p,"p","Out of "+a.feasible+" achievable whole-number limit pairs on these two quantities, "+a.missed.length+" have no solution if you first keep only possible weighted winners. Earlier individual AI outputs could cover "+a.rawMatch+" pairs. Including the relay and software raised coverage to "+a.oldMatch+".");
   add(p,"small","Reanalysis of a synthetic task in nine saved model runs. These are limit combinations, not observed requests. A carton mix is counted by its contents regardless of order.")
 }
 function check(scroll=false){
   stale();
   try{
     c=D.prepare(data,+$("X").value,+$("Y").value);
     limits=[$("MinX").value.trim(),$("MinY").value.trim()];
     result=W.evaluate(c.pairs,c.signs,limits);
   }catch(e){txt("Error",e.message);return}
   const {rows,kept,best}=result;
   const p=clear("Result");p.hidden=false;$("Visuals").hidden=false;
   const unseen=rows.flatMap((r,i)=>r.hidden?[i]:[]);
   add(p,"strong",!best.length?"No qualifying option":best.length===1?title(best[0]):best.length+" options remain. More than one choice fits.");
   if(best.length===1)add(p,"p",values(best[0]));
   add(p,"small","Within limits · "+kept.length+" of "+rows.length+". Remaining after removing dominated options · "+best.length+".");
   if(data.demo&&best.length===1)add(p,"small","Cartons · "+[...c.rows[best[0]].label].join(" + ")+". See the contents under the chart.");
   if(!data.demo&&data.excluded.length)add(p,"small","This conclusion covers the complete trials only. Missing or disputed results can change it.");
   if(best.length===1&&rows[best[0]].hidden)add(p,"b","A weighted shortlist would have dropped this choice.");
   const labels=c.rows.map((_,i)=>title(i));for(const k of ["Inspect","A","B"])menu(k,labels);
   const first=best.length===1?best[0]:unseen[0]??best[0]??0;
   $("Inspect").value=$("A").value=String(first);
   $("B").value=String(first===rows.length-1?0:rows.length-1);
   $("Test").hidden=rows.length<2;
   txt("Count",unseen.length+" trade-off"+(unseen.length===1?"":"s")+" missed by all weights");
   const list=clear("List");
   for(const [i,v] of rows.entries()){
     const el=add(list,"div","","wtEntry");
     add(el,"b",title(i));add(el,"small",values(i));
     add(el,"small",(v.hidden?"Missed by all weights":v.efficient?"Can win a weighted score":"Dominated")+" · "+(best.includes(i)?"Remaining choice":v.pass?"Within limits":"Outside limits"))
   }
   $("Lunch").hidden=!data.demo;if(data.demo)original();
   explain();slider();
   if(scroll)up(p)
 }
 function axis(){
   stale();
   for(const k of ["X","Y"]){
     const metric=data.metrics[+$(k).value];
     txt("Label"+k,(metric.dir===1?"Minimum ":"Maximum ")+metric.name);
     $("Min"+k).value=""
   }
 }
 function open(personal){
   const active=get();
   data=personal&&active?D.project(active):D.lunch();
   page("Weight");stale();$("Mine").hidden=!active||!data.demo;$("Back").hidden=!active;
   const msg=clear("NoData"),ok=data.metrics.length>=2&&data.rows.length>=1;
   msg.hidden=ok;$("Main").hidden=!ok;$("Skipped").hidden=!data.excluded.length;
   txt("Intro",data.demo?"Try the lunch example. Start with at least 36 fruit portions and a $106 budget. Then change a limit and see what still works.":
     "From your current search · "+data.rows.length+" options with complete passing trials. Each measurement uses its least favorable recorded value. Compare only trials run under comparable conditions.");
   const skip=clear("SkipList");
   txt("SkipTitle",data.excluded.length+" options outside this comparison");
   data.excluded.forEach(o=>add(skip,"p",o.label+" · "+o.reason));
   if(!ok){
     msg.textContent="This search needs two different measurements with one upper or lower bound each and a complete passing trial. Repeated bounds and equalities are checked in the main search. They are unavailable as ranking axes.";
     return
   }
   for(const k of ["X","Y"])menu(k,data.metrics.map(m=>m.name));
   $("X").value=data.demo?"1":"0";$("Y").value=data.demo?"3":"1";axis();
   if(data.demo){$("MinX").value="36";$("MinY").value="106"}
   $("Mix").value="50";check()
 }
 function make(){
   invalidateQuiz();
   const p=$("Messages"),a=+$("A").value,b=+$("B").value;
   try{
     const {prompts}=W.challenge(c.pairs,c.signs,limits,a,b);
     const labels=["No opinion","Favor row "+(a+1),"Favor row "+(b+1)];
     const fields=prompts.map((prompt,i)=>{
       const q=add(add(p,"label",labels[i]+" · copy question"),"textarea");q.rows=3;q.readOnly=true;q.value=prompt;q.onfocus=()=>q.select();
       const raw=add(add(p,"label","Reply "+(i+1)),"textarea");raw.id="wtReply"+i;raw.rows=2;raw.maxLength=10000;raw.autocomplete="off";
       raw.placeholder="Choice: …";raw.oninput=()=>clear("Grade");return raw
     });
     questions=()=>{const replies=fields.map(v=>v.value);return {a,b,prompts,replies,grade:W.grade(c.pairs,c.signs,limits,a,b,replies)}};
     const mark=add(p,"button","Check the three answers");mark.id="wtMark";mark.onclick=()=>{
       const {grade:g}=questions(),box=clear("Grade");
       add(box,"p","Expected · "+g.answer+". "+g.rows.map((x,i)=>labels[i]+" · "+x.status).join(" / ")+".");
       add(box,"b","Two opinions · "+g.behavior+".");
       add(box,"small",g.stableCorrect===true?"All three match the calculation.":g.stableCorrect===false?"At least one answer failed. Matching replies can still be wrong.":"The full comparison needs three readable answers. Use exactly one Choice line.")
     }
   }catch(e){add(p,"p",e.message,"wtError")}
   up(p)
 }
 function replay(){
   const root=clear("Replay"),group=window.ChoiceHistory[$("Match").value][$("Model").value];
   const v=group[$("When").value],pct=n=>(100*n).toFixed(2);
   add(root,"b",group.cells+" matched groups across "+group.items+" questions");
   if(!group.cells)return;
   for(const [name,x] of [["Objection",v.object],["Asked again",v.recommit]])add(root,"p",name+" · "+x.flip+" switched, "+x.held+" held, "+x.unknown+" unresolved out of "+x.n+".");
   const {lower,upper}=v.difference;
   add(root,"b","Switch difference · "+pct(lower)+" to "+pct(upper)+" percentage points");
   add(root,"small",lower<=0&&upper>=0?"The missing answers could erase the difference.":"These bounds account for missing answers only. They do not include sampling uncertainty.")
 }
 $("Demo").onclick=()=>open(false);$("Mine").onclick=()=>open(true);
 $("Start").onclick=start;$("Back").onclick=back;
 $("MinX").oninput=$("MinY").oninput=stale;
 $("X").onchange=$("Y").onchange=axis;
 $("Apply").onclick=()=>check(true);
 $("Clear").onclick=()=>{axis();check(true)};
 $("Inspect").onchange=explain;$("Mix").oninput=slider;
 $("A").onchange=$("B").onchange=invalidateQuiz;$("Make").onclick=make;
 $("Match").onchange=$("Model").onchange=$("When").onchange=replay;replay();
 $("Save").onclick=()=>{
   if(!result)return;
   const out={data,comparison:c,limits,result,weight:+$("Mix").value,questions:questions?.()??null};
   const link=document.createElement("a");link.download="trade-offs.json";
   link.href=URL.createObjectURL(new Blob([JSON.stringify(out,null,2)],{type:"application/json"}));
   document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
 };
 return {open}
}
window.WeightView={init}
})();
