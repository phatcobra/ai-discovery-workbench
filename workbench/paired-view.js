;(()=>{
 "use strict";
 const P=window.PairedRule,el=k=>document.getElementById("duo"+k);
 const add=(p,t,s="",cls="")=>{const a=document.createElement(t);a.textContent=s;a.className=cls;p.append(a);return a};
 const clear=k=>{const e=el(k);e.replaceChildren();return e};
 const warn=e=>{el("Problem").textContent=e.message;el("Problem").scrollIntoView({block:"start"})};
 let active=null,dirty=false;
 function budget(){
   const n=el("Limit").valueAsNumber,root=clear("Budget");
   if(!(Number.isInteger(n)&&n>=0&&n<=100)){add(root,"p","Use 0–100 possible errors.");return}
   add(root,"strong","At most "+(3*n+3)+" adaptive checks");
   add(root,"p","A fixed checklist needs "+(6*n+4)+". Both limits assume only questions about one resource at a time.")
 }
 function fill(data){
   const a=clear("Names"),b=clear("Pairs");
   el("Limit").value=data.errors;
   const names=data.names.map((v,i)=>{
     const e=add(add(a,"label","Group "+(i<3?"1":"2")+" · resource "+(1+i%3)),"input");
     e.maxLength=160;e.value=v;return e
   });
   for(let i=0;i<3;i++)for(let j=3;j<6;j++){
     const row=add(b,"label","","rvRow"),box=add(row,"input"),label=add(row,"span");
     box.type="checkbox";box.style.cssText="width:24px;flex:none;min-height:30px;";
     box.checked=data.edges.some(p=>p[0]===i&&p[1]===j);
     const rename=()=>label.textContent=names[i].value+" + "+names[j].value;
     names[i].addEventListener("input",rename);names[j].addEventListener("input",rename);rename()
   }
   budget()
 }
 function reset(){
   el("Run").hidden=true;active=null;dirty=true;clear("Problem");budget()
 }
 function restore(){
   fill({names:[..."BCDEFG"],errors:3,edges:P.courier});reset();dirty=false
 }
 const discard=()=>!dirty||confirm("Replace the current pair search? Save first to keep it.");
 el("Default").onclick=()=>{if(discard())restore()};
 el("Setup").oninput=el("Limit").oninput=reset;
 function render(plan){
   active=plan;clear("Problem");
   const {state,result,data,remaining}=plan;
   const box=clear("Live"),trace=clear("Trace"),shown=state.used;
   el("Run").hidden=false;el("Ask").hidden=!!result.pick;
   el("Undo").disabled=!shown;el("Source").value="";
   add(box,"small",shown+" reports · "+remaining+" possible situations");
   if(result.pick){
     add(box,"h3",result.pick.map(i=>data.names[i]).join(" + "));
     add(box,"p","This pair works in every situation consistent with all readings and your assumptions.")
   }else{
     add(box,"h3","Is "+data.names[result.ask]+" available?");
     add(box,"small",result.blocked?"Check the reported loss of a partner. Confirming both would settle the other resources.":"Check the less confirmed side of the pair first.")
   }
   if(state.r<=data.errors)add(box,"p","Set aside "+(data.errors+1-state.r)+" groups of three conflicting readings. The final check still uses all reports.");
   for(const [i,e] of data.readings.entries())add(trace,"p",(i+1)+". "+data.names[e.q]+" · "+(e.answer?"Available":"Unavailable")+" · "+e.source,"rvRead");
   box.scrollIntoView({block:"start"})
 }
 el("Go").onclick=()=>{
   if(active?.state.used&&!discard())return;
   const names=Array.from(el("Names").querySelectorAll("input"),e=>e.value);
   const edges=Array.from(el("Pairs").querySelectorAll("input")).flatMap((v,i)=>v.checked?[[Math.floor(i/3),3+i%3]]:[]);
   try{render(P.replay({format:"working-pair-1",names,edges,errors:el("Limit").valueAsNumber,readings:[]}));dirty=true}
   catch(e){warn(e)}
 };
 function set(readings){
   try{render(P.replay({...active.data,readings}));dirty=true}catch(e){warn(e)}
 }
 el("Undo").onclick=()=>set(active.data.readings.slice(0,-1));
 for(const [k,answer] of [["Open",1],["Closed",0]])el(k).onclick=()=>{
   set([...active.data.readings,{q:active.result.ask,answer,source:el("Source").value}])
 };
 el("Save").onclick=()=>{
   const a=add(document.body,"a");a.download="working-pair.json";
   a.href=URL.createObjectURL(new Blob([JSON.stringify(active.data)],{type:"application/json"}));
   a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);dirty=false
 };
 el("Load").onchange=async()=>{
   const file=el("Load").files[0];el("Load").value="";if(!file)return;
   try{
     if(file.size>512000)throw Error();
     const r=P.replay(JSON.parse(await file.text()));
     if(!discard())return;
     fill(r.data);render(r);dirty=false
   }catch{warn(Error("Could not open the saved pair search. Check its readings and file size."))}
 };
 window.addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue=""}});
 restore()
})();
