;(() => {
  "use strict";
  const core=window.FormulaSearch;
  const $=suffix=>document.getElementById("s"+suffix);
  const show=(suffix,ok)=>$(suffix).hidden=!ok;
  const set=(suffix,t)=>$(suffix).textContent=t;
  const elem=(tag,t,parent,cls)=>{
    const n=document.createElement(tag); n.textContent=t;
    if(cls)n.className=cls;
    parent.append(n); return n
  };
  const names={plain:"Standard",tail:"Constrained"};
  const panels=["Menu","Setup","Work","Ideas","Queue","Evidence","Published","Method","TrialPane","Design","FeedbackRun","Personal","Transfer","Families","Choose","CheckClaim","EvidenceReview","Recheck","Blind","Gap","Speed","Grid","Rescue"];
  const method=document.getElementById("methodText"), notice=document.getElementById("methodNotice");
  const versions=document.getElementById("methodVersion");
  const originals={original:method.defaultValue,checked:document.getElementById("methodChecked").defaultValue,
    daily:document.getElementById("methodDaily").defaultValue,
    redirect:document.getElementById("methodRedirect").defaultValue,
    decision:document.getElementById("methodDecision").defaultValue};
  const drafts={...originals};
  let version="original";
  versions.onchange=()=>{
    drafts[version]=method.value;
    version=versions.value;method.value=drafts[version];notice.textContent="";
    document.getElementById("methodVersionHint").textContent=version==="redirect"?
      "Use this with an agent. For executable plans, use Blind discovery and make two requests after entering the numbers.":
      version==="daily"?
      "For everyday chats. Only the separate software verifier can award a passing result. This wording has no live model results.":
      version==="decision"?
      "New draft for uncertain decisions. The software tested the packing idea. No model has been tested with this draft.":
      version==="checked"?
      "Editable draft. In one Qwen comparison the saved draft produced zero working alternatives out of 12. Edits remain untested.":
      "Your original instructions. Edits stay in this tab."
  };
  document.getElementById("methodCopyAgain").onclick=async()=>{
    const source=document.getElementById("methodAgain"),status=document.getElementById("methodAgainStatus");
    try{await navigator.clipboard.writeText(source.value);status.textContent="Copied. Include the facts, limits and failure in your next chat."}
    catch{source.focus();source.select();status.textContent="Select Copy on the highlighted text."}
  };
  let preset=false;
  const section=k=>k==="Ideas"?document.getElementById("ideaPane"):k==="Queue"?document.getElementById("queuePane"):$(k);
  let state=null, busy=false, view="Menu", dirty=false;
  const draft=()=>core.arms.some(a=>$("Input"+a).value);
  const hasRun=()=>state&&!state.rules.practice&&(dirty||draft());
  const changes=()=>[...$("Setup").querySelectorAll("input,textarea")].some(x=>x.value!==x.defaultValue);
  window.addEventListener("beforeunload",e=>{
    const edited=Object.keys(drafts).some(k=>(k===version?method.value:drafts[k])!==originals[k]);
    if(hasRun()||changes()||window.ideasDirty?.()||window.queueDirty?.()||window.measuredIdeas.dirty()||edited){e.preventDefault();e.returnValue=""}
  });
  function err(msg=""){
    set("Error",msg);show("Error",!!msg);
    if(msg)$("Error").scrollIntoView({block:"center"})
  }
  function go(page){
    err();view=page;
    if(page!=="Ideas")preset=false;
    document.getElementById("methodSelected").hidden=!preset;
    document.getElementById("ideaBuild").hidden=preset;
    document.getElementById("ideaBuild").nextElementSibling.hidden=preset;
    for(const k of panels)section(k).hidden=k!==view;
    set("Back",view==="Menu"?"← Back to Start":view==="Evidence"?"← My question":"← Find different solutions");
    show("Resume",!!state);
    window.scrollTo(0,0)
  }
  const home=document.getElementById("learnHome"), lab=document.getElementById("searchLab");
  const trigger=document.getElementById("learnSearch");
  if(trigger)trigger.onclick=()=>{home.hidden=true;lab.hidden=false;go("Menu")};
  else {lab.hidden=false;show("Back",false)}
  $("Back").onclick=()=>{
    if(view==="Evidence"){go("Ideas");return}
    if(view!=="Menu"){go("Menu");if(!trigger)show("Back",false);return}
    if(home){home.hidden=false;lab.hidden=true;window.scrollTo(0,0)}
  };
  function task(btn,fn){
    $(btn).onclick=async()=>{
      if(busy)return;
      err(); busy=true; $(btn).disabled=true;
      try{await fn()}
      catch(e){err(e.message||"Could not check this input.")}
      finally{busy=false;$(btn).disabled=false}
    }
  }
  const enter=page=>{show("Back",true);go(page)};
  const speed=()=>{
    if(home)home.hidden=true;
    lab.hidden=false;enter("Speed")
  };
  $("SpeedOpen").onclick=speed;
  if(home){
    const link=document.createElement("button");
    link.id="learnSpeed";link.className="jump";link.textContent="Verifier speed →";
    const run=window.VerifierRun.result.summary.overall;
    elem("small",run.speedup.toFixed(2)+"× on the test PC · "+run.n+" workloads matched exactly.",link);
    document.getElementById("learnSolve").after(link);link.onclick=speed
  }else if(location.hash==="#speed"||(!location.hash&&document.body.hasAttribute("data-start-speed")))speed();
  const grid=()=>{
    if(home)home.hidden=true;
    lab.hidden=false;enter("Grid")
  };
  $("GridOpen").onclick=grid;
  if(home){
    const link=document.createElement("button");
    link.id="learnGrid";link.className="jump";link.textContent="Cleaner computing →";
    elem("small","We tested 100 rules on real grid data. See which schedule won.",link);
    document.getElementById("learnSolve").after(link);link.onclick=grid
  }else if(location.hash==="#grid"||(!location.hash&&document.body.hasAttribute("data-start-grid")))grid();
  const rescue=()=>{
    if(home)home.hidden=true;
    lab.hidden=false;enter("Rescue")
  };
  $("RescueOpen").onclick=$("RescueFromGrid").onclick=rescue;
  $("RescueOriginal").onclick=grid;
  if(home){
    const link=document.createElement("button");
    link.id="learnRescue";link.className="jump";link.textContent="What all seven missed →";
    elem("small","Why 17 choices went wrong and how five new rules did in 2026.",link);
    document.getElementById("learnGrid").before(link);link.onclick=rescue
  }else if(location.hash==="#rescuegrid"||(!location.hash&&document.body.hasAttribute("data-start-rescuegrid")))rescue();
  function personal(){
    if(home)home.hidden=true;
    lab.hidden=false;
    enter("Personal");window.personalSearchUI.open()
  }
  $("PersonalOpen").onclick=personal;
  if(!trigger&&(location.hash==="#rulecheck"||(!location.hash&&document.body.hasAttribute("data-start-rules")))){
    personal();document.getElementById("psDisagree").click()
  }
  if(!trigger&&(location.hash==="#pool"||(!location.hash&&document.body.hasAttribute("data-start-pool")))){
    personal();document.getElementById("psPool").click()
  }
  function reconsider(own){
    if(home)home.hidden=true;
    lab.hidden=false;enter("EvidenceReview");window.ReviewUI.tabs(own)
  }
  $("ReviewOpen").onclick=()=>reconsider(false);
  document.getElementById("psReview").onclick=()=>reconsider(true);
  document.getElementById("psNextCheck").onclick=()=>reconsider("next");
  document.getElementById("psMatched").onclick=()=>reconsider("matched");
  if(!trigger&&(location.hash==="#assumptions"||(!location.hash&&document.body.hasAttribute("data-start-matched"))))reconsider("matched");
  if(!trigger&&(location.hash==="#checks"||(!location.hash&&document.body.hasAttribute("data-start-checks"))))reconsider("next");
  $("OnceOpen").onclick=()=>{reconsider("next");window.SwitchUI.open()};
  if(!trigger&&(location.hash==="#once"||(!location.hash&&document.body.hasAttribute("data-start-once"))))$("OnceOpen").click();
  document.getElementById("fmNeed").onclick=()=>{
    reconsider(true);document.getElementById("rvExample").click()
  };
  function transfer(){
    if(home)home.hidden=true;
    lab.hidden=false;enter("Transfer")
  }
  $("TransferOpen").onclick=transfer;
  document.getElementById("psTransfer").onclick=transfer;
  const results=document.getElementById("learnTransfer");
  if(results)results.onclick=transfer;
  if(!trigger&&(location.hash==="#transfer"||document.body.hasAttribute("data-start-transfer")))transfer();
  for(const [panel,hash] of [["Families","families"],["Choose","selector"],["CheckClaim","claimcheck"],["Recheck","recheck"],["Blind","blind"]]){
    function activate(){
      if(home)home.hidden=true;
      lab.hidden=false;enter(panel)
    }
    $(panel+"Open").onclick=activate;
    document.getElementById("ps"+panel).onclick=activate;
    const direct=document.getElementById("learn"+panel);
    if(direct)direct.onclick=activate;
    if(!trigger&&(location.hash==="#"+hash||(!location.hash&&document.body.hasAttribute("data-start-"+hash))||
      (panel==="Blind"&&(["#swap","#profiles"].includes(location.hash)||document.body.hasAttribute("data-start-swap")||document.body.hasAttribute("data-start-profiles")))))activate()
  }
  const shortcut=document.getElementById("learnSolve");
  $("OpinionsOpen").onclick=()=>{
    $("BlindOpen").click();document.getElementById("bdGoNotes").click();window.OpinionUI.open()
  };
  if(!trigger&&(location.hash==="#opinions"||(!location.hash&&document.body.hasAttribute("data-start-opinions"))))$("OpinionsOpen").click();
  $("RevisionOpen").onclick=()=>{$("OpinionsOpen").click();document.getElementById("changeTestOpen").click()};
  if(!trigger&&(location.hash==="#revisions"||(!location.hash&&document.body.hasAttribute("data-start-revisions"))))$("RevisionOpen").click();
  if(!trigger&&(location.hash==="#rescue"||(!location.hash&&document.body.hasAttribute("data-start-rescue")))){
    $("RecheckOpen").click();document.getElementById("rcShowRescue").click()
  }
  if(!trigger&&(location.hash==="#shorttest"||(!location.hash&&document.body.hasAttribute("data-start-short")))){
    $("BlindOpen").click();document.getElementById("bdGoSwap").click()
  }
  if(!trigger&&(location.hash==="#notes"||(!location.hash&&document.body.hasAttribute("data-start-notes")))){
    $("BlindOpen").click();document.getElementById("bdGoNotes").click()
  }
  if(!trigger&&(location.hash==="#edits"||(!location.hash&&document.body.hasAttribute("data-start-edits")))){
    $("BlindOpen").click();document.getElementById("bdGoNotes").click();document.getElementById("editOpen").click()
  }
  if(!trigger&&(location.hash==="#options"||(!location.hash&&document.body.hasAttribute("data-start-options")))){
    $("BlindOpen").click();document.getElementById("bdGoFacts").click();document.getElementById("poOpen").click()
  }
  if(!trigger&&(location.hash==="#facts"||(!location.hash&&document.body.hasAttribute("data-start-facts")))){
    $("BlindOpen").click();document.getElementById("bdGoFacts").click()
  }
  $("PremisesOpen").onclick=()=>{
    $("BlindOpen").click();document.getElementById("bdGoFacts").click();
    window.openPremiseExample()
  };
  if(!trigger&&(location.hash==="#premises"||(!location.hash&&document.body.hasAttribute("data-start-premises"))))$("PremisesOpen").click();
  $("GapOpen").onclick=()=>{if(home)home.hidden=true;lab.hidden=false;enter("Gap")};
  if(!trigger&&(location.hash==="#gaps"||(!location.hash&&document.body.hasAttribute("data-start-gaps"))))$("GapOpen").click();
  if(!trigger&&(location.hash==="#replycheck"||document.body.hasAttribute("data-start-reply"))){
    $("CheckClaimOpen").click();window.ReplyUI.open()
  }
  if(!trigger&&(location.hash==="#rotation"||!location.hash&&document.body.hasAttribute("data-start-rotation"))){
    $("FamiliesOpen").click();window.RotationView.open()
  }
  if(!trigger&&location.hash==="#rarity"){
    $("FamiliesOpen").click();document.getElementById("fmOrdering").open=true
  }
  if(shortcut)shortcut.onclick=personal;
  if(!trigger&&(location.hash==="#solve"||document.body.hasAttribute("data-start-personal")))personal();
  if(!trigger&&(location.hash==="#tradeoffs"||(!location.hash&&document.body.hasAttribute("data-start-trade")))){
    personal();document.getElementById("psWeights").click()
  }
  if(!trigger&&(["#flow","#limits","#differences","#indicator"].includes(location.hash)||(!location.hash&&(document.body.hasAttribute("data-start-flow")||document.body.hasAttribute("data-start-differences")||document.body.hasAttribute("data-start-limits")||document.body.hasAttribute("data-start-indicator"))))){
    personal();document.getElementById("psFlow").click()
  }
  if(!trigger&&(["#grow","#followup"].includes(location.hash)||(!location.hash&&document.body.hasAttribute("data-start-grow")))){
    personal();document.getElementById("psGrow").click()
    if(location.hash==="#followup")window.openFollowup()
  }
  if(!trigger&&(location.hash==="#policy"||(!location.hash&&document.body.hasAttribute("data-start-policy")))){
    personal();document.getElementById("psAction").click()
  }
  if(!trigger&&location.hash==="#prepare"){
    personal();document.getElementById("psNumbers").click();document.getElementById("npLunch").click()
  }
  if(!trigger&&(["#review","#challenge"].includes(location.hash)||(!location.hash&&document.body.hasAttribute("data-start-review"))))reconsider(location.hash==="#challenge");
  $("FeedbackOpen").onclick=()=>enter("FeedbackRun");
  if(!trigger&&(location.hash==="#loop"||document.body.hasAttribute("data-start-loop")))enter("FeedbackRun");
  $("PromptGuide").onclick=()=>enter("Method");
  $("DesignOpen").onclick=()=>enter("Design");
  $("Trial").onclick=document.getElementById("methodTrial").onclick=()=>{
    window.openPractice();
    enter("TrialPane")
  };
  method.oninput=()=>{notice.textContent=""};
  for(const task of ["Copy","Save","Try","Reset"])document.getElementById("method"+task).onclick=async()=>{
    const content=method.value.trim();
    if(task==="Reset"){
      if(method.value===originals[version]||confirm("Discard edits to these reusable instructions?")){
        method.value=originals[version];notice.textContent="Selected example restored."
      }
      return
    }
    if(!content){notice.textContent="Enter instructions or reset the example.";return}
    if(task==="Try"){
      preset=true;
      document.getElementById("ideaPair").hidden=true;
      enter("Ideas");return
    }
    if(task==="Copy"){
      try{await navigator.clipboard.writeText(content);notice.textContent="Copied. Paste into your chat and add your question."}
      catch{method.focus();method.select();notice.textContent="Select Copy to copy the instructions."}
      return
    }
    const link=document.createElement("a");
    link.href=URL.createObjectURL(new Blob([content+"\n"],{type:"text/plain;charset=utf-8"}));
    link.download={decision:"Find-what-changes-the-decision.txt",checked:"Search-with-checks.txt",
      daily:"Daily-discovery.txt",redirect:"One-real-problem.txt",original:"Independent-search-prompt.txt"}[version];
    document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  };
  $("Queue").onclick=()=>enter("Queue");
  $("LocalQueue").onclick=()=>{
    $("Queue").click();
    const d=document.getElementById("localQueue");d.open=true;
    requestAnimationFrame(()=>d.scrollIntoView({block:"start"}))
  };
  if(!trigger&&(location.hash==="#teams"||(!location.hash&&document.body.hasAttribute("data-start-teams"))))$("LocalQueue").click();
  $("Archive").onclick=()=>enter("Published");
  document.getElementById("pubTry").onclick=()=>enter("Ideas");
  document.getElementById("ideaMeasure").onclick=()=>{
    if(!window.measuredIdeas.open(preset?method.value.trim():null))return;
    enter("Evidence")
  };
  const evFile=document.getElementById("evFile");
  evFile.onchange=async()=>{
    const file=evFile.files[0];evFile.value="";
    if(!file||busy)return;
    busy=true;
    try{if(await window.measuredIdeas.restore(file))enter("Evidence")}
    catch{err("Could not reopen this idea comparison. Check the file, measurements and round hashes.")}
    finally{busy=false}
  };
  for(const id of ["Ideas","OpenIdeas"])$(id).onclick=()=>enter("Ideas");
  for(const id of ["Rules","Try"])$(id).onclick=()=>enter("Setup");
  $("Resume").onclick=()=>enter("Work");
  function parse(field){
    return $(field).value.split(/\r?\n/).map(t=>t.trim()).filter(Boolean).map(line=>{
      if(!/^-?\d+\s*,\s*-?\d+$/.test(line))throw Error("Use two whole numbers per line, for example −2,2. Type a minus sign with the keyboard.");
      return line.split(",").map(Number)
    })
  }
  function replace(s,edited){
    if(hasRun()&&!confirm("Replace this comparison? Unsaved rounds and pasted replies will be lost."))return;
    state=s;dirty=edited;
    for(const a of core.arms)$("Input"+a).value="";
    enter("Work");
    const r=s.rules;
    set("Title",r.practice?"Worked example":"Your number test");
    set("Tag",r.practice?"Handwritten practice · No AI ran":"Pasted replies · Source unverified · "+r.source);
    const info=$("Contract");info.replaceChildren();
    for(const t of [r.context,"Examples   "+JSON.stringify(r.points),"Extra checks   "+JSON.stringify(r.checks),
      "Excluded   "+r.bans.join(" · "),"Up to "+r.limit+" parts per formula.","Rules SHA-256   "+s.lock])elem("p",t,info);
    show("Review",!!s.rounds.length);show("Entry",false);
    if(s.rounds.length)render();
    else next(false)
  }
  task("Demo",async()=>replace(await core.advance(await core.start(core.sample,true),core.demo),false));
  task("Lock",async()=>{
    const raw={context:$("Goal").value,points:parse("Points"),checks:parse("Checks"),
      bans:$("Bans").value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean),limit:Number($("Limit").value),source:$("Source").value};
    replace(await core.start(raw),true)
  });
  function next(scroll){
    const count=state.rounds.length+1;
    set("RoundTitle","Round "+count+" of up to "+core.maxRounds);
    for(const a of core.arms){
      $("Prompt"+a).value=core.prompt(state,a);
      set("Copy"+a,"Copy "+names[a].toLowerCase()+" prompt")
    }
    show("Next",false);show("Entry",true);
    if(scroll)$("Entry").scrollIntoView({block:"start"})
  }
  $("Next").onclick=()=>next(true);
  for(const a of core.arms)task("Copy"+a,async()=>{
    const t=$("Prompt"+a);
    try{await navigator.clipboard.writeText(t.value);set("Copy"+a,"Copied · Use a new chat")}
    catch{t.focus();t.select();set("Copy"+a,"Text selected · Choose Copy")}
  });
  task("Check",async()=>{
    const result=await core.advance(state,{plain:$("Inputplain").value,tail:$("Inputtail").value});
    state=result;dirty=true;
    for(const a of core.arms)$("Input"+a).value="";
    show("Entry",false);show("Review",true);
    render();$("Review").scrollIntoView({block:"start"})
  });
  function render(){
    const rounds=state.rounds;
    $("Round").replaceChildren();
    rounds.forEach((_,i)=>elem("option","Round "+(i+1),$("Round")).value=i);
    $("Round").selectedIndex=rounds.length-1;
    show("Next",rounds.length<core.maxRounds&&!state.rules.practice);
    show("Lesson",state.rules.practice);show("DemoNext",state.rules.practice);
    show("Generate",state.rules.practice);show("Found",false);
    const best=$("Best");best.replaceChildren();
    for(const a of core.arms){
      elem("h3",names[a],best);
      const list=core.elites(core.all(state,a));
      for(const r of list)elem("p",r.niche+" · "+r.nodes+" parts · round "+r.round+" · "+r.formula,best);
      if(!list.length)elem("p","No survivors yet.",best)
    }
    elem("small","One winner per curve shape in each group. Fewer parts win. Ties use alphabetical formula order.",best);
    draw()
  }
  task("Generate",async()=>{
    const out=core.discover(), info=$("Found");
    info.replaceChildren();
    elem("h3","Found a rule without the usual shortcut",info);
    elem("p","The local search tried "+out.tried+" formulas without the absolute value function. This one matched all "+out.checked+" whole numbers from −32 to 32.",info);
    elem("code",out.formula,info);
    elem("p","It takes the larger of the number and its opposite. For −5, it compares −5 with 5 and returns 5.",info);
    elem("small","A separate search using arithmetic, no AI. It found another method for the same answer. This says nothing about how rare it is.",info);
    show("Generate",false);show("Found",true);info.scrollIntoView({block:"start"})
  });
  $("Round").onchange=draw;
  function draw(){
    const batch=state.rounds[$("Round").selectedIndex], practice=state.rules.practice;
    const area=$("Rows"), bars=$("Bars");
    area.replaceChildren();bars.replaceChildren();
    if(practice)elem("p","Find the distance from zero. For example, −2 is 2 steps away. We tested seven numbers from −3 to 3.",bars);
    const passed={};
    for(const a of core.arms){
      const data=batch.results[a], ok=data.filter(r=>r.valid);
      passed[a]=new Set(ok.map(r=>r.behavior));
      const fits=data.filter(r=>r.fit.misses===0).length;
      const correct=data.filter(r=>r.misses===0).length;
      const line=elem("div","",bars);line.style.marginTop="12px";
      elem("strong",names[a]+" · "+ok.length+" of 5 passed",line);
      const rail=elem("div","",line,"s-rail");
      elem("span","",rail,a).style.width=ok.length*20+"%";
      elem("small",fits+" matched the examples · "+correct+" matched all numbers",line);
      elem("h3",names[a],area);
      for(const r of data){
        const item=elem("details","",area);
        const title=elem("summary",(r.valid?"Passed":"Rejected")+" · "+(r.formula||"Missing formula"),item,r.valid?"pass":"miss");
        if(!r.valid)elem("small",r.reason,title);
        elem("p",r.trace,item);
        if(r.extraMisses!==null)elem("p","Missed "+r.fit.misses+" example(s) and "+r.extraMisses+" extra check(s).",item);
        if(r.nodes!==null)elem("small",[r.nodes+" parts",r.niche,r.p!==null?"Estimated p = "+r.p:""].filter(Boolean).join(" · "),item)
      }
    }
    const same=[...passed.tail].filter(v=>passed.plain.has(v)).length;
    const extra=passed.tail.size-same, lost=passed.plain.size-same;
    set("Summary",practice?"Two unusual answers look promising. Now try a number we left out.":"Different patterns of passing answers on our test grid · "+extra+" only constrained · "+lost+" only standard · "+same+" shared.");
    const probe=core.disagreement(state,$("Round").selectedIndex);
    show("Probe",!practice&&!!probe);
    if(probe)set("Probe","Try input "+probe.x+" next. Passing rules disagree here. They returned "+probe.alternatives.join(", ")+". Check the right answer independently before adding this example to a new test.");
    const log=elem("details","",area);
    elem("summary","Review this round’s prompts and replies",log);
    for(const a of core.arms){
      elem("h3",names[a],log);
      elem("pre",batch.prompts[a],log,"quickPrompt");elem("pre",batch.answers[a],log,"quickPrompt")
    }
    elem("small","Round SHA-256   "+batch.hash,log)
  }
  task("Export",async()=>{
    const link=document.createElement("a");
    link.href=URL.createObjectURL(new Blob([core.serialize(state)],{type:"application/json"}));
    link.download="number-test-"+state.lock.slice(0,10)+"-r"+state.rounds.length+".json";
    document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    dirty=false
  });
  $("File").onchange=async()=>{
    const file=$("File").files[0];$("File").value="";
    if(!file||busy)return;
    busy=true;
    try{
      if(file.size>3000000)throw Error();
      replace(await core.restore(await file.text()),false)
    }catch{err("Can’t replay this log. Check the file, rules, verifier version and round hashes.")}
    finally{busy=false}
  }
})();
