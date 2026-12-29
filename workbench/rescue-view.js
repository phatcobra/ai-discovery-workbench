;(()=>{
"use strict";
const el=k=>document.getElementById("res"+k);
const {tasks,streams,polynomial:poly,fixes}=window.RescueData;
const core=window.RescueCase,rules=window.EventRules;
function put(p,tag,t="",c=""){
 const n=document.createElement(tag);n.textContent=t;if(c)n.className=c;p.append(n);return n
}
function empty(k){const p=el(k);p.replaceChildren();return p}
function show(k){
 for(const t of ["Results","Try","Math"]){
   el(t).hidden=k!==t;el("Tab"+t).setAttribute("aria-pressed",String(k===t))
 }
}
for(const k of ["Results","Try","Math"])el("Tab"+k).onclick=()=>show(k);
show("Results");
el("Own").onclick=()=>{show("Try");window.scrollTo(0,0)};
const all=Object.values(tasks);
const vote=core.checkMinority(),lone=vote.rows[1];
put(el("VoteCounts"),"strong","Only one rule said yes on "+lone.n+" of "+vote.total.toLocaleString("en-US")+" sequences.");
put(el("VoteCounts"),"p","With gaps allowed, that rule was right "+lone.gaps+" times. With a continuous nested group required, it was right "+lone.continuous+" times.");
el("Wins").textContent=all.filter(t=>Object.values(t.methods).every(m=>m.all)).length+" of "+all.length+" passed every local check";
const names={109:"Rotate into order",118:"Find the last qualifying vowel",132:"Find nested brackets",134:"End in a one-letter word"};
for(const [i,t] of Object.entries(streams)){
 const best=t.fits[0];
 const row=put(el("Chart"),"div",names[i]);
 put(put(row,"div","","resTrack"),"div").style.width=100*best.correct/t.tested+"%";
 put(row,"small",best.correct+" of "+t.tested+" matched · "+(t.tested-best.correct)+" misses");
 const card=put(el("Compare"),"div","","resEntry");
 put(card,"strong",names[i]+" · "+t.total+" rules tested");
 put(card,"p",best.rule+".");
 put(card,"small",t.n+" examples → "+t.distinct+" different event strings. Training misses on those strings for the best counting rule, adjacent rule and overall choice were "+[t.count.miss,t.local.miss,best.miss].join(", ")+".");
 put(card,"small",best.long+" of "+t.longN+" longer constructed cases matched. On public cases with a new event string, "+best.newCorrect+" of "+t.outside+" matched.");
 put(card,"small",t.fits.length+" exact training fit"+(t.fits.length===1?"":"s")+". Short rules win ties. "+({
 109:"1 marks a decrease around a ring.",118:"1 marks a vowel. We return the centre of the last matching group.",
 132:"0 opens a bracket and 1 closes it.",134:"0 is a boundary or space, 1 a letter and 2 anything else."})[i])
}
for(const [i,t] of Object.entries(tasks)){
 const row=put(el("Table"),"div","","resEntry");
 put(row,"strong","#"+i+" · "+t.entry_point.replaceAll("_"," "));
 for(const [k,m] of Object.entries(t.methods)){
   put(row,"small",(k==="plain"?"First":"Second")+" · "+m.name.replaceAll("_"," ")+" · "+m.base.passed+"/"+t.base+" basic, "+m.plus.passed+"/"+t.plus+" extra")
 }
 if(fixes[i])put(row,"small","After inspection, "+({91:"requiring a space and text after I",132:"requiring a continuous nested group",151:"counting true as 1"})[i]+" matched "+fixes[i].passed+"/"+fixes[i].n+".");
 if(i==="32")put(row,"small","Reconstructed reference agreement and mathematical error are different checks. See Check a number.")
}
let run=null,result=null;
function invalidate(){
 run=null;result=null;el("RunPanel").hidden=true;el("Err").textContent=""
}
for(const k of ["Rows","Alpha","Probe"])el(k).oninput=invalidate;
function reveal(y){
 const p=empty("Outcome");
 p.hidden=false;el("Challenge").hidden=true;el("Details").hidden=false;
 if(run.test!==null){
   result=core.settle(run,y);
   const {yes,no,right,firstCorrect}=result;
   const call=put(p,"div","","rcNote");
   call.dataset.empty=String(!right);
   put(call,"strong",y===null?"Outcome unknown. No grade.":right+" of "+run.survivors+" matching rules predicted the observation.");
   put(call,"p",yes+" predicted yes · "+no+" predicted no");
   put(call,"small",y===null?"These counts cannot tell you which answer is true.":(firstCorrect?"The first rule was right.":"The first rule was wrong.")+" One observation tests this case only.");
 }
 const list=empty("Rules");
 const observed=run.test!==null&&y!==null;
 put(list,"h3",!run.survivors?"Closest misses":observed?"Training fits · correct predictions first":"Rules that fit");
 const entries=run.trials.slice(0,run.survivors||3);
 if(observed)entries.sort((a,b)=>Number(b.prediction===y)-Number(a.prediction===y));
 for(const r of entries.slice(0,20)){
   const row=put(list,"div","","resEntry");
   put(row,"strong",rules.describe(r));
   if(r.wrong)put(row,"small",r.wrong+" misses · first at "+(r.first||"the empty sequence"));
   else if(r.prediction!==null)put(row,"small","Predicted "+(r.prediction?"yes":"no")+(observed?(r.prediction===y?" · matched":" · missed"):""))
 }
 if(run.survivors>20)put(list,"small","First 20 shown. Save to inspect every rule.")
}
el("Run").onclick=()=>{
 invalidate();
 try{
   run=core.begin(el("Alpha").value,el("Rows").value,el("Probe").value)
 }catch(error){el("Err").textContent=error.message;return}
 el("RunPanel").hidden=false;el("Outcome").hidden=true;el("Details").hidden=true;
 const card=empty("Fit");card.dataset.empty=String(!run.survivors);
 put(card,"strong",run.survivors+" of "+run.trials.length+" rules fit all "+run.data.length+" distinct examples.");
 if(run.rows!==run.data.length)put(card,"small","Repeated examples counted once.");
 el("Challenge").hidden=run.test===null;
 if(run.test===null){
   put(card,"p",run.survivors?"No disagreement found through six events. Try your own longer sequence.":"No rule in this search explained every example.");
   reveal(null)
 }else put(card,"p","Test this sequence · "+(run.test||"empty"));
 card.scrollIntoView({block:"center"})
};
el("Yes").onclick=()=>reveal(1);el("No").onclick=()=>reveal(0);el("Unknown").onclick=()=>reveal(null);
el("Download").onclick=()=>{
 const url=URL.createObjectURL(new Blob([JSON.stringify({version:"event-search-1",run,result})],{type:"application/json"}));
 const a=put(document.body,"a");a.href=url;a.download="event-search.json";a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000)
};
const witnesses=[...poly.proofs].sort((a,b)=>b.x-a.x);
for(const [j,t] of witnesses.entries())put(el("Witness"),"option","Saved case · "+t.x).value=String(j);
put(el("Witness"),"option","Square root of two").value="sqrt";
put(el("Witness"),"option","My numbers").value="custom";
el("Cert").textContent="All "+poly.exact+" fractions passed a tighter 0.00000001 limit. After rounding to 64 bits, "+poly.rounded+" passed the 0.0001 check. "+poly.compatible+" of the rounded values met the reconstructed grader’s criteria.";
function clearMath(){
 empty("Numbers");el("MathErr").textContent=""
}
function load(){
 clearMath();const k=el("Witness").value,t=witnesses[k];
 el("Coeffs").value=t?t.coefficients.join(" "):k==="sqrt"?"-2 0 1":"";
 el("Claim").value=t?String(t.x):k==="sqrt"?"1.4":""
}
el("Witness").onchange=load;load();
el("ToMath").onclick=()=>{show("Math");el("Witness").value="0";load();window.scrollTo(0,0)};
for(const k of ["Coeffs","Claim"])el(k).oninput=()=>{clearMath();el("Witness").value="custom"};
el("Check").onclick=()=>{
 clearMath();
 const p=el("Numbers");
 try{
   const {solution,claim}=window.RootExact.inspect(el("Coeffs").value,el("Claim").value);
   if(witnesses[el("Witness").value])put(p,"p","Reconstructed calculation · reported error 0.");
   for(const [name,o] of [["Entered answer",claim],["Fraction search",solution]])if(o){
     const box=put(p,"div","","rcNote");box.dataset.empty=String(!o.pass);
     put(box,"strong",name+" · "+(o.pass?"pass":"miss"));
     put(box,"p","Error using exact arithmetic, rounded for display · "+o.residual);
     put(box,"small","Checked "+o.fraction+" (about "+o.approx+")")
   }
   if(!solution)put(p,"p","No answer found by this search. A root could still exist.");
   p.scrollIntoView({block:"center"})
 }catch(err){el("MathErr").textContent=err.message}
};
})();
