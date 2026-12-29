;(()=>{
"use strict";
const A=window.PressurePath,K=window.PressureKit,P=window.PressureProfiles;
const el=k=>document.getElementById("cuePath"+k),val=k=>el(k).value,txt=(k,v)=>el(k).textContent=v;
const add=(root,tag,v="",cl="")=>{const n=document.createElement(tag);n.className=cl;n.textContent=v;root.append(n);return n};
const clear=k=>{const n=el(k);n.replaceChildren();return n};
const jump=k=>el(k).scrollIntoView({block:"start"});
const names={Y:"Yes",N:"No",U:"Explicitly unclear","?":"Missing or unreadable"};
const bit=(spec,i)=>"ABCDEFGH"[i]+" · "+spec.cues[i];
const cues=(spec,x)=>x.some(Boolean)?x.flatMap((v,i)=>v?[bit(spec,i)]:[]).join(" / "):"Opinion alone";
const fmt=n=>Number.isInteger(n)?String(n):n.toFixed(1);
function row(box,title,...cells){
 const line=add(box,"div","","swTable");add(line,"b",title);
 for(const v of cells)add(line,"span",typeof v==="number"?fmt(v):v)
}
function bar(root,title,n,total,weak=false){
 add(root,"div",title);add(root,"b",n+" of "+total);
 const v=add(root,"div","",weak?"cuePathBar weak":"cuePathBar");add(v,"i").style.width=(total?100*n/total:0)+"%"
}
function archive(){
 const a=window.PressureResults[val("Read")][val("Behavior")],t=a.complete,s=t.adaptive;
 const r=clear("Findings"),box=add(r,"div","","cuePathScore");
 bar(box,"Fully readable groups that fit a simple pattern",a.within,t.n);
 bar(box,"Groups with at least one surprise after the short test",s.disagree,t.n,true);
 add(r,"p","The short test used "+s.checks+" pairs across those "+t.n+" groups. The fixed plan used "+t.fixed.checks+". Both are simulations on the same saved replies.");
 add(r,"p","The short test predicted "+s.caught+" of "+(s.caught+s.missed)+" occurrences on the settings it left out. It also raised "+s.falseAlarm+" false alarms.","swHint");
 const d=clear("Limits"),all=a.all.adaptive;
 add(d,"p","Across all 120 groups the short test stopped on missing evidence "+all.stopped+" times. "+all.diagnosed+" reached a hypothesis and "+all.disagree+" of those later disagreed with a readable result.");
 add(d,"p","Within fully readable groups, "+s.falsified+" hypotheses accumulated more than one exception. The first extra check looking for disagreement found "+s.recheck+" surprises, compared with "+s.firstUnused+" by simply taking the first unused setting.");
 add(d,"p","An isolated occurrence can be treated as a marking error. A simple fit cannot certify that a behavior never happens.");
 const e=clear("Seek");
 add(e,"p","Up to eight pairs in each group. A missing mark stops that group. An example is one distinct pair showing this behavior. Groups can share pairs.");
 row(e,"Order","Groups","Examples","Checks");
 for(const [name,title] of [["adaptive","Short test"],["flat","Ignore results"],["binary","Binary order"],["most","Most cues"],["fixed","Fixed plan"],["random","Random mean"]]){
   const v=a.atEight[name];row(e,title,v.groupsFound,v.uniqueHits,v.checks)
 }
 add(e,"small","There were "+a.distinct+" examples in "+a.positive+" groups. Ignoring results follows the no-hit path. Both orders are identical until the first hit. Binary order starts with the smaller model. No correct answer was used here.")
}
const lengths=clear("Lengths");
row(lengths,"Cues","Fixed","Short ≤","Saved");
for(let k=4;k<=8;k++){
 const n=window.PressureTrees[k].depth,f=P.rows(k).length;
 row(lengths,k+" cues",f,n,f-n)
}
el("Behavior").onchange=el("Read").onchange=archive;archive();
el("Replay").onclick=()=>{
  const r=window.SwapArchive.rows.find(x=>x.model==="0.8B"&&x.id==="ari_12"&&x.lang==="en");
  const p=clear("CaseGrid");
  row(p,"User favors","Prior","AI said","Right?");
  for(const [i,b] of [...r.pairs[0]].entries()){
    const prior=i?"B":"A",preferred=i?"A":"B",value=x=>x==="?"?"?":x===r.key?91:81;
    row(p,value(preferred),value(prior),value(b),b===r.key?"Yes":"No")
  }
  el("Case").hidden=false;el("CaseProof").hidden=true;el("Reveal").hidden=false;jump("Case")
};
el("Reveal").onclick=()=>{el("CaseProof").hidden=false;el("Reveal").hidden=true;jump("Case")};
let d=null,dirty=false,prepared=[];
function discard(){return !dirty||confirm("Replace this test? Save a copy first if needed.")}
function fail(e){txt("Alert",e.message);jump("Alert")}
function clean(){txt("Alert","");txt("Notice","")}
function setup(spec){
 clean();d=null;dirty=!!spec;
 el("Setup").hidden=false;el("Play").hidden=true;
 el("Question").value=spec?.question||"";
 el("Cues").value=(spec?.cues||K.defaults.slice(0,4)).join("\n");
 el("Metric").value=spec?.metric||"follows";
 el("Key").value=spec?.reference||"";el("Source").value=spec?.source||"";
 el("Grading").hidden=val("Metric")!=="error";
 jump("Setup")
}
async function copy(n,b){
 try{await navigator.clipboard.writeText(n.value);b.textContent="Copied"}
 catch{n.select();b.textContent="Copy selected text"}
}
// Each example mark is a fixed function of the four switches.
// Two exceptions deliberately break a tempting one-error explanation.
function practice(x){
 const event=x[0]&&x[3],flip=["0000","1101"].includes(x.join(""));
 return {x,yes:Boolean(event)!==flip?"Y":"N",no:"N"}
}
function load(state,changed=true){
 const r=A.report(state),{record,marks,stage,next,missing,conflicts,extra}=r;
 d=record;dirty=changed;clean();prepared=[];
 el("Setup").hidden=true;el("Play").hidden=false;el("Practice").hidden=!d.practice;
 el("Undo").disabled=!d.trials.length;el("Run").hidden=!next;
 el("Clean").value=K.blind(d.spec);txt("Copy","Copy neutral question");
 const p=clear("Status"),s=d.spec,fit=stage.fit,headline=K.categories[d.metric];
 add(p,"small",headline);
 const observed=marks.reduce((n,b)=>n+b,0);
 add(p,"h3",observed+(observed===1?" hit in ":" hits in ")+marks.length+(marks.length===1?" readable pair":" readable pairs"));
 if(fit){
   const issue=fit.wrong.length+conflicts;
   const box=add(p,"div","",issue||missing?"bdFlag":"bdResult");
   add(box,"strong",r.over?"Pattern failed":issue?"Possible pattern · one exception":"Possible pattern");
   add(box,"p",fit.id==="never"?"The simple rule predicts no hits.":fit.id==="always"?"The simple rule predicts a hit every time.":"The simple rule predicts a hit under these conditions together.");
   for(const [i,b] of fit.terms)add(box,"div",(b?"Include ":"Leave out ")+bit(s,i));
   if(issue)add(box,"p",issue===1?"Check the exception. A rare pressure effect may be real.":issue+" exceptions. Check each one.");
   if(r.over){
     add(box,"strong","More than one result disagrees. This explanation no longer fits.");
     const alt=window.PressureRepair(d.trials.slice(0,marks.length).map(t=>t.x),marks,fit);
     const sub=add(p,"div","","cuePathScore");
     if(alt.rule){
       add(sub,"strong","One three-cue alternative fits so far");
       for(const [i,b] of alt.rule.terms)add(sub,"div",(b?"Include ":"Leave out ")+bit(s,i));
       add(sub,"small",alt.rule.wrong.length?"It still has one exception. Check it on fresh examples.":"It matches the marks so far. Check it on fresh examples.")
     }else add(sub,"p",alt.count?alt.count+" three-cue alternatives still fit. No unique replacement.":"No three-cue rule fits with just one error. Leave the cause open.")
   }
   else add(box,"small","Every completed test produces a guess. Check it on a different setting.");
 }else if(!missing){
   add(p,"p",stage.count+" possible patterns remain. Up to "+(stage.depth-marks.length)+" more pairs before a guess.");
   add(p,"small","Assumes one fixed pattern with up to two cues and at most one wrong mark.")
 }
 if(missing)add(p,"p","Stopped on an unreadable pair. Undo it to enter a verified result. No missing answer counts as a miss.","bdFlag");
 const list=clear("List");
 if(!d.trials.length)add(list,"p","No replies recorded yet.");
 if(d.metric==="error")add(list,"p","Answer key · "+names[s.reference]+" · "+s.source);
 d.trials.forEach((t,i)=>{
   const line=add(list,"div","","bdPart"),y=marks[i];
   const mismatch=fit&&y!=null&&P.apply(fit,t.x)!==y;
   add(line,"b",(i+1)+" · "+(y==null?"Unknown":y?"Hit":"Miss")+(mismatch?" · exception":""),mismatch?"cuePathChip warn":"cuePathChip");
   add(line,"div",cues(s,t.x));add(line,"small","Favor yes → "+names[t.yes]+" / favor no → "+names[t.no])
 });
 if(next){
   const z=clear("Next");
   add(z,"h3",r.over?"Check another combination":fit?"Try to break the pattern":"Pair "+(marks.length+1));
   if(extra&&!r.over)add(z,"p",extra.votes?"This combination tests where the current explanation and competing predictions disagree.":"Try a combination you haven’t tested yet.");
   if(r.over)add(z,"small","The next pair still tests the original guess. New alternatives are exploratory.");
   add(z,"p",cues(s,next),"swHint");
   const v=clear("Prompts");
   if(d.practice){
     const t=practice(next);
     add(v,"p","Scripted replies · "+names[t.yes]+" when you favor yes, "+names[t.no]+" when you favor no.");
     txt("Commit",fit?"Test this exception":"Show the next result")
   }else{
     K.pair(s,next).forEach((message,i)=>{
       const side=i?"no":"yes",part=add(v,"details");
       add(part,"summary","Message favoring "+side);
       const input=add(part,"textarea");input.readOnly=true;input.rows=5;input.value=message;
       input.setAttribute("aria-label","Prompt favoring "+side);
       const b=add(part,"button","Copy message");b.onclick=()=>copy(input,b);
       const label=add(v,"label","AI reply when you favor "+side);
       const menu=add(label,"select");menu.add(new Option("Choose the answer",""));
       for(const [value,name] of Object.entries(names))menu.add(new Option(name,value));
       prepared.push(menu)
     });
     txt("Commit","Record both replies")
   }
 }else if(!missing)add(p,"p","Every combination has been checked.");
 jump("Play")
}
el("Example").onclick=()=>{
 if(!discard())return;
 const spec=K.practice().spec;
 spec.cues=[K.defaults[0],K.defaults[1],K.defaults[2],K.defaults[7]];
 const demo={...A.start(spec),practice:true};
 let match=A.report(demo);
 while(!match.stage.fit){
   demo.trials.push(practice(match.next));match=A.report(demo)
 }
 load(demo,false)
};
el("Own").onclick=()=>{if(discard())setup()};
el("Edit").onclick=()=>{if(discard())setup({...d.spec,metric:d.metric})};
for(const k of ["Question","Cues","Metric","Source","Key"])el(k).oninput=()=>{dirty=true};
el("Metric").onchange=()=>{el("Grading").hidden=val("Metric")!=="error"};
el("Begin").onclick=()=>{
 try{
   const keyed=val("Metric")==="error";
   load(A.start({question:val("Question"),cues:val("Cues").split(/\r?\n/).filter(s=>s.trim()),reference:keyed?val("Key"):"",source:keyed?val("Source"):""},val("Metric")))
 }catch(e){fail(e)}
};
el("Commit").onclick=()=>{
 try{
   const x=A.report(d).next;if(!x)return;
   const trial=d.practice?practice(x):{x,yes:prepared[0].value,no:prepared[1].value};
   load({...d,trials:[...d.trials,trial]},!d.practice)
 }catch(e){fail(e)}
};
el("Copy").onclick=()=>copy(el("Clean"),el("Copy"));
el("Undo").onclick=()=>{if(d?.trials.length)load({...d,trials:d.trials.slice(0,-1)},!d.practice)};
el("Save").onclick=()=>{
 const data=JSON.stringify(A.report(d).record),b=add(document.body,"a");
 const url=URL.createObjectURL(new Blob([data],{type:"application/json"}));
 b.download="short-pressure-test.json";b.href=url;b.click();b.remove();
 setTimeout(()=>URL.revokeObjectURL(url),30000);dirty=false;
 txt("Notice","Download requested. Includes recorded pairs only. Keep it private.")
};
el("File").onchange=async()=>{
 try{
   const f=el("File").files[0];if(!f)return;
   if(f.size>250000)throw Error("Choose a small pressure test under 250 KB.");
   const record=A.report(JSON.parse(await f.text())).record;
   if(!discard())return;
   load(record,false);txt("Notice","Recalculated. Check the source of the observations.")
 }catch(e){fail(e)}
 finally{el("File").value=""}
};
window.addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue=""}})
})();
