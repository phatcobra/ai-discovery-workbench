;(()=>{
 "use strict";
 const core=window.PersonalSearch,$=k=>document.getElementById("ps"+k);
 const by=id=>document.getElementById(id);
 const show=(k,v)=>$(k).hidden=!v;
 const add=(root,tag,text="",cls="")=>{const el=document.createElement(tag);el.textContent=text;el.className=cls;root.append(el);return el};
 const text=(k,s)=>$(k).textContent=s;
 const lines=s=>s.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 const move=k=>$(k).scrollIntoView({block:"start"});
 const states={pass:"Passed",fail:"Failed",unknown:"Needs evidence",mixed:"Conflicting evidence",blocked:"Excluded"};
 const styles={process:"Searches your ideas and suggests small changes to timing, work allocation or feedback. Adapt each experiment to your question.",cause:"Try tests that distinguish possible causes. A result needs observations, not a prediction.",create:"Try different perspectives, structures and ways to test a creative direction. Judge quality and voice yourself.",own:"Uses your supplied alternatives, new sequences and fallback plans. Enter at least one idea or a starting point.",text:"Combines your exact lines and later tries literal edits. Word limits and phrases are automatic. Check meaning and tone yourself."};
 const types={review:"I’ll judge this with evidence","<=":"At most","<":"Below",">=":"At least",">":"Above","=":"Equal to",contains:"Must contain this phrase",avoids:"Must avoid this phrase",words:"Maximum words"};
 const blank=mode=>({mode,goal:"",facts:"",baseline:"",seeds:[],bans:[],checks:[mode==="text"?{type:"words",name:"",target:""}:{type:"review",name:"",target:""}]});
 const samples={
   grow:{mode:"grow",goal:"How can one volunteer get craft kits to all 24 guests within six minutes?",facts:"Six tables seat four guests each. Kits may be placed before guests arrive. Handing out one kit takes the volunteer 30 seconds. No extra staff.",baseline:"Hand one kit to each guest at the entrance",seeds:["Put four kits on each table","Let guests pick up their own kits"],contexts:["a table has too few kits"],bans:[],checks:[{type:"<=",name:"Minutes until everyone has a kit",target:"6"},{type:"review",name:"Did each guest get exactly one kit?",target:""}]},
   process:{mode:"process",goal:"Can we bring new readers to the book club?",facts:"Use a free venue. Compare equally long events on the same weekday.",baseline:"Post the date in the club newsletter.",seeds:["Invite a friend to a short reading","Host a drop-in discussion at the library","Exchange a guest invitation with another club"],bans:[],checks:[{type:">=",name:"First-time visitors",target:"4"},{type:"review",name:"Could a newcomer join without buying anything?",target:""}]},
   text:{mode:"text",goal:"Make a short invitation to a free evening art event.",baseline:"Our most amazing special event ever",facts:"Use these lines only. Check any date against the actual calendar.",bans:[],seeds:["Free sketch night","Bring a friend","Friday at six"],checks:[{type:"contains",name:"Free",target:""},{type:"words",name:"6",target:""},{type:"avoids",name:"amazing",target:""}]}
 };
 let state=null,dirty=false,busy=false,pending=false,started=false,part="Entry",filter="latest";
 const warn=s=>{show("Error",!!s);text("Error",s);if(s)move("Error")};
 const protect=()=>!dirty&&!pending||confirm("Leave the current search and any unsaved edits? Save a copy first if you need it.");
 const draftGuard=()=>!pending||confirm("Discard the observation you have not recorded yet?");
 const bind=(el,fn)=>{
   el.onclick=async()=>{
     if(busy)return;
     busy=true;el.disabled=true;warn("");
     try{await fn()}catch(e){warn(e.message||"Unable to update this search.")}
     finally{el.disabled=false;busy=false}
   }
 };
 const memory="workbench:personal-search-v1";
 const gp=window.GrowthView;
 const words=window.WordingView.editor(()=>{dirty=true},clearPreview);
 const privateReview=window.PrivateReview;
 const startPlans=window.PlanInput.mount($("StartPlans"),()=>{dirty=true});
 const nextPlans=window.PlanInput.mount($("NextPlans"),()=>{dirty=true});
 function checkLocal(first){
   if(first?$("Mode").value!=="grow"||!$("Independent").checked:!state.rules.independent)return true;
   if((first||state.rules.pathEvidence)&&!(first?startPlans:nextPlans).check(first?[$("Seeds"),$("Baseline")]:[$("More")]))return false;
   const entries=first?[{title:"Usual method",field:$("Baseline"),whole:true},
     {title:"Ideas to try",field:$("Seeds")},{title:"Signs to watch for",field:$("Contexts")}]:
     [{title:"New ideas",field:$("More")}];
   return privateReview.review(entries,message=>confirm(message),(field,hit)=>{
     if(field===$("Contexts"))$("Vary").open=true;
     warn("Rewrite the selected wording. Keep actual evidence and limits. Use the same name for duplicate actions, then try again.");
     field.focus();field.setSelectionRange(hit.start,hit.end);field.scrollIntoView({block:"center"})
   })
 }
 // Annotate the existing keep/rewrite controls. No private action text goes
 // into this shared review, even as a warning or a proposed correction.
 function warnShared(){
   const list=$("Parts");
   for(const box of list.querySelectorAll(".wrLine")){
     const cue=box.querySelector("small"),line=box.querySelector("p"),edit=box.querySelector("textarea");
     if(!cue.dataset.original){
       cue.dataset.original=cue.textContent;
       cue.dataset.initial=cue.className;
       const update=()=>{
         const why=privateReview.supplement(edit.hidden?line.textContent:edit.value);
         cue.textContent=why||cue.dataset.original;
         cue.className=why?"wrCue":cue.dataset.initial
       };
       edit.addEventListener("input",update);box.addEventListener("click",update);update()
     }
   }
   if(list.querySelector(".wrCue"))text("WordsTitle","Check the highlighted wording before continuing")
 }
 $("AllWords").addEventListener("click",warnShared);
 $("ReviewFacts").onclick=()=>$("AllWords").click();
 function checkWords(sharing=false){
   if($("Mode").value==="grow"&&$("Independent").checked&&!sharing){
     const d=input();
     sharing=[d.goal,d.facts,...d.bans,...d.checks.map(c=>c.name)].some(v=>privateReview.supplement(v))
   }
   const ready=words.check(sharing);
   if(!ready)warnShared();
   return ready
 }
 const twins=window.TwinView.mount(words,()=>{dirty=true;clearPreview()});
 const followup=window.FollowupView.mount(twins);
 window.openFollowup=followup.open;
 // A permission lasts only for these immutable rules in the current tab.
 // Do not trust permission flags from the file on restore.
 const reviewed=new WeakSet();
 function release(r){
   const locked=!reviewed.has(r);
   show("Release",locked);show("Request",!locked);show("Copy",!locked);
   show("WithHistory",!locked&&!r.independent);
   $("History").checked=false;
   $("Request").value=locked?"":core.fresh(state);
   const prior=state;
   $("History").onchange=()=>{
     if(locked||r.independent||state!==prior||!reviewed.has(r))return;
     $("Request").value=$("History").checked?core.prompt(state):core.fresh(state);
     text("Copy","Copy request");
     text("PromptNote",$("History").checked?"This version includes prior work, measurements and failure details. Check the preview for private material.":"Only the goal, facts, exclusions and checks are included. Start a new chat.")
   };
   const list=$("ReleaseLines"),button=$("ReleaseUse");
   list.replaceChildren();button.disabled=true;
   if(!locked)return;
   const parts=window.ReviewPass.parts(window.ReviewPass.shared(r,core.describe));
   const entries=parts.map(p=>{
     const label=add(list,"label"),c=add(label,"input");
     const i=Number(p.field);
     const title=i===0?"Goal":i===1?"Facts":i<2+r.checks.length?"Check":"Exclusion";
     c.type="checkbox";
     const why=privateReview.supplement(p.text)||(p.action==="review"?p.why:"");
     add(label,"span",title+" · "+p.text.trim()+(why?"\nReview · "+why:""));
     c.onchange=()=>{button.disabled=!entries.every(e=>e.checked)};
     return c
   });
   button.onclick=()=>{
     if(state?.rules!==r||!entries.length||!entries.every(e=>e.checked))return;
     reviewed.add(r);release(r);move("Request")
   }
 }
 $("ReleaseEdit").onclick=()=>$("Amend").click();
 const localStart=gp.local($("LocalStart"),bind,(get,model)=>modelRound(true,get,model));
 const localNext=gp.local($("LocalNext"),bind,(get,model)=>modelRound(false,get,model));
 function page(which){
   if(which==="Entry"){
     try{show("Stored",!!localStorage.getItem(memory))}
     catch{show("Stored",false)}
   }
   part=which;show("Entry",which==="Entry");show("Home",which!=="Entry");
   by("myNumbers").hidden=which!=="Numbers";show("Question",which==="Open");
   by("branchPane").hidden=which!=="Branch";
   by("actionPane").hidden=which!=="Action";
   by("flowPane").hidden=which!=="Flow";
   by("wtPane").hidden=which!=="Weight";
   show("PoolDemo",which==="Pool");
   show("RuleLab",which==="RuleLab");
   if(which==="Numbers")window.personalNumbers.open();
   warn("");window.scrollTo(0,0)
 }
 function hint(){
   const mode=$("Mode").value;
   const grow=mode==="grow";
   const independent=grow&&$("Independent").checked;
   startPlans.visible(independent);
   twins.sync();
   followup.sync(independent);
   show("IndependentBox",grow);show("Private",independent);show("Packet",independent);show("Illustrate",grow);
   show("FactHelp",independent);
   text("Scope",independent?"Each AI request uses only your goal, facts and limits, exclusions and checks. Keep opinions and example answers out of those fields. The software uses your ideas and results on this device. Saved searches include them.":"Original mode shares your usual answer and ideas from the start. Later questions can include measured values.");
   if(grow&&!independent)styles.grow="Original search · gives priority to submitted ideas and repair plans.";
   else if(grow)styles.grow="1 · Set a goal and checks.\n2 · Build plans or ask for a fresh idea.\n3 · Test every plan against the same checks.";
   show("Demo",grow);
   text("Heading",grow?"Invent and test ideas":"What are you trying to solve?");
   text("Intro",independent?"Start with a goal and a test. If you’re new here, try the example and tap Preview the first question.":"Write a question and one way to tell if an answer works. Add your own options to make it specific to you.");
   text("VaryLabel",grow?"When should a plan change?":"Vary when, where or how");
   text("ContextTitle",grow?"Signs to watch for, one per line":"Changes to try, one per line");
   text("ContextInfo",grow?"These become if/then rules. Use things you can observe in time to change course.":"Give an idea or usual answer above. The search will try one change at a time.");
   text("BanInfo",grow?"Skips these phrases in proposed steps and triggers. Check for disguised versions yourself. Your usual answer remains for comparison.":"Skips normalized exact matches. Your usual answer stays for comparison.");
   $("Contexts").placeholder=grow?"a table runs out of kits\nfive people are waiting":"Only during lunch\nIn pairs instead of a group";
   text("Begin",grow?"Build plans without AI":"Find alternatives");
   localStart(grow);
   show("Vary",mode!=="text");
   text("How",styles[mode]);
   text("SeedTitle",mode==="text"?"Your lines or phrases, one per line":mode==="own"?"Your ideas, one per line":"Ideas to try, one per line (optional)");
   $("Seeds").placeholder=mode==="text"?"Free sketch night\nBring a friend\nFriday at six":"Ask members to invite one guest\nRun a drop-in discussion at the library";
   $("Goal").placeholder=mode==="text"?"Write an invitation in six words":"How could my book club attract new readers?";
   for(const el of $("Rules").querySelectorAll("select"))for(const opt of el.options)if(core.automatic.includes(opt.value))opt.disabled=opt.hidden=mode!=="text"
 }
 function buttons(){
   $("AddCheck").hidden=$("Rules").children.length>=6;
   for(const el of $("Rules").querySelectorAll("button"))el.hidden=$("Rules").children.length===1
 }
 function rule(c={type:"review",name:"",target:""}){
   const slot=add($("Rules"),"div","","psRule"),kind=add(add(slot,"label","Type of check"),"select");
   kind.className="psType";
   for(const [v,n] of Object.entries(types))kind.add(new Option(n,v));kind.value=c.type;
   const question=add(slot,"label"),caption=add(question,"span"),name=add(question,"input");
   name.className="psName";name.maxLength=160;name.value=c.name;
   const threshold=add(slot,"label","Target number"),target=add(threshold,"input");
   target.className="psTarget";target.inputMode="decimal";target.value=c.target;
   function sync(){
     const t=kind.value;
     caption.textContent=t==="review"?"What must be true?":t==="words"?"Word limit":core.numeric.includes(t)?"What will you measure? Include units.":"Exact phrase";
     name.placeholder=t==="review"?"Could someone new join for free?":t==="words"?"6":core.numeric.includes(t)?"First-time visitors":"Free";
     name.inputMode=t==="words"?"numeric":"text";threshold.hidden=!core.numeric.includes(t)
   }
   kind.onchange=()=>{sync();dirty=true};sync();
   add(slot,"button","Remove check").onclick=()=>{slot.remove();dirty=true;buttons();words.changed()};
   buttons();hint()
 }
 function setup(r){
   startPlans.reset();nextPlans.reset();
   twins.reset();words.reset();followup.reset();$("Shuffle").checked=false;
   state=null;started=true;dirty=pending=false;show("Work",false);show("Setup",true);
   $("Independent").checked=r.independent!==false;$("Opinion").value="";$("Private").open=false;
   show("FirstBox",false);$("FirstText").value="";
   for(const k of ["Mode","Goal","Facts","Baseline"])$(k).value=r[k.toLowerCase()];
   $("Seeds").value=r.seeds.join("\n");$("Avoid").value=r.bans.join("\n");$("More").value="";
   $("Contexts").value=(r.contexts||[]).join("\n");$("Vary").open=!!r.contexts?.length;
   $("Rules").replaceChildren();r.checks.forEach(rule);hint();page("Open")
 }
 function input(){
   return {mode:$("Mode").value,goal:$("Goal").value,facts:$("Facts").value,baseline:$("Baseline").value,
     independent:$("Independent").checked,pathEvidence:true,
     seeds:lines($("Seeds").value),bans:lines($("Avoid").value),contexts:lines($("Contexts").value),
     checks:[...$("Rules").children].map(el=>({name:el.querySelector(".psName").value,type:el.querySelector(".psType").value,target:el.querySelector(".psTarget").value}))}
 }
 function open(wording){
   if(!started)return setup(blank(wording?"text":"process"));
   const last=state?.rules.mode||$("Mode").value;
   if((last==="text")!==wording){
     if(!protect())return;
     setup(blank(wording?"text":"process"))
   }else page("Open")
 }
 $("Open").onclick=()=>open(false);$("Words").onclick=()=>open(true);
 $("Grow").onclick=()=>{
   if(busy)return;
   if(started&&(state?.rules.mode||$("Mode").value)==="grow")return page("Open");
   if(protect())setup(blank("grow"))
 };
 function branch(data){
   if(busy)return;
   const prev=part;page("Branch");
   if(!window.branchUI.open(data))page(prev)
 }
 $("Branch").onclick=()=>branch();
 $("Action").onclick=()=>{if(!busy&&window.ActionUI.open())page("Action")};
 const flow=window.FlowView.init(page);
 const weights=window.WeightView.init({get:()=>state&&!pending?state:null,page,back:()=>page("Open"),start:()=>{
   if(busy||pending||!protect())return;
   setup({...blank("own"),checks:[{type:">=",name:"",target:""},{type:"<=",name:"",target:""}]});
 }});
 function openWeights(personal){
   if(busy)return;
   if(pending){warn("Finish recording the draft observation or exclusion before comparing results.");return}
   warn("");weights.open(personal)
 }
 $("Weights").onclick=()=>openWeights(false);
 $("Trade").onclick=()=>openWeights(true);
 $("Flow").onclick=()=>{if(!busy){page("Flow");flow.open()}};
 by("apBlind").onclick=()=>{try{flow.use(window.ActionUI.draft())}catch(e){warn(e.message)}};
 $("ToAction").onclick=()=>{
   if(busy||!state)return;
   const rules=state.rules,report=core.report(state);
   const key=x=>x.normalize("NFKC").replace(/\p{Cf}/gu,"").trim().replace(/\s+/g," ").toLowerCase().replace(/[.!?]+$/u,"").trim();
   const excluded=new Set(report.rows.filter(row=>row.block).map(x=>key(x.text)));
   const names=[...rules.seeds,...report.rows.filter(row=>!row.block&&!row.comparisonOnly).flatMap(row=>row.plan?.map(p=>p.action)||[row.text])]
     .filter(x=>!excluded.has(key(x))&&!rules.bans.some(b=>key(x).includes(key(b))));
   const parent=state;
   const transfer=script=>{
     if(busy||state!==parent||report.rounds>=12)throw Error("The original search changed or reached its round limit. Reopen the planner from the current search.");
     if(rules.bans.some(b=>key(script).includes(key(b)))||excluded.has(key(script)))throw Error("This plan matches an exclusion. Review the steps first.");
     const more=lines($("More").value);
     if(more.length>=16||more.some(line=>key(line)===key(script)))throw Error("The draft list is full or already includes this plan.");
     $("More").value=[...more,script].join("\n");dirty=true;page("Open");move("NextBox")
   };
   if(window.ActionUI.open({goal:rules.goal,names},()=>page("Open"),transfer))page("Action")
 };
 $("Home").onclick=()=>page("Entry");$("Numbers").onclick=()=>page("Numbers");
 $("Pool").onclick=()=>{if(!busy){page("Pool");window.PoolUI.demo()}};
 $("Disagree").onclick=()=>{if(!busy){page("RuleLab");window.RuleView.demo()}};
 $("Combine").onclick=()=>by("sDesignOpen").click();$("Formula").onclick=()=>by("sRules").click();
 function clearPreview(){
   show("FirstBox",false);$("FirstText").value="";
   const pane=by("gpDataStart");if(pane){pane.textContent="";pane.hidden=true}
 }
 $("Setup").addEventListener("input",e=>{
   if(e.target.closest("#psStartPlans"))return;
   if(e.target.closest("#psIllustrate")||e.target===$("Opinion"))return;
   if(e.target.closest("#psParts")){dirty=true;return}
   words.changed();
   clearPreview();if(e.target!==$("Read"))dirty=true
 });
 $("Setup").addEventListener("click",e=>{if(e.target.closest("#psRules button")||e.target===$("AddCheck"))clearPreview()});
 $("Independent").onchange=()=>{
   if(startPlans.active()){$("Independent").checked=true;warn("Record or clear the pending fallback plan before changing modes.");return}
   if(twins.active()){$("Independent").checked=true;twins.ready();return}
   words.reset();hint()
 };
 bind($("Preview"),async()=>{
   if(!twins.ready()||!checkWords(true))return;
   const data=input(),initial=await core.start(data);
   if(!initial.rules.independent||twins.active()||!words.approved()||JSON.stringify(input())!==JSON.stringify(data))return;
   $("FirstText").value=core.prompt(initial);show("FirstBox",true);text("CopyFirst","Copy first question");move("FirstBox")
 });
 function illustrate(){
   const number=k=>$(k).valueAsNumber,percent=x=>(x*100).toLocaleString("en-US",{maximumSignificantDigits:4})+"%";
   try{
     const {share,chance,mean}=window.IndependentRounds.illustration(...["L","T","Ratio","Prob","Draws"].map(number));
     text("Attention",percent(share)+" of direct attention in this example.");
     text("Odds",percent(chance)+" chance of at least one pass. "+(isFinite(mean)?"Average wait to first pass · "+mean.toLocaleString("en-US",{maximumSignificantDigits:5})+" draws.":"No pass is possible at this rate."))
   }catch(e){text("Attention",e.message);text("Odds","")}
 }
 $("Illustrate").oninput=illustrate;illustrate();
 $("Mode").onchange=()=>{
   if(startPlans.active()){$("Mode").value="grow";warn("Record or clear the pending fallback plan before changing modes.");return}
   if(twins.active()){$("Mode").value="grow";twins.ready();return}
   words.reset();
   if($("Mode").value!=="text"&&[...$("Rules").querySelectorAll("select")].some(el=>core.automatic.includes(el.value))
      &&!confirm("Switching removes automatic wording checks. Continue?")){$("Mode").value="text";return}
   if($("Mode").value!=="text")for(const el of [...$("Rules").children])if(core.automatic.includes(el.querySelector("select").value))el.remove();
   if(!$("Rules").children.length)rule();hint();buttons();dirty=true
 };
 $("AddCheck").onclick=()=>{rule();dirty=true;words.changed()};
 $("Empty").onclick=()=>{if(protect())setup(blank($("Mode").value))};
 $("Example").onclick=()=>{if(protect())setup(samples[$("Mode").value]||samples.process)};
 for(const [where,label] of [["modal","Modal"],["local","PC"]]){
   const run=window.growthExample[where],root=$("DemoRuns");
   if(!run?.batch){
     if(run?.status)add(root,"p",label+" · "+run.status);
     continue
   }
   add(root,"p",label+" · "+run.batch.model+" · "+run.batch.ideas.length+" proposals · "+run.seconds+" s for the request");
   const desc=add(root,"details");add(desc,"summary","Read the proposals from "+label);
   for(const [j,i] of run.batch.ideas.entries())add(desc,"p",(j+1)+". "+i.action+"\nIf "+i.signal+" → "+i.response+"\nSuggested test · "+i.test,"gpStep");
   const button=add(root,"button","Replay "+label+" ideas");button.id="psReplay"+label;
   const review=add(root,"button","Check both paths in the saved "+label+" plans");review.id="psPaths"+label;
   review.onclick=()=>{
     if(busy||!protect())return;
     setup({...samples.grow,independent:true});
     for(const {action,signal,response,test} of run.batch.ideas)startPlans.revise([action,signal,response,test]);
     move("StartPlans")
   };
   bind(button,async()=>{
     if(!protect())return;
     const initial=await core.start(samples.grow);
     const body=window.Growth.request(initial,core.report(initial),core.describe,run.batch.model);
     if(JSON.stringify(body)!==JSON.stringify(window.growthExample.request))throw Error("The sample no longer matches the recorded question.");
     const next=await core.append(initial,{type:"round",batch:{...run.batch,replay:label}});
     setup({...samples.grow,independent:false});state=next;filter="latest";dirty=true;display();window.scrollTo(0,0)
   })
 }
 async function modelRound(first,get,model){
   if(first&&(!twins.ready()||!checkWords(true)))return;
   if(!first&&state.rules.independent&&!reviewed.has(state.rules)){
     $("Challenge").open=true;move("Release");return
   }
   if(!first&&!draftGuard())return;
   if(!checkLocal(first))return;
   const editor=first?startPlans:nextPlans,submitted=editor.read();
   const snapshot=JSON.stringify(input()),draft=$("More").value;
   const prev=first?await core.start(input()):state;
   if(first&&snapshot!==JSON.stringify(input()))throw Error("The problem changed. Check the new wording first.");
   if(first&&prev.rules.independent){
     if(twins.active()||!words.approved())throw Error("Check the problem before asking the AI.");
     reviewed.add(prev.rules)
   }
   const more=first?[]:lines($("More").value);
   if(prev.rules.mode!=="grow"||core.report(prev).rounds>=12||prev.events.length>=250)throw Error("Start a new search to continue.");
   if(more.length>16||more.some(x=>x.length>600))throw Error("Use up to 16 ideas of 600 characters each.");
   const body=window.Growth.request(prev,core.report(prev),core.describe,model,more);
   const batch=await get(body);
   if(!batch)return;
   if((first&&snapshot!==JSON.stringify(input()))||(!first&&(state!==prev||draft!==$("More").value)))throw Error("Inputs changed while generating. No results applied.");
   if(JSON.stringify(editor.read())!==JSON.stringify(submitted))throw Error("Your plans changed. No results applied.");
   const next=await core.append(prev,{type:"round",more,batch,submitted});
   if(JSON.stringify(editor.read())!==JSON.stringify(submitted))throw Error("Your plans changed. No results applied.");
   state=next;editor.reset();
   dirty=true;filter="latest";$("More").value="";
   openRound()
 }
 bind($("Begin"),async()=>{
   if(!twins.ready()||!checkWords()||!checkLocal(true))return;
   const submitted=startPlans.read(),data=input(),first=await core.start(data);
   const next=await core.append(first,{type:"round",submitted});
   if(twins.active()||JSON.stringify(input())!==JSON.stringify(data)||JSON.stringify(startPlans.read())!==JSON.stringify(submitted))throw Error("The problem changed. Start again with the new wording.");
   startPlans.reset();
   if(first.rules.independent&&words.approved())reviewed.add(first.rules);
   state=next;dirty=true;filter="latest";openRound()
 });
 const pathLabel=path=>path?[...path].map(v=>v==="1"?"Yes":"No").join(" / "):"Path unknown";
 function readingsFor(wrap,signals=[]){
   let path;
   if(signals.length){
     add(wrap,"p",signals.map((s,i)=>(i+1)+". "+s).join("\n"),"psFact");
     path=add(add(wrap,"label","Which conditions occurred, in order?"),"select");
     path.className="psPath";path.add(new Option("Choose a path or leave unknown",""));
     for(let i=0;i<2**signals.length;i++){
       const value=i.toString(2).padStart(signals.length,"0");
       path.add(new Option(pathLabel(value),value))
     }
     add(wrap,"small","Give each path a separate complete test with a unique trial ID. An unknown path can record a failure but cannot prove a pass.")
   }
   const readings=new Map();
   const fields=state.rules.checks.map(c=>{
     if(core.automatic.includes(c.type))return null;
     const metric=core.measureKey(c);
     if(metric!==null&&readings.has(metric))return readings.get(metric);
     const text=metric===null?core.describe(c):state.rules.checks.filter(v=>core.measureKey(v)===metric).map(core.describe).join(" and ");
     const label=add(wrap,"label",text),el=add(label,c.type==="review"?"select":"input");
     if(metric!==null)readings.set(metric,el);
     el.className="psReading";
     if(c.type==="review")for(const [id,name] of [["","Unknown"],["yes","Yes"],["no","No"]])el.add(new Option(name,id));
     else{el.placeholder="Measured value or blank";el.inputMode="decimal"}
     return el
   });
   const src=add(add(wrap,"label",path?"Trial ID · use a new ID for each test":"What did you observe? Give a source or reason."),"textarea");
   src.maxLength=700;src.rows=path?1:3;src.className="psSource";
   const note=path?add(add(wrap,"label","Source or observation notes (optional)"),"textarea"):null;
   if(note){note.maxLength=700;note.rows=2;note.className="psTrialNote"}
   return {fields,src,path,note}
 }
 function openRound(){
   followup.reset();
   if(!state.rules.independent||!$("Shuffle").checked){display();page("Open");return}
   let deck;
   try{deck=window.TrialDeck.deal(state)}
   catch(e){display();page("Open");warn(e.message);return}
   const modal=$("Deck"),box=$("DeckFields"),back=$("DeckBack"),skip=$("DeckSkip"),next=$("DeckNext"),stop=$("DeckQuit");
   const drafts=deck.cards.map(()=>null);
   let i=0,inputs;
   clearPreview();$("Opinion").value="";show("Setup",false);show("Work",false);
   function draw(error=""){
     text("DeckCount","Trial "+(i+1)+" of "+drafts.length);
     text("DeckTrial",deck.cards[i]);text("DeckError",error);
     box.replaceChildren();inputs=readingsFor(box,deck.signals[i]);
     if(drafts[i]){
       if(inputs.path)inputs.path.value=drafts[i].path;
       if(inputs.note)inputs.note.value=drafts[i].note||"";
       inputs.fields.forEach((f,k)=>f.value=drafts[i].values[k]);inputs.src.value=drafts[i].source
     }
     back.disabled=i===0;
     next.textContent=i===drafts.length-1?"Record and reveal":"Record";
     skip.textContent=i===drafts.length-1?"Skip and reveal":"Untested";
     text("DeckNote","Use Previous to change an entry. After the reveal, save the search to keep your results.");
     modal.scrollTop=0
   }
   const read=()=>({values:inputs.fields.map(f=>f.value),source:inputs.src.value,path:inputs.path?.value,note:inputs.note?.value.trim()});
   function reveal(){
     modal.close();box.replaceChildren();text("DeckTrial","");
     next.onclick=skip.onclick=back.onclick=stop.onclick=modal.oncancel=null;
     display();page("Open")
   }
   async function advance(untested){
     if(busy)return;
     const entry=read(),hasValue=entry.values.some(v=>v.trim());
     if(untested&&(hasValue||entry.source.trim()||entry.note)&&!confirm("Discard the entries for this trial?"))return;
     if(!untested&&(!hasValue||!entry.source.trim())){
       text("DeckError","Add at least one observation and a source, or skip this trial.");return
     }
     drafts[i]=untested?null:entry;
     if(i+1<drafts.length){i++;draw();return}
     busy=true;modal.inert=true;
     try{state=await deck.finish(drafts);reveal()}
     catch(e){i=e.index??i;draw(e.message)}
     finally{busy=false;modal.inert=false}
   }
   next.onclick=()=>advance(false);skip.onclick=()=>advance(true);
   back.onclick=()=>{if(i&&!busy){drafts[i]=read();i--;draw()}};
   stop.onclick=()=>{if(!busy&&confirm("Reveal the plans and discard this unfinished review?"))reveal()};
   modal.oncancel=e=>{e.preventDefault();stop.click()};
   draw();modal.showModal()
 }
 function buildReview(box,row){
   const wrap=add(box,"details");add(wrap,"summary",row.history.length?"Record another observation":"Record a result");
   const {fields,src,path,note}=readingsFor(wrap,row.coverage?row.plan.filter(p=>p.signal).map(p=>p.signal):[]);
   add(wrap,"small","Use results from a real check. Leave guesses unknown. Conflicting observations remain visible.");
   const record=add(wrap,"button","Record observation","primary psRecord");
   bind(record,async()=>{
     if(!otherDrafts(wrap))return;
     state=await core.append(state,{type:"observe",id:row.id,values:fields.map(el=>el?.value||""),source:src.value,path:path?.value,note:note?.value.trim()});
     changed(row.id)
   });
   wrap.oninput=()=>{pending=true;wrap.dataset.draft="1"}
 }
 function otherDrafts(box){
   return ![...$("List").querySelectorAll("[data-draft]")].some(el=>el!==box)||confirm("Other cards have unfinished notes. Record this one and discard those notes?")
 }
 function changed(id){
   dirty=true;pending=false;display();
   const el=by("psCard"+id);if(el)el.scrollIntoView({block:"center"});else move("Headline")
 }
 const trialLabel=h=>(h.path===undefined?"":pathLabel(h.path)+" · ")+h.source+(h.note?" · "+h.note:"");
 function card(row,rounds){
   const box=add($("List"),"section","","psCard");box.id="psCard"+row.id;box.dataset.check=row.status;
   const title=row.base?"Usual answer":row.via==="Experiment"?"Trial · "+row.family:row.via;
   const mask=state.rules.independent&&!row.base;
   const info=title+(row.parent?" from "+row.parent:"");
   add(box,"small",row.id+" · "+(mask?"Trial":info),"psTag");
   add(box,"p",row.text);
   if(row.comparisonOnly)add(box,"small","Comparison only · matches an exclusion. Its measurements cannot make it an eligible choice.","gpStep");
   const auto=state.rules.checks.every(c=>core.automatic.includes(c.type));
   add(box,"strong",row.status==="pass"?(auto?"Meets the text rules":"Passed on your evidence"):states[row.status]);
   if(mask){
     const origin=add(box,"details");add(origin,"summary","Reveal where this idea came from");
     add(origin,"small",info);if(row.reason)add(origin,"small",row.reason)
     if(row.test)add(origin,"p","Suggested test · "+row.test,"gpStep");
   }else if(row.reason)add(box,"small",row.reason);
   if(row.plan)gp.paths(box,row,mask);
   if(row.unresolvedPlan)add(box,"p","A single action may hide a condition. This result cannot count as a pass. Put the condition and fallback into separate fields in a new search.","psFact");
   if(row.coverage){
     const c=row.coverage;
     if(c.disputed)add(box,"p","Repeated trial ID across paths or plans. Reused observations cannot prove a pass. Record separate trials.","psFact");
     add(box,"p",c.done+" of "+c.total+" paths passed"+(c.unassigned?" · "+c.unassigned+" observations without a path":""),"psCoverage");
     const log=add(box,"details");add(log,"summary","Check each path");
     for(const p of c.paths)add(log,"p",pathLabel(p.path)+" · "+states[p.status]);
     add(log,"small","Answer in the order of the conditions above. If a path is impossible, revise the plan before claiming success.")
   }else if(row.plan?.some(p=>p.signal))add(box,"small","This search did not check every path. Edit as a new independent search to test each one.");
   if(row.block)add(box,"p",row.block.reason);
   if(!row.block){
     const report=row.status==="mixed"?"Observations disagree. Check the history before relying on this idea.\n":"";
     add(box,"p",report+row.items.map(c=>(c.status==="unknown"?"?":c.status==="pass"?"✓":"×")+" "+c.rule+(c.status!=="unknown"?" · "+c.detail:"")).join("\n"),"psFact")
   }
   if(row.history.length){
     const prev=add(box,"details");add(prev,"summary","All observations ("+row.history.length+")");
     for(const h of row.history)add(prev,"p",trialLabel(h)+"\n"+h.items.map(x=>x.rule+" · "+x.detail).join("\n"),"psFact")
   }
   if(row.block)return;
   if(!auto)buildReview(box,row);
   const edit=add(box,"button","Revise for next round","psRevise");
   edit.hidden=rounds>=12;
   edit.onclick=()=>{
     if(row.coverage){
       if(row.plan.length!==2){
         warn("This plan has more than two steps. Keep the original in your history. Enter a simpler fallback below or change the steps in a new search.");return
       }
       try{nextPlans.revise([row.plan[0].action,row.plan[1].signal,row.plan[1].action,row.test||""])}
       catch(e){warn(e.message)}
       return
     }
     const fld=$("More"),line=row.text.replace(/\s+/g," ");
     if(line.length>600){warn("Write a shorter revision below, up to 600 characters per idea.");return}
     if(!lines(fld.value).includes(line))fld.value=(fld.value.trim()?fld.value.trim()+"\n":"")+line;
     dirty=true;move("NextBox");fld.focus();
     const pos=fld.value.lastIndexOf(line);fld.setSelectionRange(pos,pos+line.length)
   };
   if(!row.base){
     const sub=add(box,"details");add(sub,"summary","Exclude this idea");
     const why=add(add(sub,"label","Why? For example, a disguised default."),"input");why.maxLength=300;
     why.oninput=()=>{pending=true;sub.dataset.draft="1"};
     bind(add(sub,"button","Exclude and keep a record"),async()=>{
       if(!otherDrafts(sub))return;
       state=await core.append(state,{type:"block",id:row.id,reason:why.value});
       changed(row.id)
     })
   }
 }
 function display(){
   followup.reset();
   twins.reset();words.reset();
   $("Opinion").value="";clearPreview();
   pending=false;show("Setup",false);show("Work",true);
   const r=state.rules,s=core.report(state),alts=s.rows.filter(x=>!x.base),n=s.passing.length;
   nextPlans.visible(!!r.pathEvidence&&s.rounds<12);
   window.PoolUI.review(state,bind,async(round,index)=>{
     if(pending)throw Error("Finish recording your draft before adding an option.");
     state=await core.append(state,{type:"trial",round,index});
     filter=round===s.rounds?"latest":"all";changed(state.events.at(-1).card.id)
   });
   text("Round","Round "+s.rounds+" of 12 · "+alts.length+" alternatives");text("Title",r.goal);
   const auto=r.checks.every(c=>core.automatic.includes(c.type));
   const result=n?n+" alternative"+(n===1?"":"s")+(auto?" matched the text rules.":" passed on your evidence."):"No alternative has passed every check yet.";
   const warning=!r.pathEvidence&&alts.some(x=>x.plan?.some(p=>p.signal))?" This search does not establish coverage of each path.":"";
   text("Headline",(r.literal?"On the review cards · ":"")+result+(s.ordinary?" Usual answer · "+states[s.ordinary.status].toLowerCase()+(s.ordinary.comparisonOnly?" (comparison only)":"")+".":"")+warning);
   $("Bar").replaceChildren();
   const totals=[];
   for(const [k,color] of Object.entries({pass:"#027061",fail:"#ad4928",mixed:"#d69332",unknown:"#a1afbf",blocked:"#52606a"})){
     const count=alts.filter(x=>x.status===k).length;if(!count)continue;
     const bar=add($("Bar"),"span");bar.style.width=(count*100/alts.length)+"%";bar.style.background=color;
     totals.push(count+" "+states[k].toLowerCase())
   }
   text("Count",totals.join(" · ")||"Only the usual answer has been checked.");
   show("Progress",r.mode==="grow");
   show("ToAction",r.mode!=="text");
   if(r.mode==="grow")gp.progress($("Progress"),state,s,branch,()=>move("NextBox"));
   localNext(r.mode==="grow"&&s.rounds<12);
   text("Next",r.mode==="grow"?"Expand and test again without AI":"Search again");
   text("Contract",[r.facts||"No context added.",...r.checks.map(core.describe),"Defaults to avoid · "+(r.bans.join(" / ")||"None"),"Rules SHA-256 · "+state.lock].join("\n"));
   text("ReviewHint",auto?"Only the stated text rules are verified. Read for meaning, accuracy and voice.":"Tap Record a result after you try an idea. Record all checks together to pass. Compare with the usual answer under the same conditions.");
   $("Filter").value=filter;$("List").replaceChildren();
   for(const row of s.rows){
     const include=filter==="all"||filter==="latest"&&(row.round===s.rounds||row.base)||row.status===filter||filter==="fail"&&row.status==="mixed";
     if(include)card(row,s.rounds)
   }
   if(!$("List").childElementCount)add($("List"),"p","No cards match this filter.");
   const fails=s.rows.filter(x=>["fail","mixed","blocked"].includes(x.status));
   const missed=fails.slice(-3).map(row=>row.id+" · "+(row.block?.reason||[...new Set([row.items,...row.history.map(x=>x.items)].flat().filter(x=>x.status==="fail").map(x=>x.rule+" · "+x.detail))].join(" / ")));
   text("NextInfo",s.rounds>=12?"Round limit reached. Save your work and edit as a new test to continue.":fails.length?fails.length+" failed, excluded or disputed ideas stay in the record. Change a step and test again.\n"+missed.join("\n"):"Keep anything that works. Try a different mechanism if you need more evidence or a fallback.");
   text("Copy","Copy request");
   text("PromptLabel",r.independent?"Ask for another idea in a fresh AI chat":"Copy a request for my own AI chat");
   text("PromptNote",r.independent?"Review your goal, facts, limits, exclusions and checks before sharing. Earlier answers and results stay out. Use a new chat so old messages cannot suggest an answer.":"Start in a fresh chat. Only the goal, facts, exclusions and checks are included by default. Choose whether to share earlier work after review.");
   release(r);
   const caution=r.independent?window.WordingView.inspectPacket(window.IndependentRounds.packet(state,s,core.describe))||
     (window.ReviewPass.shared(r,core.describe).some(v=>privateReview.supplement(v))?
       "The shared wording may contain an endorsement or a quoted instruction. Check the full request before sharing.":""):"";
   show("HistoryWarning",!!caution);text("HistoryWarning",caution);
   $("Next").hidden=s.rounds>=12;
   $("Past").replaceChildren();
   for(const row of s.rows){
     const d=add($("Past"),"details");add(d,"summary",row.id+" · "+states[row.status]+" · "+row.text.slice(0,55));
     add(d,"p",row.text);if(row.block)add(d,"p",row.block.reason);
     for(const entry of row.history)add(d,"p",trialLabel(entry)+"\n"+entry.items.map(x=>x.detail).join("\n"));
     if(!row.history)add(d,"p",row.items.map(x=>x.rule+" · "+x.detail).join("\n"))
   }
   text("SaveNote",dirty?"Save recorded rounds before closing. Unfinished entries stay out of the file.":"Saved observations have been rechecked.")
 }
 $("Filter").onchange=()=>{if(!draftGuard()){$("Filter").value=filter;return}filter=$("Filter").value;display()};
 $("More").oninput=()=>dirty=true;
 $("Jump").onclick=()=>move("NextBox");
 bind($("Next"),async()=>{
   if(!draftGuard()||!checkLocal(false))return;
   const submitted=nextPlans.read(),draft=$("More").value;
   const next=await core.append(state,{type:"round",more:lines(draft),submitted});
   if(draft!==$("More").value||JSON.stringify(nextPlans.read())!==JSON.stringify(submitted))throw Error("Your plans changed. Start again.");
   state=next;nextPlans.reset();
   $("More").value="";filter="latest";dirty=true;openRound()
 });
 for(const [button,field] of [["Copy","Request"],["CopyFirst","FirstText"]]){
   $(button).onclick=async()=>{try{await navigator.clipboard.writeText($(field).value);text(button,"Copied")}catch{$(field).focus();$(field).select();text(button,"Copy selected text")}}
 }
 $("Amend").onclick=()=>{
   if(!protect())return;
   const data=state.rules;setup({...data,independent:data.mode!=="grow"||!!data.independent});dirty=true
 };
 $("Restart").onclick=()=>{if(protect())setup(blank(state.rules.mode))};
 $("Save").onclick=()=>{
   const link=document.createElement("a");link.href=URL.createObjectURL(new Blob([core.save(state)],{type:"application/json"}));
   link.download="my-search-"+state.lock.slice(0,8)+"-"+core.report(state).rounds+".json";
   document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
   dirty=!!$("More").value||nextPlans.active(); text("SaveNote","Download requested. Check your files before leaving. Only recorded rounds are included.")
 };
 async function reopen(raw){
   const next=await core.restore(raw);
   if(!core.report(next).rounds)throw Error();
   if(!protect())return;
   $("Shuffle").checked=false;
   startPlans.reset();nextPlans.reset();
   state=next;started=true;dirty=pending=false;$("More").value="";filter="latest";display();page("Open")
 }
 bind($("Keep"),async()=>{
   if(pending||$("More").value.trim()||nextPlans.active())throw Error("Record your observation or search the next round before saving here.");
   try{
     if(localStorage.getItem(memory)&&!confirm("Replace the search previously saved in this browser?"))return;
     localStorage.setItem(memory,core.save(state));
     dirty=false;text("SaveNote","Saved here. Use Solve my problem → Reopen my search on this device.")
   }catch{throw Error("Browser storage is unavailable. Use Save search to download a file.")}
 });
 bind($("Resume"),async()=>{
   try{await reopen(localStorage.getItem(memory))}
   catch{throw Error("Cannot verify this browser copy. Try reopening a downloaded search.")}
 });
 bind($("Remove"),async()=>{
   if(!confirm("Remove the saved browser copy? This leaves the current tab and downloaded files alone."))return;
   if(state&&core.save(state)===localStorage.getItem(memory))dirty=true;
   localStorage.removeItem(memory);show("Stored",false)
 });
 $("Read").onchange=async()=>{
   const f=$("Read").files[0];$("Read").value="";if(!f||busy)return;
   busy=true;
   try{
     if(f.size>4500000)throw Error();
     await reopen(await f.text())
   }catch{warn("Cannot reopen this search. Check the rules, evidence and file version.")}
   finally{busy=false}
 };
 const needsSave=()=>busy||dirty||pending||flow.dirty()||window.personalNumbers.dirty()||window.branchUI.dirty()||window.ActionUI.dirty();
 window.addEventListener("beforeunload",e=>{if(needsSave()){e.preventDefault();e.returnValue=""}});
 window.personalSearchUI={open:()=>page("Entry"),dirty:needsSave,fromDraft:goal=>{
   if(busy||!goal.trim()||goal.length>1800||!protect())return;
   by("sPersonalOpen").click();setup({...blank("grow"),goal});dirty=true;move("Heading")
 }};
})();

