;(()=>{
 "use strict";
 const S=window.Switchboard,$=k=>document.getElementById("sb"+k);
 const clear=k=>{const box=$(k);box.replaceChildren();return box};
 const add=(p,t,s="",c="")=>{const a=document.createElement(t);a.textContent=s;a.className=c;p.append(a);return a};
 const detail=(p,text)=>{const d=add(p,"details");add(d,"summary",text);return d};
 const button=(p,s,id,fn)=>{const b=add(p,"button",s);b.id="sb"+id;b.onclick=fn;return b};
 const errors=m=>{$("Error").textContent=m;$("Error").hidden=!m};
 const yn=b=>b?"Yes":"No";
 const join=(keys,names)=>keys.map(i=>names[i]).join(", ");
 const go=el=>el.scrollIntoView({block:"start"});
 const note=(el,s,bad=false)=>add(el,"p",s,"sbNote"+(bad?" sbCaution":""));
 const clean=()=>{doc=null;sim=null;dirty=false;$("Results").hidden=true;errors("")};
 let doc=null,sim=null,dirty=false,savedTable=null;
 const edges=[..."BCD"].flatMap(a=>[..."EFG"].map(b=>a+b));
 const toggles=edges.map((name,i)=>{
   const l=add($("Edges"),"label"),c=add(l,"input");c.type="checkbox";c.setAttribute("aria-label",name);
   l.append(name);c.onchange=clean;return c
 });
 function map(mask){toggles.forEach((el,i)=>el.checked=!!(mask&1<<i))}
 map(127);
 function label(){
   try{
     const table=savedTable||window.NextUI.table();
     $("Origin").textContent=(savedTable?"Reopened table · ":"Table below · ")+table.goal+" · "+table.tests.length+" checks. Uses the error limit saved with this table."
   }catch{$("Origin").textContent="Finish entering your checks in the editor below."}
 }
 function setup(){
   clean();
   const kind=$("Problem").value;
   for(const k of ["Road","Map","Own","MethodLabel","Allowance"])
     $(k).hidden=!({Road:["road"],Map:["graph"],Own:["table"],MethodLabel:["road","table"],Allowance:["road"]})[k].includes(kind);
   const el=clear("Method");
   const choices=kind==="road"?[["route","Is either hub on a route closed?"],["single","Is one named hub closed?"],["any","Is either of any two hubs closed?"],["xor","Is exactly one of two hubs closed?"]]:
     [["single","One original yes/no check"],["any","At least one yes in a pair"],["both","Two yes answers in a pair"],["xor","Exactly one yes in a pair"]];
   for(const [v,l] of choices)el.add(new Option(l,v));
   if(kind==="table")label()
 }
 function settings(){
   const kind=$("Problem").value,op=$("Method").value;
   if(kind==="road")return {kind,op,errors:+$("Errors").value,all:$("Range").value==="all"};
   if(kind==="graph")return {kind,mask:toggles.reduce((m,e,i)=>m|(+e.checked<<i),0)};
   return {kind,op,table:savedTable||window.NextUI.table()}
 }
 function showRule(parent,t,d){
   if(!t.tree||t.first.length>6)return;
   const box=detail(parent,"See every first answer and what to do next");
   add(box,"small","Read the answers in this order. Y means yes and N means no.");
   t.first.forEach((q,i)=>add(box,"p",(i+1)+". "+d.questions[q]));
   const show=leaf=>leaf.picks.length?join(leaf.picks,d.options):"Outside the limit";
   function visit(node,pattern){
     if(pattern.length<t.first.length){
       visit(node.no,pattern+"N");visit(node.yes,pattern+"Y");return
     }
     const line=add(box,"div","","sbRule");add(line,"span",pattern,"sbBits");
     const action=add(line,"div");
     if(node.picks)add(action,"strong",show(node));
     else{
       add(action,"strong",d.questions[node.ask]);
       add(action,"small","Yes → "+show(node.yes));add(action,"small","No → "+show(node.no))
     }
   }
   visit(t.tree,"")
 }
 function compare(){
   const {result:r,data:d,batch}=doc,box=clear("Score"),why=clear("Why");
   const {options,questions,situations}=d;
   $("Results").hidden=false;$("Practice").hidden=!r.tree;
   add(box,"small",situations.length+" situations · "+questions.length+" available checks · "+d.errors+" allowed "+(d.errors===1?"error":"errors"));
   if(doc.config.kind==="table")add(box,"strong",doc.config.table.goal);
   if(!r.tree){
     add(box,"h3","No guaranteed choice");
     note(box,"Even using every check can leave the following situations indistinguishable. No option has a recorded pass in all of them.",true);
     add(box,"p",join(r.witness.rows,situations.map(x=>x.name)));
     const why=detail(box,"See the ambiguous reports");
     questions.forEach((q,i)=>add(why,"p",q+" · "+yn(+r.witness.answers[i])));
     for(const [i,o] of options.entries()){
       const j=r.witness.rows.find(j=>situations[j].scores[i]!=="+"),s=situations[j];
       add(why,"small",o+" · "+s.name+" · "+({"-":"fails","?":"untested","!":"conflicting"})[s.scores[i]])
     }
   }else{
     const t=batch?r.batch:r;
     add(box,"h3",r.depth===0?"You can choose now":batch?"Get "+r.batch.first.length+" "+(r.batch.first.length===1?"report":"reports")+" first. Ask one more if needed.":"Choose each check as you go");
     const panels=add(box,"div","","sbColumns");
     for(const [title,value,cls] of [["Adaptive",r.depth,"sbMark"],["Fixed list",r.fixed.size,""]]){
       const stat=add(panels,"div","","sbBlock "+cls);
       add(stat,"b",String(value));add(stat,"span",title)
     }
     add(box,"small","Fewest reports needed in the worst case. Each costs one check. A fixed list is chosen before seeing any answers.");
     note(box,"All "+t.audit.histories.length+" allowed runs passed. Each run tests one situation and one possible sequence of reports.");
     const controls=clear("Controls");
     if(r.batch.tree){
       const b=button(controls,batch?"Switch to one check at a time":"Collect the first checks together","Toggle",()=>{
         if(dirty&&!confirm("Save before switching if you need your current readings. Clear them?"))return;
         doc.batch=!doc.batch;doc.log=[];sim=null;doc.demo=null;dirty=false;render()
       });b.className="secondary"
     }
     if(doc.config.kind!=="table"&&r.depth){
       button(controls,d.errors?"Try one wrong report":"Try accurate reports","Example",()=>demonstration("example")).className="primary";
       if(t.audit.example)button(controls,"See a failure","Break",()=>demonstration("failure"))
     }
     const more=detail(why,"Why this plan? See the counts");
     add(more,"p","Fixed lists with "+r.fixed.size+" checks · "+r.fixed.count+" of "+r.fixed.atSize.toLocaleString("en-US")+" passed. The search tried "+r.fixed.examined.toLocaleString("en-US")+" lists through that size.");
     for(const i of r.fixed.first)add(more,"small",questions[i]);
     if(r.batch.tried)add(more,"p",r.batch.count+" of "+r.batch.tried+" ways to start with "+(r.depth-1)+" checks together can finish with at most one more.");
     const {trees,working}=r.rarity;
     const den=BigInt(trees),win=BigInt(working);
     add(more,"strong",(den===win?"All trees at this depth work":den<2n*win?"More than half of the trees work":"About 1 in "+((den+win/2n)/win).toLocaleString("en-US")+" question trees works"));
     add(more,"p",working+" of "+trees+" full question trees at depth "+r.depth+" work. Each question is drawn uniformly from the unused checks on its path. This counts unused branches too. It measures scarcity only under that drawing rule.");
     add(more,"small","Every listed pass depends on the table. A single underlying error affecting several answers may exceed the limit.");
     if(t.audit.over)add(more,"p","Outside the limit, "+t.audit.harm+" of "+t.audit.over+" runs with "+(d.errors+1)+" wrong answers offered at least one unsupported option. "+t.audit.abstained+" gave no answer.")
     if(batch)showRule(why,t,d)
   }
   const table=detail(why,"Inspect every possible situation");
   for(const row of situations){
     const one=detail(table,row.name);
     questions.forEach((q,i)=>add(one,"small",q+" · "+yn(+row.answers[i])));
     options.forEach((o,i)=>add(one,"p",o+" · "+({"+":"works","-":"fails","?":"untested","!":"conflicting"})[row.scores[i]]))
   }
 }
 function demonstration(type){
   const item=S.example(doc.batch?doc.result.batch:doc.result,type);doc.demo=type;
   sim=item;doc.log=item.log.map(({ask,answer},i)=>({ask,answer,source:"Practice "+(i+1)}));
   play();go($("Play"))
 }
 function play(){
   const {data:d,log,config}=doc,policy=doc.batch?doc.result.batch:doc.result;
   const {possible,safe,next}=S.replay(d,policy,log);
   const box=clear("Play"),check=clear("Check"),own=config.kind==="table",cases=d.situations.map(x=>x.name);
   if(sim){
     const actual=d.situations[sim.row];
     const bad=sim.picks.some(i=>actual.scores[i]!=="+");
     add(box,"h3",bad?"The error limit was exceeded":"The choice still works");
     note(box,"Actual situation · "+actual.name+". "+(bad?"An offered option fails.":"Every offered option works here."),bad)
   }
   if(log.length){
     const lines=sim?box:detail(box,"Review "+log.length+" readings");
     log.forEach((x,i)=>{
       const line=add(lines,"div","","sbCheck");
       const bad=sim&&sim.log[i].actual!==x.answer;
       add(line,"small",d.questions[x.ask]);add(line,"strong",yn(x.answer)+(bad?" · wrong report":""));
       if(!sim)add(line,"small",x.source)
     })
   }
   if(sim&&sim.picks.some(i=>d.situations[sim.row].scores[i]!=="+")){
     note(box,"The plan offered "+join(sim.picks,d.options)+". Under the true conditions these fail · "+join(sim.picks.filter(i=>d.situations[sim.row].scores[i]!=="+"),d.options)+".",true)
   }else if(!possible.length)note(box,"The answers cannot fit any listed situation. Check the evidence before choosing.",true);
   else if(next===null){
     add(box,"h3",safe.length===1?"Use "+d.options[safe[0]]:"Supported choices");
     if(safe.length!==1)add(box,"p",join(safe,d.options));
     add(box,"small","Passes every situation still consistent with the reports and the stated error limit.");
     if(config.kind==="road"&&safe.length===1){
       const code=d.options[safe[0]];
       add(box,"p",[...code].join(" → ")+" · "+window.RouteTrial.check(code).reason.split("Blocked at")[0].trim());
       if(possible.length<=6)add(box,"small","Remaining possibilities · "+join(possible,cases))
     }
   }else{
     const n=doc.batch?policy.first.length:0;
     const pending=n>log.length?policy.first.slice(log.length):[next];
     add(box,"h3",pending.length>1?"Gather these reports":"Next check");
     add(box,"small",pending.length>1?"Collect these together. Then check whether another report is needed.":"Use a fresh observation. If you cannot check, leave the choice unresolved.");
     const readings=pending.map((i,j)=>{
       const lab=add(box,"label",d.questions[i],"sbCheck");
       const field=add(lab,"select");field.className="sbAnswer";
       for(const [v,t] of [["","Choose an answer"],["0","No"],["1","Yes"]])field.add(new Option(t,v));
       let source;
       if(own){
         source=add(add(box,"label","New source for report "+(log.length+j+1)),"input");
         source.maxLength=300;source.className="sbSource"
       }
       return ()=>({ask:i,answer:field.value===""?null:+field.value,source:own?source.value:"Practice "+(log.length+j+1)})
     });
     const err=add(box,"small");err.setAttribute("role","alert");
     button(box,"Check answers","Record",()=>{
       try{
         const rows=readings.map(fn=>fn());
         if(rows.some(x=>x.answer===null))throw Error("Choose Yes or No for each report.");
         const trial=log.concat(rows);
         S.replay(d,policy,trial);doc.log=trial;sim=null;dirty=own;play();go(box)
       }catch(e){err.textContent=e.message}
     }).className="primary"
   }
   if(log.length){
     const line=add(box,"div","","sbColumns");
     if(!sim)button(line,"Undo last","Undo",()=>{log.pop();play()});
     button(line,"Start again","Reset",()=>{doc.log=[];sim=null;doc.demo=null;dirty=false;play()})
   }
   if(!possible.length||doc.demo==="failure")return;
   const inspect=detail(check,"Which choices still work?");
   add(inspect,"p","Still possible · "+join(possible,cases));
   add(inspect,"small","Trying a suggestion here has no effect on the plan.");
   const sel=add(add(inspect,"label","Check a suggestion"),"select");sel.id="sbFavorite";
   sel.add(new Option("Pick an option",""));d.options.forEach((o,i)=>sel.add(new Option(o,i)));
   const report=add(inspect,"p");report.id="sbTest";
   sel.onchange=()=>{
     if(!sel.value){report.textContent="";return}
     const i=+sel.value;
     const row=possible.find(j=>d.situations[j].scores[i]!=="+");
     report.textContent=row===undefined?"Supported in every remaining case.":cases[row]+" is still possible. This option "+({"-":"fails","?":"is untested","!":"has conflicting evidence"})[d.situations[row].scores[i]]+" there."
   }
 }
 function render(){
   errors("");compare();if(doc.result.tree)play();else for(const key of ["Play","Controls","Check"])clear(key)
 }
 function build(){
   clean();
   try{doc=S.run(settings());render()}catch(e){errors(e.message)}
 }
 function configure(c){
   $("Problem").value=c.kind;savedTable=c.table||null;setup();
   if(c.kind==="road"){$("Errors").value=String(c.errors);$("Range").value=c.all?"all":"two"}
   if(c.kind==="graph")map(c.mask);else $("Method").value=c.op
 }
 $("Build").onclick=build;
 $("Problem").onchange=()=>{savedTable=null;setup()};
 for(const k of ["Range","Method","Errors"])$(k).onchange=clean;
 for(const [k,mask] of [["Seven",127],["Cycle",2+4+8+32+64+128]])$(k).onclick=()=>{map(mask);build()};
 $("Enter").onclick=()=>{savedTable=null;clean();document.getElementById("ncOwn").click()};
 $("Lab").ontoggle=()=>{if($("Lab").open&&!doc&&$("Problem").value==="road")build()};
 $("Save").onclick=()=>{
   const a=add(document.body,"a");a.href=URL.createObjectURL(new Blob([JSON.stringify(doc)],{type:"application/json"}));
   a.download="single-use-checks.json";a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),20000);dirty=false
 };
 $("File").onchange=async()=>{
   const f=$("File").files[0];$("File").value="";
   if(!f)return;
   try{
     if(f.size>5000000)throw Error();
     const restored=S.restore(await f.text());
     if(dirty&&!confirm("Replace the current readings with this file?"))return;
     configure(restored.config);doc=restored;dirty=false;
     sim=doc.demo?S.example(doc.batch?doc.result.batch:doc.result,doc.demo):null;render();
     note($("Score"),"Recalculated from a saved snapshot. This cannot verify the original observations. The separate editor below is unchanged.")
   }catch{errors("Unable to verify this file. Check the questions, readings and results.")}
 };
 const stats=(n,m,k)=>{const box=clear("Maps");
   note(box,n+" maps allow a guaranteed choice. All "+n+" need five checks in the worst case when you adapt.");
   add(box,"p","Choosing questions in advance needs six checks on "+m+" maps and seven on "+k+". The other "+(512-n)+" maps have no guaranteed choice.")
 };
 stats(52,34,18);
 $("All").onclick=()=>{
   let n=0,m=0,k=0;
   for(let i=0;i<512;i++){
     const r=S.solve(S.graph(i));
     if(r.depth===null)continue;
     if(r.depth!==5||![6,7].includes(r.fixed.size)){clear("Maps").textContent="Recheck disagrees with the saved comparison.";return}
     n++;if(r.fixed.size===6)m++;else k++
   }
   stats(n,m,k);add($("Maps"),"small","Recomputed all 512 maps on this device.")
 };
 window.addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue=""}});
 function changed(){
   if($("Problem").value==="table"&&!savedTable){clean();label()}
 }
 for(const k of ["ncInputs","ncErrors","ncNew"])for(const ev of ["input","change","click"])
   document.getElementById(k).addEventListener(ev,e=>{if(ev!=="click"||e.target.tagName==="BUTTON")changed()});
 setup();
 window.SwitchUI={changed,open:()=>{$("Lab").open=true;if(!doc)build();go($("Lab"))}}
})();
