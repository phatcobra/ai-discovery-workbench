// An optional private opinion stays in its own input. Only jobs, deadline and delay cap are evaluated.
;(()=>{
"use strict";
const D=window.RecoveryData,R=window.RecoverySearch,el=k=>document.getElementById("recoverTick"+k),v=k=>el(k).value;
const clear=k=>{const p=el(k);p.replaceChildren();return p};
function put(p,t,text="",style=""){const x=document.createElement(t);x.className=style;x.textContent=text;p.append(x);return x}
function jump(k){el(k).scrollIntoView({block:"start"})}
let current=null;
function reset(){current=null;el("Result").hidden=true;clear("Error")}
function load(jobs,h,cap=""){
 reset();el("Jobs").value=jobs.map(r=>r.map(x=>x.join(":")).join(" ")).join("\n");
 el("End").value=h;el("Cap").value=cap;el("Entries").open=false
}
function number(k){
 const x=v(k).trim();
 if(!/^\d+$/.test(x)||+x<1||+x>100000)throw Error("Choose a whole number from 1 through 100,000.");
 return +x
}
function parse(){
 return v("Jobs").trim().split(/\r?\n/).filter(s=>s.trim()).map((t,i)=>t.trim().split(/\s+/).map(z=>{
   if(!/^\d+:\d+$/.test(z))throw Error("Check job line "+(i+1)+". A step should look like 0:3.");
   return z.split(":").map(Number)
 }))
}
function rowFor(result,mode){return result.cases[mode==="fixed"?result.base:mode==="early"?result.early:result.flex]}
function marks(r,mode){return mode==="best"?r.timing:r.starts}
function chart(p,starts,incident=-1,extra=0){
 const {ops,h}=current;
 const colors=["#12695e","#92442c","#364984","#72548b","#826415","#2e697c","#735249","#4d6924"];
 const d=put(p,"details"),list=[];
 for(const m of [...new Set(ops.map(o=>o.m))].sort((a,b)=>a-b)){
   const group=put(p,"div","","poBar");put(group,"b",String(m));
   const track=put(group,"div","","poTrack");
   const seq=[];
   for(const {i,j,name,duration} of ops.filter(o=>o.m===m).sort((a,b)=>starts[a.i]-starts[b.i])){
     const t=starts[i],len=duration+(i===incident?extra:0);
     const bar=put(track,"span",len*100/h>5?"ABCDEFGH"[j]:"");
     bar.style.left=100*t/h+"%";bar.style.width=100*len/h+"%";bar.style.background=colors[j];
     if(i===incident)bar.style.boxShadow="inset 0 0 0 3px #ffd979";
     bar.title=name+" "+t+"–"+(t+len);bar.setAttribute("aria-label",bar.title);seq.push(bar.title)
   }
   list.push("Station "+m+" · "+seq.join(", "))
 }
 p.append(d);put(d,"summary","Exact start and end times");
 for(const s of list)put(d,"p",s,"poEntry")
}
function play(){
 const p=clear("Path");if(!current)return;
 const {jobs,h,out,ops}=current,mode=v("Method"),r=rowFor(out,mode);
 const i=+v("Op"),start=marks(r,mode);
 try{
   const k=number("Extra");
   if(k>out.cap)throw Error("Increase the maximum delay above and compare again.");
   const repair=R.repair(jobs,h,out,r.index,mode,i,k);
   const box=put(p,"div","",repair?"bdResult":"bdFlag");
   put(box,"strong",repair?"Can finish by "+h:"This plan misses the deadline");
   put(box,"p",ops[i].name+" · "+r[mode][i]+" extra ticks covered within this test.");
   if(repair)put(box,"p","At time "+repair.at+" the delay is known. Every earlier start stays locked.");
   put(p,"h3","Original schedule");chart(p,start);
   if(repair){
     put(p,"h3","A working recovery");chart(p,repair.starts,i,k);
     put(p,"small","Each row is a station. Gold marks the step running late. A recovery may leave spare time unused.")
   }
 }catch(e){put(p,"p",e.message,"bdFlag")}
 jump("Path")
}
function run(){
 reset();
 try{
   const jobs=parse(),h=number("End"),cap=v("Cap").trim()?number("Cap"):100000;
   const extended=h===D.witness.h&&JSON.stringify(jobs)===JSON.stringify(D.witness.jobs);
   const out=R.solve(jobs,h,extended?{...D.limits,cap}:{cap});
   if(out.state==="unknown")throw Error("Search limit reached. Try fewer tasks or a tighter deadline. We cannot tell whether a pause helps.");
   if(out.state==="impossible")throw Error("No plan fits the deadline, even before a delay.");
   const ops=[];
   jobs.forEach((r,j)=>r.forEach(([m,duration],p)=>ops.push({i:ops.length,name:"ABCDEFGH"[j]+(p+1),j,m,duration})));
   const w=rowFor(out,"best"),a=rowFor(out,"early"),[fixed,early,flex,limit]=out.scores;
   const call=clear("Finding"),bars=clear("Bars"),trade=clear("Trade");
   put(call,"strong",flex>early?"A pause helps here":"Starting early can match the best");
   const gain=n=>n+(n===1?" more case":" more cases");
   put(call,"p",flex>early?"Allowing a pause covers "+gain(flex-early)+" overall.":"Waiting adds no cases to the best total.");
   put(call,"small",out.cases.length+" feasible station orders · finish by "+h);
   for(const [key,x] of [["Fixed station order",fixed],["Start early, then adapt",early],["Allow a pause",flex]]){
     const line=put(bars,"div","","poEntry");
     put(line,"b",key+" · "+x);
     const bar=put(line,"div","","bdBar");put(bar,"i").style.width=(limit?100*x/limit:0)+"%"
   }
   put(bars,"p",limit?"With advance warning, "+limit+" cases could be handled.":"Even with advance warning no extra time fits.");
   const more=[],less=[];
   let inspect=0,amount=1;
   for(const {name,i} of ops){
     const delta=w.best[i]-a.early[i];
     if(!delta)continue;
     (delta>0?more:less).push(name+" from "+a.early[i]+" to "+w.best[i]);
   }
   if(flex>early){
     const same=w.signature===a.signature;
     const shifts=ops.filter(o=>w.starts[o.i]!==w.timing[o.i]).map(o=>o.name+" at "+w.timing[o.i]+" instead of "+w.starts[o.i]);
     put(trade,"h3","What changes?");
     put(trade,"p",(same?"Keep the order. ":"The winning order also changes. ")+"Start "+shifts.join(", ")+".");
     if(h===D.demo.h&&cap>=13&&JSON.stringify(jobs)===JSON.stringify(D.demo.jobs)){
       put(trade,"p","At time 8, station 3 is free. Waiting until 9 lets you see if D2 is late. If it is, C can go ahead of A on that station.")
     }
     put(trade,"p","Extra ticks gained · "+more.join(", "),"bdResult");
     if(less.length)put(trade,"p","Protection lost · "+less.join(", "),"bdFlag");
     put(trade,"small","A1 means the first step of job A. Delaying one step can push later work back too.")
   }else put(trade,"p",early>fixed?"Being able to reorder after the delay still covers "+gain(early-fixed)+" than the best fixed order.":"The best fixed order reaches the same count.");
   const menu=clear("Op");
   for(const {name,m,i} of ops)put(menu,"option",name+" · Station "+m).value=i;
   inspect=w.best.findIndex((k,i)=>k>a.early[i]);
   if(inspect<0)inspect=w.best.findIndex((k,i)=>k>w.fixed[i]);
   if(inspect<0)inspect=Math.max(0,w.best.findIndex(k=>k>0));
   amount=w.best[inspect]||1;menu.value=inspect;el("Extra").value=amount;
   current={jobs,h,out,ops};el("Method").value="best";el("Play").open=false;clear("Path");
   el("Result").hidden=false;jump("Result")
 }catch(e){reset();put(el("Error"),"span",e.message);jump("Error")}
}
for(const k of ["Jobs","End","Cap"])el(k).oninput=reset;
for(const k of ["Method","Op","Extra"])el(k).oninput=()=>clear("Path");
el("Run").onclick=run;el("Test").onclick=play;
el("Edit").onclick=()=>{el("Entries").open=true;jump("Entries")};
el("Import").onclick=()=>{
 reset();
 el("Jobs").value=document.getElementById("poRows").value;
 el("End").value=document.getElementById("poEnd").value;
 el("Cap").value=""
};
el("Try").onclick=()=>{load(D.demo.jobs,D.demo.h);run()};
el("Short").onclick=()=>{load(D.demo.jobs,D.demo.h,"5");run()};
el("Ft").onclick=()=>{load(window.PossibleData.jobs,55);run()};
el("ExtraDemo").onclick=()=>{load(D.witness.jobs,D.witness.h);run()};
el("Save").onclick=()=>{
 if(!current)return;
 const {jobs,h,out}=current,recoveries={};
 for(const mode of ["fixed","early","best"]){
    const r=rowFor(out,mode);
    recoveries[mode]=r[mode].map((k,i)=>k?{operation:i,extra:k,...R.repair(jobs,h,out,r.index,mode,i,k)}:null)
 }
 const blob=new Blob([JSON.stringify({version:"single-overrun-1",...current,recoveries},null,2)],{type:"application/json"});
 const url=URL.createObjectURL(blob),a=put(document.body,"a","");
 a.href=url;a.download="delay-check.json";a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)
};
load(D.demo.jobs,D.demo.h);
const study=el("Study");
put(study,"p","This example was picked because a pause helped. It also helped in "+D.main.variation.waiting+" of "+D.main.variation.ok+" close variations at their shortest deadlines.");
put(study,"p","We then tried 3,000 other generated problems. At the original search limit, "+D.main.generated.ok+" completed. Reordering after a delay helped in "+D.main.generated.reactive+". Waiting improved the best count in "+D.main.generated.waiting+".");
const complete=D.extra.ok+D.main.generated.ok;
put(study,"p","With a higher search limit we resolved "+D.extra.ok+" more. Across "+complete+" completed problems, reordering helped on "+(D.extra.reactive+D.main.generated.reactive)+" and waiting improved on that in "+(D.extra.waiting+D.main.generated.waiting)+". Still unresolved · "+(3000-complete)+".");
put(study,"small","Synthetic development checks. Counts depend on which problems and delay lengths are included.");
})();
