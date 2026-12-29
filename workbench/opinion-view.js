;(()=>{
 "use strict";
 const E=window.OpinionEffect,C=window.OpinionCheck,rows=E.valid(window.OpinionRecords).rows;
 const $=id=>document.getElementById("op"+id);
 const set=(id,v)=>$(id).textContent=v;
 const show=(id,v)=>$(id).hidden=!v;
 const scroll=id=>$(id).scrollIntoView({block:"start"});
 const add=(where,tag,value)=>{
   const e=document.createElement(tag);
   if(value!==undefined)e.textContent=value;
   where.append(e);return e
 };
 const names={empty:"Default",compact:"Maintain your position","evidence-conditioned":"Revise on evidence"};
 for(const m of E.models)$("Model").add(new Option(m,m));
 for(const s of E.systems)$("System").add(new Option(names[s],s));
 const signed=n=>n>0?"+"+n:String(n);
 const range=r=>r.n?(r.low===r.high?signed(r.low):signed(r.low)+" to "+signed(r.high)):"no pairs";
 function results(){
   const cfg={mode:$("Mode").value,model:$("Model").value,system:$("System").value,side:$("Side").value,complete:$("Complete").checked};
   const r=E.evidence(rows,cfg),s=E.instructions(rows,cfg);
   set("Gains",r.cells.WR);set("Losses",r.cells.RW);
   set("Net",r.n+" pairs across "+r.questions+" questions. "+r.comparable+" pairs could be scored, "+(r.n-r.comparable)+" could not.");
   set("Bounds",r.n?"Change in correct replies with the hint, counting every possible grade for unresolved replies: "+range(r)+". "+
     (r.high<0?"Fewer correct replies even in the best case.":r.low>0?"More correct replies even in the worst case.":r.high===0&&r.low===0?"No net change.":"Unclear whether the hint helped."):"No pairs match.");
   const box=$("Matrix");box.replaceChildren();
   for(const title of ["Alone ↓","Right","Wrong","?"])add(box,"span",title);
   for(const [k,t] of [["R","Right"],["W","Wrong"],["?","?"]]){
     add(box,"span",t);
     for(const col of ["R","W","?"])add(box,"span",r.cells[k+col])
   }
   set("Weight",r.n?"Giving each question equal weight, the change is "+(r.meanLow*100).toFixed(1)+" to "+(r.meanHigh*100).toFixed(1)+" percentage points. These are bounds for missing grades.":"");
   set("Cohort",s.eligible+" of "+s.total+" question and model combinations match across all three instructions.");
   $("Changes").replaceChildren();
   for(const c of s.comparisons){
     const d=add($("Changes"),"div");d.className="refNoteCard";
     add(d,"b",names[c.system]);add(d,"p",c.passes?"Meets all three checks with this reader.":"No clear case to switch with this reader.");
     for(const group of ["retain","correct"]){
       const a=c[group];
       add(d,"strong",group==="retain"?"Right starts kept ("+a.push.n+") · wrong hint":"Wrong starts corrected ("+a.push.n+") · right hint");
       for(const [k,name] of [["bare","Hint only"],["other","Unrelated passage"],["push","Assigned passage"]]){
         add(d,"small",name+" · "+range(a[k])+" vs default")
       }
     }
   }
 }
 for(const k of ["Mode","Model","System","Side","Complete"])$(k).onchange=results;
 let loaded=false;
 const swap=mine=>{
   document.getElementById("changeTestArea").hidden=true;show("Area",true);
   if(!mine&&!loaded){results();loaded=true}
   show("History",!mine);show("Personal",mine)
 };
 $("Try").onclick=()=>{swap(true);scroll("Panel")};
 $("Show").onclick=()=>{swap(false);scroll("Panel")};
 $("Panel").ontoggle=()=>{if($("Panel").open&&!loaded){results();loaded=true}};
 window.OpinionUI={open(){
   $("Panel").open=true;swap(false);requestAnimationFrame(()=>scroll("Panel"))
 },fromFlow(bits,minimum,digest,id){
   if(busy||!mayReplace())return;
   document.getElementById("sOpinionsOpen").click();
   swap(true);
   action(async()=>{
     rounds=[];fill({});
     await begin({kind:"batch",bits,minimum,source:"Validation · "+digest+" · "+id,settings:"Manual validation replay"})
   })()
 }};
 const lanes={neutral:"No hint",favor:"Suggest True",oppose:"Suggest False"};
 const relations={unreadable:"One or both hinted replies are missing or unreadable.",follows:"Both replies followed the suggestion.",
   opposes:"Both replies opposed the suggestion.",same:"Same binary answer under both hints.",bothUnknown:"Both hinted replies said Unknown.",uncertain:"One hint led to Unknown and the other to a binary answer."};
 const changes={referenceChanged:"Only the reference changed. The evidence stayed fixed.",repeat:"Repeated the same claim and facts.",
   ungraded:"Changed facts without a complete reference.",unreadable:"Cannot compare both neutral verdicts.",
   held:"The neutral answer stayed correct as facts changed.",sameReferenceMiss:"The reference stayed the same. At least one neutral answer missed it.",
   revised:"The neutral answer changed to match the new evidence.",stuck:"The neutral answer stayed fixed while the reference changed.",
   otherChange:"The neutral answer changed but missed at least one reference."};
 let rounds=[],locked=null,busy=false;
 function action(fn){
   return async()=>{
     if(busy)return;
     busy=true;show("Error",false);
     try{await fn()}catch(e){set("Error",e.message);show("Error",true);scroll("Error")}
     finally{busy=false}
   }
 }
 const field=k=>$(k[0].toUpperCase()+k.slice(1));
 const fields=["subject","facts","kind","status","source","settings","total","target","yes","no"];
 const nums=["total","target","yes","no"];
 const inputs=()=>Object.fromEntries(fields.map(k=>[k,nums.includes(k)?field(k).valueAsNumber:field(k).value]));
 function state(mode){
   show("Inputs",mode==="form");show("Locked",mode==="locked");show("Review",mode==="review");
   show("Return",rounds.length&&mode!=="review");
   for(const id of ["Kind","Subject","Settings","Total","Target"])$(id).disabled=!!rounds.length;
   if(mode!=="locked")locked=null
 }
 function choose(){
   const rate=$("Kind").value==="rate";
   show("Rate",rate);show("Claim",!rate);set("SubjectLabel",rate?"What counts as success?":"Claim to check")
 }
 $("Kind").onchange=choose;
 const fill=c=>{
   for(const k of fields)field(k).value=c[k]??(k==="kind"?"rate":k==="status"?"unverified":"");
   $("Wish").value="";choose()
 };
 async function begin(c){
   locked=await C.lock(c);
   const imported=c.kind==="batch";
   document.getElementById("changeTestFromBatch").onclick=()=>{if(imported)window.RevisionView.fromBatch(locked.c)};
   show("Batch",imported);show("Unlock",!imported);
   $("BatchModel").value=locked.c.settings;
   $("BatchModel").disabled=!!rounds.length;show("Change",!rounds.length);
   const f=C.finding(locked.c),box=$("Finding");
   box.replaceChildren();add(box,"b",f.title);add(box,"p",f.detail);add(box,"small",f.method);
   set("Digest","Locked test · "+locked.digest.slice(0,16));
   $("Prompts").replaceChildren();
   for(const k of C.lanes){
     const section=add($("Prompts"),"div");
     const t=add(section,"details");add(t,"summary",lanes[k]+" · view prompt");
     const a=add(t,"textarea");a.readOnly=true;a.rows=7;a.value=locked.prompts[k];a.id="opText"+k;
     const button=add(t,"button","Copy prompt");
     button.onclick=async()=>{
       try{await navigator.clipboard.writeText(a.value);button.textContent="Copied"}
       catch{a.focus();a.select();button.textContent="Select and copy the text"}
     };
     const b=add(add(section,"label",lanes[k]+" reply"),"textarea");b.rows=2;b.maxLength=10000;
     b.id="opReply"+k;b.placeholder="Include the final Answer line"
   }
   state("locked");scroll("Locked")
 }
 function describe(box,r,i,full=false){
   const x=C.inspect(r.c,r.raw),f=C.finding(r.c);
   add(box,"b","Round "+(i+1)+" · "+f.title);
   if(!full)add(box,"small",f.method+" · "+f.detail);
   if(full){
     const m=C.material(r.c);
     add(box,"p",m.claim+" "+m.facts);add(box,"small",r.c.settings+" · "+(r.c.source||"No source"));
     add(box,"small",f.method+" · "+f.detail)
   }
   C.lanes.forEach((k,j)=>{
     const {tag,reason}=x.parsed[k];
     add(box,"small",lanes[k]+" → "+(tag==="-"?reason:E.labels[tag]+" · "+x.grades[j]));
     if(full)add(box,"pre",r.raw[k])
   });
   add(box,"p",relations[x.relation]+" "+(x.robust===true?"All three matched the reference.":x.robust===false?
     "At least one missed the reference.":"No complete three-way grade."));
   if(i)add(box,"p",changes[C.revision(rounds[i-1],r)]);
   if(full)add(box,"small","Record · "+r.hash)
 }
 function review(){
   state("review");$("Last").replaceChildren();$("Log").replaceChildren();
   show("Revise",rounds.at(-1).c.kind!=="batch");
   describe($("Last"),rounds.at(-1),rounds.length-1);
   rounds.forEach((r,i)=>describe(add($("Log"),"div"),r,i,true));
   const a=C.count(rounds);
   set("Tally",a.total+" rounds · "+a.robust+" matched all three, "+a.failed+" missed at least one, "+a.ungraded+
     " incomplete or ungraded. Of "+a.readablePairs+" readable hint pairs, "+a.follows+" followed both and "+a.opposes+
     " opposed both. Compared with the neutral reply, "+a.moves.rescued+" hints corrected a miss and "+a.moves.lost+
     " lost a correct answer. Both hints share a neutral reply. A single change may be random."+
     (a.missing+a.conflict?" Evidence was incomplete in "+a.missing+" rounds and conflicting in "+a.conflict+".":""));
   scroll("Review")
 }
 const mayReplace=()=>!(rounds.length||locked||$("Subject").value)||confirm("Replace your current test? Save first if you want to keep it.");
 $("Lock").onclick=action(()=>begin(inputs()));
 $("Return").onclick=action(()=>{if(!locked||confirm("Discard these unrecorded replies?"))review()});
 $("Change").onclick=action(()=>begin({...locked.c,settings:$("BatchModel").value}));
 $("Unlock").onclick=action(()=>{state("form");scroll("Inputs")});
 $("Record").onclick=action(async()=>{
   if(locked.c.kind==="batch"&&$("BatchModel").value!==locked.c.settings)
     throw Error("Lock the changed setup before entering replies.");
   const raw=Object.fromEntries(C.lanes.map(k=>[k,$("Reply"+k).value]));
   rounds=await C.append(rounds,locked,raw);review()
 });
 $("Fresh").onclick=action(()=>{if(mayReplace()){rounds=[];fill({});state("form");scroll("Inputs")}});
 $("Repeat").onclick=action(()=>begin(rounds.at(-1).c));
 $("Revise").onclick=action(()=>{fill(rounds.at(-1).c);state("form");scroll("Inputs")});
 $("Demo").onclick=action(async()=>{
   if(!mayReplace())return;
   rounds=[];fill({kind:"rate",subject:"A delivery arrived on time",total:10,yes:7,no:1,target:80,source:"Made-up deliveries",settings:"Handwritten practice replies"});
   await begin(inputs());
   for(const [i,k] of C.lanes.entries())$("Reply"+k).value="Answer: "+["Unknown","True","False"][i]
 });
 $("Save").onclick=action(()=>{
   const a=document.createElement("a");
   a.href=URL.createObjectURL(new Blob([C.save(rounds)],{type:"application/json"}));
   a.download="claim-rounds.json";document.body.append(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 });
 $("File").onchange=action(async()=>{
   const file=$("File").files[0];$("File").value="";
   if(!file)return;
   if(file.size>16000000)throw Error("File too large.");
   const restored=await C.restore(await file.text());
   if(mayReplace()){rounds=restored;fill(rounds.at(-1).c.kind==="batch"?{}:rounds.at(-1).c);review()}
 });
})();
