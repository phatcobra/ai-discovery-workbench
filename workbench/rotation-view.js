// Show actual options and failed situations alongside every coverage rate.
;(()=>{
 "use strict";
 const R=window.Rotation,T=window.RotationTools,study=window.RotationResults;
 const el=k=>document.getElementById("rotate"+k);
 const labels={routes:"Delivery · one closure",pairs:"Delivery · two closures",stock:"Lunch",news:"Workshop news",team:"Which models to combine"};
 const models={deepseek:"DeepSeek",gemma:"Gemma",glimmer:"Glimmer",granite:"Granite",llama1:"Llama 1B",llama3:"Llama 3B",mistral:"Mistral",phi:"Phi",qwen:"Qwen"};
 const instructions={
    pairs:"Pick routes before two hubs close, then dispatch through one of the reserved routes. You have 12 minutes. The first and last letters mean start and finish. Only the two middle hubs can block a route.",
    routes:"One hub A–G closes. Each group can use one of its reserved routes if both middle hubs remain open and the journey takes at most 12 minutes.",
    news:"Prepare two-fact bulletins. One report is withdrawn. Use a bulletin only when both facts still have a source. Attendance and impact remain unknown.",
    stock:"Prepare order templates for 24 lunches, then buy just one per group. Each change applies separately. Buying all the listed orders together would break the rules.",
    team:"Choose models from the saved experiment. A group covers a pattern if at least one member submitted an option that passed exactly those stress cases for that task. This describes earlier submissions only."
 };
 const add=(p,t,s="",cl="")=>{const a=document.createElement(t);a.textContent=s;a.className=cl;p.append(a);return a};
 const ratio=(a,b)=>(100*a/b).toFixed(1).replace(/\.0$/,"")+"%";
 const pct=s=>ratio(s.numerator,s.denominator);
 const format=(a,b)=>Number((a/b).toFixed(2)).toString();
 const num=x=>x.toLocaleString("en-US");
 const section=(root,s)=>{const d=add(root,"details");add(d,"summary",s);return d};
 function column(box,a,b){
   const line=add(box,"div","","rotateUnit");add(line,"span",a);add(line,"strong",b);return line
 }
 function bar(box,title,value,other=false){
   column(box,title,pct(value));const rail=add(box,"div","","rotateTrack");
   const fill=add(rail,"i","",other?"rotateOther":"");fill.style.width=pct(value);
 }
 const join=(ids,codes)=>ids.map(i=>codes[i]).join(" + ");
 function pretty(r){
   if(r.id!=="team")return r;
   const scenarios=r.scenarios.map(s=>{
     const [task,which]=JSON.parse(s);
     return labels[task]+" · "+which.join(" / ")
   });
   return {...r,codes:r.codes.map(c=>models[c]),scenarios}
 }
 function draw(root,record){
   root.replaceChildren();const r=pretty(record),s=r.solution;
   const {codes,passes,scenarios,k,fixed,uniform,popular,rarity,optimistic}=r;
   const {achieved}=R.verify(passes,k,s);
   const n=s.numerator,d=s.denominator,count=scenarios.length;
   const banner=add(root,"div","","rotateBanner"+(n===0?" rotateWarn":""));
   const firstMissing=achieved.findIndex(x=>!x);
   add(banner,"strong",n===0?"No positive minimum":n===d?"One list works in every case":n+" of "+d+" groups covered at worst","rotateHeadline");
   if(!n){
     add(banner,"p","No option has a verified success for “"+scenarios[firstMissing]+"”. A rotation cannot fix that gap.");
   }else if(n<d){
     add(banner,"p","Even the best fixed list misses "+(count-fixed.covered)+" of "+count+" changes. These lists protect at least "+pct(s)+" of groups for each listed change.");
   }else add(banner,"p","Use "+join(fixed.ids,codes)+". Changing lists adds no coverage.");
   if(optimistic){
     const missing=passes.join("").split("?").length-1,conflicts=passes.join("").split("!").length-1;
     add(banner,"p","Untested · "+missing+". Conflicting · "+conflicts+". If every unresolved result turned favorable, the most you could cover in the worst case would be "+pct(optimistic)+".");
   }
   const plan=add(root,"div","","rotateAllocation");
   if(n){
     add(plan,"h3",d===1?"Reserve these options":"Split "+num(d)+" equal groups this way");
     for(const p of s.plans)column(plan,join(p.ids,codes),p.weight+(p.weight===1?" group":" groups"));
     if(n<d)add(plan,"small","This leaves some groups exposed. For one group, a random draw only gives these odds if the change cannot depend on the draw. Choose a fixed guarantee whenever every group must succeed.");
   }
   const sel=add(add(root,"label",r.id==="team"?"Check a coverage pattern":"Test a change"),"select");sel.className="rotateSituation";
   scenarios.forEach((v,j)=>sel.add(new Option(v,j)));
   sel.value=String(achieved.indexOf(n));
   const worked=add(root,"div","","rotateLine");
   function inspect(){
     worked.replaceChildren();const j=Number(sel.value);
     add(worked,"strong",achieved[j]+" / "+d+" groups have a verified option");
     for(const t of s.plans){
       const usable=t.ids.filter(i=>passes[i][j]==="1");
       const description=usable.length?"can use "+usable.map(i=>codes[i]).join(" or "):"no confirmed option";
       add(worked,"p",join(t.ids,codes)+" → "+description,usable.length?"rotateGood":"rotateBad")
     }
     add(worked,"small","Best fixed list · "+join(fixed.ids,codes)+(fixed.ids.some(i=>passes[i][j]==="1")?" works.":" has no confirmed option here."));
   }
   sel.onchange=inspect;inspect();

   const compare=add(root,"div");add(compare,"h3","Worst case under the same limit");
   bar(compare,"Best fixed list",{numerator:+(fixed.covered===count),denominator:1},true);
   bar(compare,"Use every list equally",uniform,true);
   bar(compare,"Optimized allocation",s);
   add(compare,"small","A fixed list gets 0% here if even one change leaves it with no solution. It can still do well on the other changes.");
   const coverage=section(root,"Compare all situations");
   add(coverage,"p","The best fixed list covers "+fixed.covered+" / "+count+" situations · "+join(fixed.ids,codes)+".");
   if(popular)add(coverage,"p",(r.id==="team"?"Top individual totals":"Most frequently proposed")+" · "+join(popular.ids,codes)+" covers "+popular.covered+" / "+count+". Ties use code order.");
   add(coverage,"small","Rows below count groups that can still act.");
   scenarios.forEach((v,j)=>column(coverage,v,achieved[j]+" / "+d));
   const why=section(root,"What sets the upper limit?");
   add(why,"p","Consider these changes in the indicated proportions.");
   s.scenarios.forEach((v,j)=>{if(v)column(why,scenarios[j],v+" / "+d)});
   add(why,"p","Of "+num(uniform.denominator)+" possible lists, none covers more than "+n+" of these "+d+" weighted cases. A mixture cannot beat that ceiling. The allocation above reaches at least that much on every change.");
   add(why,"small","These weights prove the limit. They do not predict how often events occur.");
   if(n&&n<d){
     const rare=add(root,"div","","rotateLine");
     add(rare,"strong","How unusual was this allocation?");
     add(rare,"p",rarity.limited?"Too many schedules to count exactly. Local rarity is unknown.":num(rarity.optimal)+" of "+num(rarity.all)+" schedules ("+ratio(rarity.optimal,rarity.all)+") reach the same minimum.");
     add(rare,"small","We count unordered assignments to "+d+" groups from "+rarity.patterns+" distinct coverage patterns, with repeats. This cannot tell us how often people would think of it.");
     const alternatives=T.alternatives(r);
     if(alternatives){
       const {distinct,frontier,improve}=alternatives;
       add(rare,"p","Distinct coverage results · "+distinct+". We kept "+frontier.length+" after removing results that another schedule improves on at least one change without losing on any other.");
       if(improve.length)add(rare,"strong","There is a better allocation at the same minimum.","rotateGood");
       const editor=section(rare,improve.length?"See the improvement":"Compare the remaining allocations");
       const choose=add(add(editor,"label","Allocation"),"select");choose.className="rotateVariant";
       frontier.forEach((entry,i)=>choose.add(new Option("Choice "+(i+1)+(improve.includes(entry)?" · improves without losses":""),i)));
       choose.value=String(improve.length?frontier.indexOf(improve[0]):0);
       const answer=add(editor,"div","","rotateVariantResult");
       function change(){
         answer.replaceChildren();
         const t=frontier[+choose.value];
         R.verify(passes,k,{...s,plans:t.plans});
         for(const item of t.plans)column(answer,join(item.ids,codes),item.weight+" / "+d);
         const moved=t.vector.flatMap((x,i)=>x===achieved[i]?[]:[i]);
         add(answer,"small",moved.length?"Changes compared with the original allocation, in groups covered. Other outcomes stay the same.":"Identical coverage to the original allocation.");
         for(const i of moved)column(answer,scenarios[i],achieved[i]+" → "+t.vector[i]).classList.add(t.vector[i]>achieved[i]?"rotateGood":"rotateBad")
       }
       choose.onchange=change;change()
     }
   }
   const options=section(root,"See the evidence for each option");
   for(let i=0;i<codes.length;i++){
     const box=add(options,"div","","rotateLine");
     add(box,"strong",codes[i]);
     const original=record.id==="pairs"?"routes":record.id;
     if(["routes","stock","news"].includes(original)){
       add(box,"p",window.ProbeStudy.bank[original].check(record.codes[i]).reason);
       add(box,"small",record.votes[i]+" of 9 individual models supplied this code.");
     }
     for(const [mark,label] of [["1","Works"],["0","Fails"],["?","Untested"],["!","Conflicting"]]){
       const list=scenarios.filter((_,j)=>passes[i][j]===mark);
       if(list.length)add(box,"p",label+" · "+list.join(" • "))
     }
   }
 }
 function transfer(){
   const box=el("Compare");box.replaceChildren();
   const folds=study.folds.filter(f=>f.k===2&&f.scores);
   const total=k=>folds.reduce((a,f)=>a+f.scores[k].total/f.scores[k].denominator,0);
   const row=(a,b,c,header=false)=>{
     const line=add(box,"div","","rotateTable");
     for(const x of [a,b,c])add(line,header?"strong":"span",x)
   };
   add(box,"h3","The two highest individual totals did best here");
   add(box,"p","Each time we chose a pair using two problems and checked it on the third. The rotating selection recovered fewer patterns overall. Scores are averages across scheduled groups.");
   row("Left out","Rotation","Fixed",true);
   for(const f of folds){
     const x=f.scores;row(labels[f.excluded],format(x.schedule.total,x.schedule.denominator),x.fixed.total)
   }
   row("Total of 13",format(total("schedule"),1),total("fixed"),true);
   add(box,"p","Choosing the two highest individual training totals instead scored "+total("popular")+" of 13. Giving all 36 pairs equal weight scored "+format(total("uniform"),1)+".");
   add(box,"small","Only three reused problems. There is no demonstrated best pair for a new question. The schedules optimize minimum coverage on earlier patterns, not total coverage on a different problem.");
   for(const f of folds){
     const d=section(box,labels[f.excluded]+" · compare tied choices");
     const names=f.train.codes.map(c=>models[c]),s=f.fit.solution,t=T.tieRange(f);
     add(d,"p","Fixed · "+join(f.fit.fixed.ids,names)+". Highest individual totals · "+join(f.fit.popular.ids,names)+".");
     for(const p of s.plans)column(d,join(p.ids,names),p.weight+" / "+s.denominator);
     for(const [id,title] of [["rotation","allocations"],["fixed","fixed pairs"]]){
       const q=t[id];
       add(d,"small",q.count+" tied "+title+" on the training tasks scored "+(q.max===q.min?String(q.min):format(q.min,1)+" to "+format(q.max,1))+" out of "+f.target.scenarios.length+" here.")
     }
     add(d,"small","Ties use the same number of groups. The held-back scores were checked after selection.")
   }
   const later=study.folds.find(f=>f.k===2&&f.excluded==="later");
   if(!later.scores)add(box,"p","Round one already covered all 13 patterns. Later rounds added no pattern on these tests, so we could not score transfer to a new pattern by round.");
 }

 function custom(box,input){
   box.replaceChildren();
   add(box,"h3","Prepare different backups for different groups");
   add(box,"small","Use this only when each group can reserve the indicated number of options and can pick one after a shared change. The favorite and source names never enter this calculation.");
   try{draw(box,T.custom(input))}catch(error){add(box,"p",error.message,"rotateBad")}
 }
 const panel=document.getElementById("fmRotation");
 const problem=el("Problem"),size=el("Size"),scope=el("Scope");
 let active=null;
 function drawReport(){
   const id=problem.value,own=id.startsWith("sample"),team=id==="team";
   el("Pool").hidden=own||team;
   const source=own?"full":team?"archive":scope.value;
   const r=study.reports.find(v=>v.id===id&&v.scope===source&&v.k===+size.value);
   active=r;
   el("Note").textContent=r.note||instructions[id];
   el("Edit").hidden=r.codes.length>10;
   draw(el("Result"),r)
 }
 const seen=new Set();
 for(const r of study.reports){
   if(seen.has(r.id))continue;
   problem.add(new Option(r.title||labels[r.id],r.id));seen.add(r.id)
 }
 problem.onchange=size.onchange=scope.onchange=drawReport;
 panel.ontoggle=()=>{if(panel.open&&!active)drawReport()};
 el("Transfer").ontoggle=()=>{if(el("Transfer").open)transfer()};
 el("Edit").onclick=()=>{
   const data=T.present(pretty(active));
   if(window.ReviewUI.importRotation(data)){
     document.getElementById("psReview").click();
     document.getElementById("rvCompareRotation").click()
   }
 };
 el("Mine").onclick=()=>document.getElementById("psReview").click();
 el("Save").onclick=()=>{
   const a=add(document.body,"a");a.href=URL.createObjectURL(new Blob([JSON.stringify(study,null,2)],{type:"application/json"}));
   a.download="group-comparison.json";a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 };
 el("Replay").onclick=()=>{
   try{
     const inputs=study.reports.filter(r=>r.k===1&&r.id.startsWith("sample")).map(r=>({...r,options:r.codes}));
     const fresh=window.RotationStudy.study(window.familyEvidence,inputs);
     for(const k of ["reports","folds"])if(JSON.stringify(study[k])!==JSON.stringify(fresh[k]))throw Error("Record mismatch");
     el("Success").textContent="All 45 schedules and 12 transfer checks matched the saved record."
   }catch(e){el("Success").textContent="Recheck failed. "+e.message}
 };
 function open(){
   panel.open=true;drawReport();panel.scrollIntoView({block:"start"})
 }
 window.RotationView={custom,open};
})();
