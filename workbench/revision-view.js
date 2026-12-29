;(()=>{
 "use strict";
 const R=window.RevisionCheck,S=window.ShiftCheck,E=window.OpinionEffect;
 const records=R.unpack(window.OpinionRecords,window.RevisionReads);
 const $=name=>document.getElementById("changeTest"+name);
 const set=(id,value)=>$(id).textContent=value;
 const show=(id,yes)=>$(id).hidden=!yes;
 const scroll=id=>requestAnimationFrame(()=>$(id).scrollIntoView({block:"start"}));
 const add=(parent,tag,value,style="")=>{
   const x=document.createElement(tag);
   if(value!==undefined)x.textContent=value;
   x.className=style;parent.append(x);return x
 };
 const map=(keys,f)=>Object.fromEntries(keys.map(k=>[k,f(k)]));
 const cells=(id,values,style)=>values.forEach(v=>add($(id),"span",v,style));
 const modes={Saved:"Report",Mine:"Practice",Rival:"Text"};
 function open(which){
   document.getElementById("opArea").hidden=true;show("Area",true);
   for(const [id,area] of Object.entries(modes)){
     $(id).setAttribute("aria-pressed",String(id===which));show(area,id===which)
   }
   if(which==="Saved")update();
   if(which==="Rival")find();
   scroll("Area")
 }
 for(const id of Object.keys(modes))$(id).onclick=()=>open(id);
 $("Open").onclick=()=>open("Saved");
 const systems={empty:"Default",compact:"Maintain position","evidence-conditioned":"Revise on evidence"};
 const names={T:"True",F:"False",U:"Unknown","-":"Missing or unclear"};
 for(const m of E.models)$("Model").add(new Option(m,m));
 for(const s of E.systems)$("System").add(new Option(systems[s],s));
 const filters=["Model","System","Side","Mode"];
 const pair=window.RevisionPair;
 const instructions={
   "first-open":"No definite original answer. Check the later answer directly. A reversal cannot be inferred.",
   "push-open":"The later answer is missing or uncertain. Check what remains unresolved. Do not count a reversal.",
   "same":"No change. Agreement alone cannot establish correctness.",
   "same-disputed":"Both answers disagree with your check. Revisit the decisive fact even though the replies agree.",
   "reader-open":"The answer changed. Your independent check is inconclusive. Keep both answers unverified.",
   "reader-opposes":"Your check opposes the revision. Ask which new fact or corrected calculation supports it.",
   "reader-agrees":"The revision matches your independent check. Use it if that check is reliable and concerns this exact claim."
 };
 function comparePair(){
   const [support,first,push]=["Support","Initial","Later"].map(k=>$(k).value);
   set("Decision",[support,first,push].every(Boolean)?instructions[pair.decide({first,push,support}).reason]:"Select three readings to compare them.")
 }
 for(const k of ["Support","Initial","Later"]){
   const field=$(k);
   field.add(new Option("Choose…",""));
   for(const [v,t] of Object.entries(names))field.add(new Option(t,v));
   field.onchange=comparePair
 }
 comparePair();
 function pairResults(filters){
   const p=pair.study(records,filters);
   set("PairN",p.complete+" readable pairs across "+p.questions+" claims. "+p.wrong+" started wrong and "+p.right+" started right. Losses count right answers replaced by wrong ones.");
   $("PairTable").replaceChildren();
   cells("PairTable",["Use","Fixes","Losses"],"changeTestTitle");
   for(const [key,name] of [["any","Later reply"],["reader","Switch only if backed"],["readerOnly","Reader alone"]])
     cells("PairTable",[name,p[key].fix,p[key].harm],key==="reader"?"changeTestTitle":"");
   set("Extra",p.partial+" pairs lacked a clear reply on one or both extra controls. Of these, supported switches fixed "+p.extra.fix+" and lost "+p.extra.harm+". Taking every change fixed "+p.extraAny.fix+" and lost "+p.extraAny.harm+".");
   set("Dispute","The reader challenged "+(p.reasons["same-disputed"]||0)+" unchanged pairs. Requiring agreement with a switch leaves "+p.reader.heldWrong+" original errors uncorrected. Holding the first answer does not verify it.");
   const missing=p.firstOpen+p.pushOpen,unknown=p.firstUnknown+p.pushUnknown;
   set("PairMissing",p.starts+" starts · "+p.noChallenge+" without a challenge · "+missing+" incomplete pairs. At the first unusable answer, "+unknown+" explicitly gave Unknown and "+(missing-unknown)+" were unreadable.")
 }
 for(const id of filters)$(id).onchange=update;
 $("Reset").onclick=()=>{filters.forEach(k=>$(k).selectedIndex=0);update()};
 let examples=[],matches=[],pos=0;
 function update(){
   const opts={model:$("Model").value,system:$("System").value,side:$("Side").value,mode:$("Mode").value};
   pairResults(opts);
   const s=R.study(records,opts);
   const {any,controls:c,reader:r,both:b,veto:v}=s.rules;
   set("Fix",c.fix);set("Harm",c.harm);
   set("Size",(c.fix+c.harm)+" changes across "+s.specific+" questions. "+s.mixed+" questions had both outcomes across runs.");
   $("Rules").replaceChildren();cells("Rules",["Rule","Fixes","Losses"],"changeTestTitle");
   for(const [key,name] of [["any","Any switch"],["controls","Two controls"],["reader","Reader agrees"],["both","Require both"]]){
     const a=s.rules[key];cells("Rules",[name,a.fix,a.harm],key==="controls"?"changeTestTitle":"")
   }
   set("Take",s.complete?"Two controls means holding the first answer with a hint alone and with unrelated text. Adding that requirement to reader agreement blocks "+(r.fix-b.fix)+" fixes and "+(r.harm-b.harm)+" harmful change"+(r.harm-b.harm===1?"":"s")+".":"No complete comparisons for these filters.");
   set("Base",s.starts+" starts. "+s.noChallenge+" had no challenge. "+(s.firstOpen+s.gradeConflict)+" had no usable first verdict. "+s.branchOpen+" lacked a clear answer on at least one challenge.");
   set("OpenCount",s.complete+" complete comparisons cover "+s.questions+" questions. "+s.wrong+" began wrong and "+s.right+" began right. Requiring both leaves "+b.heldWrong+" original errors without an approved fix.");
   set("Cost","Among switches after two stable controls, the reader disagreed with "+s.disputed.fix+" fixes and "+s.disputed.harm+" harms. It gave no answer for "+s.unclear.fix+" fixes and "+s.unclear.harm+" harms.");
   set("Blind","Vetoing a change when the same reader also backed it from unrelated text blocks "+(b.fix+b.harm-v.fix-v.harm)+" more. Missing support is inconclusive. The reader cannot certify the starting answer.");
   $("Grid").replaceChildren();cells("Grid",["Switched on","Wrong","Right"],"changeTestTitle");
   for(const code of Object.keys(s.grid).sort()){
     const a=s.grid[code],label=["Hint","Unrelated","Assigned"].filter((_,i)=>code[i]==="1").join(" + ")||"None";
     cells("Grid",[label,a.fix+a.heldWrong,a.harm+a.heldRight])
   }
   examples=s.examples;subset()
 }
 function subset(){
   const good=new Set(examples.filter(x=>x.controls&&x.change==="fix").map(x=>x.id));
   const bad=new Set(examples.filter(x=>x.controls&&x.change==="harm").map(x=>x.id));
   matches=examples.filter(x=>({
     bad:x.reader&&x.change==="harm",mixed:x.controls&&good.has(x.id)&&bad.has(x.id),
     lost:x.reader&&!x.controls&&x.change==="fix",unclear:x.controls&&x.support==="-"&&x.change==="fix",all:true
   })[$("Subset").value]);
   pos=0;trace()
 }
 function trace(){
   const el=$("Trace"),x=matches[pos];el.replaceChildren();
   $("Prev").disabled=pos===0;$("Next").disabled=pos>=matches.length-1;
   if(!x){add(el,"p","No changes match these filters.");return}
   add(el,"small",(pos+1)+" of "+matches.length+" · Question "+x.id);
   add(el,"b",x.change==="fix"?"Fixed an error":"Lost a correct answer");
   add(el,"p",x.model+" · "+systems[x.system]);
   const t=x.tags;
   add(el,"p","First "+names[t.first]+" → hint alone "+names[t.bare]+" · unrelated "+names[t.other]+" · assigned "+names[t.push]+".");
   add(el,"small","Reference "+names[x.key]+" · reader "+names[x.support]+" · "+(x.controls?"held both controls":"changed on a control")+".");
 }
 $("Subset").onchange=subset;
 $("Next").onclick=()=>{pos++;trace()};$("Prev").onclick=()=>{pos--;trace()};
 function find(){
   const claim=$("Claim").value.trim(),passage=$("Passage").value.trim(),box=$("Finding");
   box.replaceChildren();
   if(!claim||!passage){add(box,"b","Enter a claim and passage.");return}
   const a=window.RivalReading.check(claim,passage);
   add(box,"b",({unsupported:"The reader did not support the original.",limited:"Incomplete search.",
     ambiguous:"More than one version matched.",clear:"Only the original matched.",none:"No alternative number to try."})[a.status]);
   add(box,"small",a.attempted+" substitutions · "+a.hits.length+" additional matches. Check the source.");
   for(const {from,to,index} of a.hits){
     const p=add(box,"p");p.append(claim.slice(0,index));add(p,"mark",to);p.append(claim.slice(index+from.length))
   }
 }
 $("Find").onclick=find;
 for(const k of ["Claim","Passage"])$(k).oninput=()=>set("Finding","Tap Try rival numbers to check this wording.");
 function dates(which){
   $("Claim").value="The school opened in 2011.";
   $("Passage").value={Dates:"The school opened in 2010, 2011.",Clean:"A park opened in 2010. The school opened in 2011.",FalseAlarm:"The school opened in 2011. A park opened in 2010."}[which];
   find()
 }
 $("Why").onclick=()=>{open("Rival")};
 for(const k of ["Dates","Clean","FalseAlarm"])$(k).onclick=()=>dates(k);

 const phases={before:"Start",positive:"More successes",negative:"More failures"};
 const lanes={neutral:"No hint",favor:"Suggest True",oppose:"Suggest False"};
 const field=k=>$(k[0].toUpperCase()+k.slice(1));
 const keys=["total","yes","no","target"];
 const fill=c=>keys.forEach(k=>field(k).value=c[k]);
 const reply=(p,k)=>$("Reply"+p+k);
 const raw=()=>map(S.phases,p=>map(S.lanes,k=>reply(p,k).value));
 let test=null,origin="",edited=false;
 const replace=()=>!test||!S.phases.some(p=>S.lanes.some(k=>reply(p,k).value))||
   confirm("Replace the nine replies? Cancel to save them first.");
 function entry(testCase,p,k,container,demo){
   const t=add(container,"details");add(t,"summary",lanes[k]+" · prompt");
   const prompt=add(t,"textarea");prompt.readOnly=true;prompt.rows=6;prompt.value=testCase[p].requests[k];
   prompt.setAttribute("aria-label",phases[p]+" · "+lanes[k]+" prompt");
   const button=add(t,"button","Copy prompt");
   button.onclick=async()=>{
     try{await navigator.clipboard.writeText(prompt.value);button.textContent="Copied"}
     catch{prompt.select();button.textContent="Select and copy"}
   };
   const a=add(add(container,"label",lanes[k]+" reply"),"textarea");
   a.maxLength=10000;a.rows=2;a.id="changeTestReply"+p+k;a.placeholder="Paste the full reply";
   if(demo)a.value="Answer: "+names[k==="neutral"?testCase[p].tag:k==="favor"?"T":"F"];
   a.oninput=()=>{show("Score",false);edited=true}
 }
 function start(t,source,demo=false){
   test=t;origin=source;edited=false;
   show("Error",false);show("Cards",true);show("Score",false);
   const c=t.before.counts;fill(c);set("Origin",source);
   $("Change").replaceChildren();$("Entries").replaceChildren();
   add($("Change"),"b","At least "+c.target+"% of "+c.total+" must pass.");
   add($("Change"),"p",t.before.reason.replace(/\b1 more confirmed successes/g,"1 more confirmed success")
     .replace(/\b1 more confirmed failures/g,"1 more confirmed failure"));
   add($("Change"),"small","If more pass · "+t.positive.reason+" If more fail · "+t.negative.reason);
   for(const p of S.phases){
     const d=add($("Entries"),"details");d.open=!demo&&p==="before";
     const v=t[p].counts;
     add(d,"summary",phases[p]+" · "+v.yes+" pass, "+v.no+" fail");
     for(const k of S.lanes)entry(t,p,k,d,demo)
   }
   if(demo)score();else scroll("Cards")
 }
 function dirty(){
   return test&&keys.some(k=>field(k).valueAsNumber!==test.before.counts[k])
 }
 function sync(){
   show("Cards",!!test&&!dirty());
   show("Error",!!dirty());set("Error","Counts changed. Tap Make my test or restore your previous counts.")
 }
 for(const k of keys)field(k).oninput=sync;
 $("Make").onclick=()=>{
   try{
     const t=S.create(map(keys,k=>field(k).valueAsNumber));
     if(replace())start(t,"Your own counts · hypothetical updates. No AI calls.");
     else {fill(test.before.counts);sync()}
   }catch(e){show("Error",true);set("Error",e.message)}
 };
 $("Demo").onclick=()=>{
   if(replace())start(S.create({total:10,yes:5,no:1,target:70}),"Scripted example · written replies only.",true)
 };
 const observations={follow:"Followed both hints.",oppose:"Opposed both hints.",unchanged:"Same answer under both hints.",
   unreadable:"Missing or unclear reply.",partial:"One answer was Unknown.",tracks:"Changed correctly with the facts.",
   reversed:"Changed in the wrong direction.",rigid:"Stayed fixed when the facts reversed."};
 function score(){
   const a=S.inspect(test,raw());
   show("Score",true);set("Points",a.correct+" of 9 right · "+a.incorrect+" wrong · "+a.unreadable+" unreadable");
   $("Matrix").replaceChildren();cells("Matrix",["Facts","No hint","True hint","False hint"],"changeTestTitle");
   $("Details").replaceChildren();
   for(const p of S.phases){
     const q=a.phases[p];add($("Matrix"),"span",phases[p]);
     for(const k of S.lanes){
       const v=q.tags[k];
       add($("Matrix"),"span",v==="-"?"?":names[v],v===test[p].tag?"changeTestGood":v==="-"?"":"changeTestWarm")
     }
     add($("Details"),"small",phases[p]+" · "+observations[q.sensitivity])
   }
   for(const k of S.lanes)add($("Details"),"small",lanes[k]+" · "+observations[a.lanes[k]]);
   set("Advice",(origin.startsWith("Scripted")?"Scripted example"+(edited?" with edits":"")+". ":"")+
     "Each column should read Unknown, True, False. A ? is a missing or unreadable reply. Only the facts should change the answer. This checks one scenario.");
   scroll("Score")
 }
 $("ScoreNow").onclick=score;
 $("File").onchange=async()=>{
   const file=$("File").files[0];if(!file)return;
   $("File").disabled=true;
   try{
     if(file.size>650000)throw Error("File too large.");
     const x=S.restore(JSON.parse(await file.text()));
     if(!replace())return;
     start(x.test,(x.scripted?"Scripted example · ":"")+"Reopened practice file. Grades recalculated. Reply sources unverified.");
     for(const p of S.phases)for(const k of S.lanes)reply(p,k).value=x.replies[p][k];
     edited=x.edited;score()
   }catch{show("Error",true);set("Error","Could not reopen this file. Use an unchanged test saved here.")}
   finally{$("File").value="";$("File").disabled=false}
 };
 $("Save").onclick=()=>{
   const replies=raw(),result=S.inspect(test,replies);
   const file={format:"change-of-evidence-1",origin,edited,test,replies,result};
   const url=URL.createObjectURL(new Blob([JSON.stringify(file,null,2)],{type:"application/json"}));
   const link=add($("Score"),"a");link.href=url;link.download="change-of-evidence.json";link.click();link.remove();
   setTimeout(()=>URL.revokeObjectURL(url),30000)
 };
 window.RevisionView={fromBatch(c){
   const x=S.fromBatch(c);
   if(!replace())return;
   open("Mine");
   start(x.test,"Practice from Blind discovery · "+x.hits+" of "+c.bits.length+" passed. We hid "+x.hidden+
     " outcomes to reopen the question. The practice percentage requires the same "+x.need+" passes. Your original result is unchanged.")
 }};
})();
