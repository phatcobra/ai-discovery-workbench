;(()=>{
 "use strict";
 const record=window.transferEvidence,run=record.remote,spec=record.contract.spec;
 const $=id=>document.getElementById("tr"+id),text=(id,v)=>$(id).textContent=v;
 const main=run.results.slice(1),workshop=run.results[0],summary=run.summary;
 const names=["Our search","Greedy tree","Nearest match","One split","Fixed action"];
 const n=v=>v.toLocaleString("en-US"),pct=(x,d)=>(100*x/d).toFixed(2)+"%";
 const points=v=>(v>0?"+":"")+v.toFixed(2);
 const add=(root,tag,message="",cls="")=>{
   const el=document.createElement(tag);el.textContent=message;el.className=cls;root.append(el);return el
 };
 const success=(y,i)=>i>=0&&y[i]===true;
 const sum=(rows,key)=>names.map((_,j)=>rows.reduce((v,r)=>v+r[key][j],0));
 const label=(p,x)=>x.map((v,i)=>p.task.signals[i]+" "+v).join(" · ");
 function describe(p,row,k){
   const [x,y,a]=row;
   const ok=a.map(j=>success(y,j)),others=ok.slice(1);
   return {p,x,y,a,k,ok,only:ok[0]&&!others.some(Boolean),reverse:!ok[0]&&others.every(Boolean),
       novel:a[0]>=0&&!a.slice(1).includes(a[0]),hard:!y.some(Boolean)}
 }
 let cases=[],view=[],cursor=0;
 function detail(){
   const c=view[cursor];
   $("Decision").hidden=!c;
   $("Prev").disabled=cursor===0;$("Next").disabled=cursor>=view.length-1;
   if(!c){text("At","No matching decisions. Try another filter.");return}
   const {p,x,y,a,k,ok}=c,t=p.task;
   text("At",n(cursor+1)+" of "+n(view.length)+" · "+t.family+" · "+p.id+" / "+(k+1));
   text("Goal",t.goal);text("Facts",label(p,x));
   const root=$("Chosen");root.replaceChildren();
   names.forEach((name,j)=>{
     const line=add(root,"div","","trLine");
     add(line,"span",name);add(line,"strong",(ok[j]?"✓ ":"× ")+(t.actions[a[j]]||"Abstained"),ok[j]?"trHit":"trMiss")
   });
   const tree=p.models.search.tree;
   text("Tree",tree===null?"No wins in training":window.BranchEngine.format(t,tree));
   text("Trace",tree===null?"":window.BranchEngine.predict(t,tree,x.map(String)).trace.join(" → ")||"Use a fixed action.");
   text("Assume",t.description);
   text("Options",t.actions.map((name,j)=>name+(y[j]?" ✓":" ×")).join(" · "));
   text("Params",JSON.stringify(t.parameters,null,2));
   text("Dev",p.x.map((v,j)=>label(p,v)+"\n"+p.y[j].map((val,h)=>t.actions[h]+(val===null?" ?":val?" ✓":" ×")).join(" · ")).join("\n\n"))
 }
 function filter(kind=$("Kind").value,jump=false){
   $("Kind").value=kind;const comp=+$("Against").value;
   view=cases.filter(c=>kind==="all"||kind==="more"&&c.ok[0]&&!c.ok[comp]||
     kind==="less"&&!c.ok[0]&&c.ok[comp]||c[kind]===true);
   cursor=0;detail();
   if(jump)$("Example").scrollIntoView({block:"start"})
 }
 function render(){
   const family=$("Domain").value,idx=+$("Against").value;
   const problems=family==="all"?main:family==="Workshop"?[workshop]:main.filter(p=>p.task.family===family);
   cases=problems.flatMap(p=>p.rows.map((row,k)=>describe(p,row,k)));
   const counts=sum(problems,"scores"),total=cases.length;
   const root=$("Scores");root.replaceChildren();
   names.forEach((name,i)=>{
     const line=add(root,"div","","trLine");
     add(line,i===0?"strong":"span",name);
     add(line,"strong",n(counts[i])+" · "+pct(counts[i],total));
     add(add(root,"div","","trRail"),"span","",i===0?"trSearch":"").style.width=pct(counts[i],total);
   });
   text("Possible",n(total)+" situations · "+n(cases.filter(c=>c.hard).length)+" had no working action. All are included.");
   const dev=sum(problems,"dev"),denom=problems.reduce((a,b)=>a+b.x.length,0);
   text("Training","Success on the examples used to build the rules. "+names.map((name,i)=>name+" "+pct(dev[i],denom)).join(" · "));
   const more=cases.filter(c=>c.ok[0]&&!c.ok[idx]).length,less=cases.filter(c=>!c.ok[0]&&c.ok[idx]).length;
   text("Pair","Compared with "+names[idx].toLowerCase()+", our search won "+n(more)+", lost "+n(less)+" and tied "+n(total-more-less)+". Difference "+points(100*(more-less)/total)+" percentage points.");
   const band=summary.metrics[idx-1];
   text("Band",family==="all"?"Adjusted interval "+points(band.lower)+" to "+points(band.upper)+" points. "+(band.lower>0?"Favors our search.":band.upper<0?"Favors the comparison.":"Includes zero. No clear lead.")+" Across 120 problems the search won "+band.tasks[0]+", tied "+band.tasks[1]+" and lost "+band.tasks[2]+".":"Showing a single group. Uncertainty intervals apply to the full comparison only.");
   const different=cases.filter(c=>c.novel);
   text("OnlyCount",n(cases.filter(c=>c.only).length));text("ReverseCount",n(cases.filter(c=>c.reverse).length));
   text("Rare","The search chose differently from all four in "+n(different.length)+" situations. That choice worked "+n(different.filter(c=>c.ok[0]).length)+" times.");
   $("Kind").options[5].textContent="Search beat "+names[idx].toLowerCase();
   $("Kind").options[6].textContent="Search lost to "+names[idx].toLowerCase();
   filter()
 }
 $("Domain").add(new Option("All six families","all"));
 for(const name of [...spec.families,"Workshop"])$("Domain").add(new Option(name==="Workshop"?"Workshop · separate trial":name,name));
 names.slice(1).forEach((name,i)=>$("Against").add(new Option(name,String(i+1))));
 $("Domain").onchange=()=>{$("Kind").value="all";render()};$("Against").onchange=render;
 $("Prev").onclick=()=>{if(cursor>0){cursor--;detail()}};
 $("Next").onclick=()=>{if(cursor<view.length-1){cursor++;detail()}};
 $("Only").onclick=()=>filter("only",true);$("Reverse").onclick=()=>filter("reverse",true);
 $("Kind").onchange=()=>filter();
 $("Inspect").onclick=()=>{$("Domain").value="Workshop";$("Domain").onchange();$("Domain").scrollIntoView({block:"center"})};
 function kitchen(row){
   $("Domain").value="Meal production";$("Domain").onchange();
   cursor=view.findIndex(c=>c.p.id==="P024"&&c.k===row-1);detail();
   $("Example").scrollIntoView({block:"start"})
 }
 $("KitchenWin").onclick=()=>kitchen(1);$("KitchenLoss").onclick=()=>kitchen(10);
 const [us,greedy]=summary.counts;
 text("Answer","The search beat two simpler methods. No clear lead over the other two.");
 text("Intro","Our search succeeded "+n(us)+" times. The greedy tree succeeded "+n(greedy)+" times. The "+n(greedy-us)+"-case gap was too small to establish a reliable winner.");
 text("Size","120 new problems · "+n(summary.total)+" unseen situations · no AI judge");
 text("Workshop","The rule fit all four original examples. It then passed "+workshop.scores[0]+" of 96 other situations in a capacity simulation. The greedy tree passed "+workshop.scores[1]+". These are simulated outcomes under assumed limits.");
 text("Hashes","Protocol SHA-256\n"+record.protocol+"\n\nFitted strategies SHA-256\n"+run.lock+"\n\nResult SHA-256\n"+record.output+"\n\nLocked "+run.locked+"\nTest draw "+run.drawn);
 $("Export").onclick=()=>{
   const a=add(document.body,"a");
   a.download="transfer-results.json";a.href=URL.createObjectURL(new Blob([JSON.stringify(record)],{type:"application/json"}));
   a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 };
 $("Verify").onclick=()=>{
   try{
     const display=n(window.replayTransfer(record));
     text("Status","Rechecked "+display+" situations. All five choices, outcomes and scores matched.")
   }catch{ text("Status","Replay failed. Do not rely on this copy.") }
 };
 render()
})();
