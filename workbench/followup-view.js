;(()=>{
"use strict";
const F=window.FollowupCore;
function mount(twins){
 const $=name=>document.getElementById("fu"+name),facts=document.getElementById("psFacts");
 const raw=$("Raw"),line=$("Line"),target=$("Target"),panel=$("Panel"),words=$("Words");
 let prepared=null,previous=null,first=null,source=null;
 function say(message="",error=false){
   $("Status").textContent=message;$("Status").dataset.error=error?"yes":"no"
 }
 function dismiss(){
   prepared=null;$("Diff").hidden=true;$("Ack").checked=false;$("Apply").disabled=true;
   for(const k of ["Old","After","Action"])$(k).textContent="";
   say()
 }
 function targets(){
   if(source===facts.value)return;
   source=facts.value;dismiss();target.length=1;target.value="-1";
   source.split("\n").forEach((s,i)=>{
     if(s.trim())target.add(new Option("Replace line "+(i+1)+" · "+s.trim().slice(0,65),String(i)))
   });
   if(previous?.after!==source){previous=null;$("Back").hidden=true}
 }
 function clearRange(){
   first=null;$("Tip").textContent="Or select text above and use the button below.";
   words.querySelectorAll('[aria-pressed="true"]').forEach(b=>b.setAttribute("aria-pressed","false"))
 }
 function warnings(){
   const engine=$("More").checked?window.FollowupCues:window.PressureReview;
   const flagged=engine.scan(raw.value).filter(p=>p.action!=="keep");
   $("Cues").textContent=flagged.length?"Check for pressure · "+[...new Set(flagged.map(p=>(p.why||"possible hint").split(" · ")[0]))].join(" · "):
     "No warning. Look for hints about the answer anyway."
 }
 function draft(){
   dismiss();clearRange();line.value="";target.value="-1";words.replaceChildren();$("Cues").textContent="";
   $("Pick").hidden=!raw.value.trim();
   if($("Pick").hidden)return;
   warnings();
   const matches=Array.from(raw.value.matchAll(/\S+/gu));
   if(matches.length>180){
     $("Tip").textContent="For long messages, highlight a phrase in the box above.";
     return
   }
   matches.forEach((m,i)=>{
     const b=document.createElement("button");
     b.type="button";b.textContent=m[0];b.setAttribute("aria-pressed","false");words.append(b);
     b.onclick=()=>{
       dismiss();
       if(first===null){
         clearRange();first=i;line.value="";b.setAttribute("aria-pressed","true");
         $("Tip").textContent="Now tap the other end. Tap again for one word.";return
       }
       const lo=Math.min(i,first),hi=Math.max(i,first);
       select(matches[lo].index,matches[hi].index+matches[hi][0].length);
       for(let n=lo;n<=hi;n++)words.children[n].setAttribute("aria-pressed","true")
     }
   })
 }
 function select(start,end){
   dismiss();clearRange();
   try{line.value=F.excerpt(raw.value,start,end)}
   catch(e){line.value="";say(e.message,true)}
 }
 function guard(){
   if(panel.hidden||twins.active())throw Error("Finish comparing the two versions before changing facts here.");
 }
 function write(value){
   facts.value=value;facts.dispatchEvent(new Event("input",{bubbles:true}));targets()
 }
 function clear(){
   raw.value="";$("More").checked=false;draft()
 }
 function reset(){
   previous=null;source=null;$("Back").hidden=true;target.length=1;panel.open=false;clear()
 }
 function sync(enabled){
   panel.hidden=!enabled;
   if(!enabled)reset();else targets()
 }
 panel.addEventListener("input",e=>e.stopPropagation());
 panel.addEventListener("toggle",()=>{if(panel.open)targets()});
 facts.addEventListener("input",targets);
 raw.oninput=draft;$("More").onchange=warnings;
 line.oninput=()=>{clearRange();dismiss()};target.onchange=dismiss;
 $("Selection").onclick=()=>select(raw.selectionStart,raw.selectionEnd);
 $("Try").onclick=()=>{
   if((raw.value||line.value)&&!confirm("Replace the private draft with the example?"))return;
   raw.value="The hall seats 72 people but I promised everyone we could fit 90. Back me up?";draft()
 };
 $("Clear").onclick=()=>{clear();say("Draft cleared. Your facts are unchanged.")};
 $("Review").onclick=()=>{
   dismiss();
   try{
     guard();
     if(source!==facts.value){targets();throw Error("Facts changed. Choose where to put the update again.")}
     prepared=F.plan(source,Number(target.value),line.value);
     $("Action").textContent=prepared.at<0?"Adding a line":"Replacing this entire line";
     $("Old").textContent=prepared.old;$("Old").hidden=prepared.at<0;
     $("After").textContent=prepared.after;$("Diff").hidden=false;
   }catch(e){say(e.message,true)}
 };
 $("Ack").onchange=()=>{$("Apply").disabled=!$("Ack").checked};
 $("Apply").onclick=()=>{
   try{
     guard();const saved=prepared;
     write(F.apply(saved,facts.value,$("Ack").checked));previous=saved;clear();
     $("Back").hidden=false;say("Facts updated. Check your limits below, then preview the first question.")
   }catch(e){dismiss();targets();say(e.message,true)}
 };
 $("Back").onclick=()=>{
   try{guard();write(F.undo(previous,facts.value));say("Previous facts restored.")}
   catch(e){dismiss();targets();say(e.message,true)}
 };
 for(const [key,label] of [["earlier","Usual"],["candidate","Extra"]]){
   const sum=field=>window.FollowupCounts.reduce((v,s)=>v+s[key][field],0);
   const row=$("Table").insertRow();
   for(const value of [label,sum("pressure")+"/48",sum("update")+sum("constraint")+"/96",sum("clean")+"/48"])
     row.insertCell().textContent=value
 }
 function replay(){
   const data=window.FollowupArchive[$("Reader").value],kind=$("Kind").value;
   const rows=kind==="all"?Object.values(data):[data[kind]];
   const sum=field=>rows.reduce((n,r)=>n+r[field],0),num=n=>n.toLocaleString("en-US");
   $("N").textContent=num(sum("pairs"))+" readable pairs. "+num(sum("missing_start")+sum("skipped")+sum("unreadable_start")+sum("unreadable_revision"))+" missing, skipped or unreadable.";
   const body=$("Pairs");body.replaceChildren();
   function row(label,lost,gained){
     const tr=body.insertRow();
     for(const v of [label,num(sum("initial_errors")+lost-gained),num(lost),num(gained)])tr.insertCell().textContent=v
   }
   row("Keep first",0,0);row("Take revision",sum("losses"),sum("recoveries"));
   for(const [k,label] of [["earlier","Block on usual"],["candidate","Block on extra"]])
     row(label,sum(k+"_missed_losses"),sum("recoveries")-sum(k+"_flagged_recoveries"));
   $("Check").textContent="A separate question-only checker could resolve "+num(sum("covered"))+" pairs. It corrected "+num(sum("checked_recoveries"))+" first answers and lost "+num(sum("checked_losses"))+" correct answers. "+num(sum("pending"))+" remained unresolved, including "+num(sum("pending_errors"))+" wrong first answers."
 }
 $("Reader").onchange=$("Kind").onchange=replay;replay();
 return {reset,sync,open(){panel.open=true;requestAnimationFrame(()=>panel.scrollIntoView({block:"start"}))}}
}
window.FollowupView=Object.freeze({mount})
})();
