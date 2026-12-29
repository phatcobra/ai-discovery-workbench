// Browser version of the original greedy baseline. Exact rational impurity comparisons.
;(()=>{
 "use strict";
 const node=typeof module==="object"&&module.exports;
 const learner=node?require("./selector.js"):window.PolicySelector;
 const engine=node?require("./branch-engine.js"):window.BranchEngine;
 function greedyTree(x,y){
   const choices=[0,1,2],ids=x.map((_,i)=>i);
   const votes=items=>choices.map(a=>items.reduce((s,i)=>s+Number(y[i][a]),0));
   const sq=v=>v.reduce((s,n)=>s+n*n,0),totals=votes(ids);
   const splits=new Map(),leaves=new Map([["",ids]]);
   for(let depth=0;depth<3;depth++){
     let best=null;
     for(const path of [...leaves.keys()].sort()){
       const items=leaves.get(path),base=votes(items),n=items.length;
       if(Math.max(...base)===n||!base.some(a=>a>0&&a<n))continue;
       for(let j=0;j<x[0].length;j++){
         const unique=[...new Set(items.map(i=>x[i][j]))].sort((a,b)=>a-b);
         for(let k=1;k<unique.length;k++){
           const cut=unique[k]+unique[k-1],a=[],b=[];
           for(const i of items)(2*x[i][j]<=cut?a:b).push(i);
           const u=votes(a),v=votes(b),l=a.length,r=b.length;
           const gain=Math.max(...u)+Math.max(...v)-Math.max(...base);
           const purity=(sq(u)*r+sq(v)*l)*n-sq(base)*l*r,den=n*l*r;
           const min=Math.min(l,r);
           if(!best||gain>best.gain||(gain===best.gain&&
             (purity*best.den>best.purity*den||purity*best.den===best.purity*den&&min>best.min))){
             best={gain,purity,den,min,path,a,b,j,cut}
           }
         }
       }
     }
     if(!best)break;
     const {path,a,b,j,cut}=best;
     leaves.delete(path);leaves.set(path+"0",a);leaves.set(path+"1",b);splits.set(path,[j,cut])
   }
   function build(path){
     if(splits.has(path))return [...splits.get(path),build(path+"0"),build(path+"1")];
     const v=votes(leaves.get(path));
     return choices.slice().sort((a,b)=>v[b]-v[a]||totals[b]-totals[a]||a-b)[0]
   }
   return build("")
 }
 function compare(x,y,v){
   const model=learner.fit({x,y});
   const task={goal:"Find a plan",signals:x[0].map((_,i)=>"S"+i),actions:["A","B","C"],
     cases:x.map((row,i)=>({name:String(i),values:row.map(String),outcomes:y[i].map(t=>t?"yes":"no")}))};
   const searchTree=engine.solve(task).kept[0]?.tree??null;
   const search=searchTree===null?-1:engine.predict(task,searchTree,v.map(String)).index;
   const greedy=greedyTree(x,y);
   let g=greedy;
   while(Array.isArray(g))g=g[2*v[g[0]]<=g[1]?2:3];
   return {g,search,searchTree,greedy,...learner.choose(model,v,g,search)}
 }
 if(node){module.exports={greedyTree,compare};return}
 const data=window.selectorEvidence,s=data.summary;
 const $=k=>document.getElementById("sel"+k),txt=(k,t)=>$(k).textContent=t;
 const n=x=>x.toLocaleString("en-US"),pct=(x,d)=>(x*100/d).toFixed(2)+"%";
 function add(root,tag,t="",cls=""){
   const el=document.createElement(tag);el.textContent=t;el.className=cls;root.append(el);return el
 }
 const names=["Ordinary tree","Search alone","Selector","Unrestricted"];
 const sw=s.switches;
 txt("Lead","The selector earned "+n(s.counts[2]-s.counts[0])+" more successes than the ordinary tree in "+n(s.total)+" simulated decisions.");
 txt("Impact","It switched "+n(sw.changed)+" times. "+sw.gained+" changes helped, "+sw.lost+" caused a failure and "+sw.tied+" tied.");
 $("Family").add(new Option("All six families","all"));
 for(const [i,row] of s.families.entries())$("Family").add(new Option(row.family,String(i)));
 function render(){
   const group=$("Family").value==="all"?s:s.families[+$("Family").value];
   $("Scores").replaceChildren();
   group.counts.forEach((v,j)=>{
     const line=add($("Scores"),"div","","selLine");
     add(line,"span",names[j]);add(line,"strong",n(v)+" · "+pct(v,group.total));
     const bar=add(add($("Scores"),"div","","selRail"),"span");
     bar.style.width=pct(v,group.total);if(j===2)bar.style.background="#006956"
   });
   txt("Denom",n(group.total)+" situations. The unrestricted method can make a third choice even when both trees agree.");
 }
 $("Family").onchange=render;render();
 txt("Rare","Across all families, it accepted "+s.rare.adopted+" unusual choices that none of four conventional policies made. "+s.rare.benefited+" improved on the ordinary tree and "+s.rare.hurt+" made things worse.");
 txt("Costs","Declining "+n(sw.declined)+" changes avoided "+sw.avoidedLosses+" losses but missed "+sw.missedGains+" possible gains.");
 txt("Limits","The selector trailed the ordinary tree in "+s.families.filter(r=>r.counts[2]<r.counts[0]).map(r=>r.family).join(" and ")+". It can reject a useful exception or accept a costly one.");
 for(const c of s.comparisons)add($("Intervals"),"p",names[s.arms.indexOf(c.a)]+" vs "+names[s.arms.indexOf(c.b)].toLowerCase()+" · "+c.delta.toFixed(2)+" points ("+c.lower.toFixed(2)+" to "+c.upper.toFixed(2)+")");
 txt("Proof","Protocol\n"+data.protocol+"\nFrozen strategies\n"+data.lock+"\nFrozen choices\n"+data.decisionHash);
 const inputs=[],opts=[];
 function field(root,label,id){
   const box=add(root,"label"),span=add(box,"span",label);
   const el=add(box,"input");el.id="sel"+id;el.maxLength=55;return el
 }
 $("Fields").className="selGrid";$("Actions").className="selGrid";
 for(let i=0;i<2;i++)inputs.push(field($("Fields"),"Measurement "+(i+1),"Field"+i));
 inputs.push($("Third"));
 for(let i=0;i<3;i++)opts.push(field($("Actions"),"Option "+(i+1),"Act"+i));
 const example={signals:["People","Coaches",""],actions:["One group","Parallel groups","Two sessions"],
   x:[[4,1],[8,1],[16,1],[18,2],[12,3],[24,3],[6,3],[24,1]],
   y:["YNY","YNY","NNY","NYY","NYN","NYN","YYN","NNN"],query:[14,2]};
 let serial=0,dirty=false;
 function numbers(root,id,values){
   const set=add(root,"div","","selGrid");
   for(let i=0;i<3;i++){
     const el=field(set,"Measurement "+(i+1),id+"x"+i);el.inputMode="decimal";el.removeAttribute("maxlength");
     el.value=values?.[i]??"";el.dataset.signal=i;
   }
 }
 function row(values=[],result=""){
   const id="Obs"+(++serial),r=add($("Rows"),"details");r.open=!values.length;
   add(r,"summary","Past situation");
   numbers(r,id,values);
   const group=add(r,"div","","selGrid");
   for(let i=0;i<3;i++){
     const box=add(group,"label");add(box,"span","Option "+(i+1));
     const el=add(box,"select");el.id="sel"+id+"y"+i;el.dataset.choice=i;
     for(const [code,t] of [["","Unknown"],["Y","Worked"],["N","Failed"]])el.add(new Option(t,code));
     el.value=result[i]||""
   }
   add(r,"button","Remove situation").onclick=()=>{r.remove();invalidate();refresh()}
 }
 const width=()=>$("Third").value.trim()?3:2;
 function refresh(){
   for(const el of $("Own").querySelectorAll("[data-signal]")){
     const i=+el.dataset.signal;el.parentElement.hidden=i>=width();
     el.previousElementSibling.textContent=inputs[i].value.trim()||"Measurement "+(i+1)
   }
   for(const el of $("Own").querySelectorAll("[data-choice]")){
     const i=+el.dataset.choice;el.previousElementSibling.textContent=opts[i].value.trim()||"Option "+(i+1)
   }
   const rows=[...$("Rows").children];
   rows.forEach((r,i)=>{
     const vals=[...r.querySelectorAll("input")].slice(0,width()).map(el=>el.value||"?");
     r.querySelector("summary").textContent=(i+1)+" · "+vals.join(" / ")+" · "+[...r.querySelectorAll("select")].map(el=>el.value==="Y"?"✓":el.value==="N"?"×":"?").join(" ");
     r.querySelector("button").disabled=rows.length<=2
   });
   $("Add").disabled=rows.length>=32
 }
 function invalidate(){dirty=true;$("Output").hidden=true;$("Error").hidden=true}
 function load(demo=false){
   if(dirty&&!confirm("Replace the observations in this tab?"))return;
   const q=demo?example:{x:[[],[]],y:[],query:[],signals:[],actions:[]};serial=0;
   opts.forEach((el,j)=>el.value=q.actions[j]||"");inputs.forEach((el,j)=>el.value=q.signals[j]||"");
   $("Rows").replaceChildren();$("New").replaceChildren();
   q.x.forEach((v,i)=>row(v,q.y[i]));numbers($("New"),"New",q.query);
   txt("Source",(demo?"Illustrative practice values. Replace them to use your own observations. ":"")+"Entries stay in this tab. Refreshing or closing removes them.");
   invalidate();dirty=false;refresh()
 }
 function required(list){
   const words=list.map(e=>e.value.trim());
   if(words.some(t=>!t)||new Set(words.map(t=>t.toLowerCase())).size!==words.length)throw Error("Enter distinct names for each measurement and option.");
   return words
 }
 function collect(root){
   return [...root.querySelectorAll("input")].slice(0,width()).map(el=>{
     if(!/^-?\d+$/.test(el.value.trim())||Math.abs(Number(el.value))>1e9)throw Error("Supply all measurements as whole numbers up to one billion in magnitude.");
     return Number(el.value)
   })
 }
 function run(){
   $("Error").hidden=true;const out=$("Output");out.hidden=true;
   try{
     const signals=required(inputs.slice(0,width())),actions=required(opts);
     const x=[],y=[];
     for(const r of $("Rows").children){
       try{
         x.push(collect(r));y.push([...r.querySelectorAll("select")].map(el=>{
           if(!el.value)throw Error("An unknown outcome remains. Use only fully observed rows.");
           return el.value==="Y"
         }))
       }catch(err){r.open=true;throw err}
     }
     const v=collect($("New"));
     const answer=compare(x,y,v);
     out.replaceChildren();out.className="selBox";out.hidden=false;
     const name=i=>actions[i]||"No search plan";
     add(out,"strong",y.some(r=>r.some(Boolean))?"Selector choice · "+name(answer.selector):"No option has worked. No supported recommendation.");
     add(out,"p","Ordinary tree · "+name(answer.g)+"\nSearch · "+name(answer.search)+"\nUnrestricted · "+name(answer.ensemble)).style.whiteSpace="pre-line";
     add(out,"p","Reason · "+answer.reason+".");
     if(answer.search!==answer.g&&answer.margin!==null){
       add(out,"p",answer.direct+" previous situations favored the search’s proposed option over the ordinary option. Median score difference · "+answer.margin.toFixed(3)+".")
     }
     add(out,"small","This is a prediction. Check the actual outcome before treating it as evidence.");
     const info=add(out,"details");add(info,"summary","Read the rules");
     add(info,"p","The selector switches only within observed ranges, with at least one previous direct advantage and support of 0.05 or more in two of three fitted comparisons. Scores are estimates, not probabilities.");
     const midpoint=t=>Array.isArray(t)?[t[0],String(t[1]/2),midpoint(t[2]),midpoint(t[3])]:t;
     const format=t=>engine.format({signals,actions},t);
     add(info,"pre","Ordinary tree\n"+format(midpoint(answer.greedy))+"\n\nSearch\n"+(answer.searchTree===null?"No working example":format(answer.searchTree)));
     out.scrollIntoView({block:"start"})
   }catch(e){txt("Error",e.message);$("Error").hidden=false;$("Error").scrollIntoView({block:"start"})}
 }
 $("Own").addEventListener("input",()=>{invalidate();refresh()});
 $("Example").onclick=()=>load(true);$("Clear").onclick=()=>load(false);
 $("Jump").onclick=()=>$("Own").scrollIntoView({block:"start"});
 $("Run").onclick=run;$("Add").onclick=()=>{row();invalidate();refresh();$("Rows").lastElementChild.scrollIntoView({block:"center"})};
 load();
})();
