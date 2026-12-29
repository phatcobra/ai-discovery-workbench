;(() => {
  "use strict";
  const core=window.EvidenceStudy, grading=window.EvidenceCore;
  const get=id=>document.getElementById(id), $=key=>get("ev"+key);
  const show=(id,v)=>$(id).hidden=!v, text=(id,v)=>$(id).textContent=v;
  const make=(tag,root,s="",cls="")=>{
    const el=document.createElement(tag);el.textContent=s;el.className=cls;root.append(el);return el
  };
  let study=null,dirty=false,busy=false,cart={},chat=0,sequence=[],review=[],position=0,order=[],phase="Setup";
  const linked=new Map();
  const touched=()=>dirty||!!study&&phase!=="Result";
  let setupKey=null;
  const questionKey=()=>JSON.stringify(["ideaTask","ideaFacts","ideaBans"].map(id=>get(id).value));
  $("Setup").addEventListener("input",()=>{dirty=true});
  const intro=()=>get("ideaTask").value.trim();
  const scroll=()=>window.scrollTo(0,0);
  const msg=(m="")=>{
    text("Error",m);show("Error",!!m);
    if(m)$("Error").scrollIntoView({block:"center"})
  };
  function phaseTo(to){
    phase=to;
    for(const k of ["Setup","Collect","Review","Result"])show(k,k===to);
    show("Live",to!=="Setup");msg();scroll();
    if(study)text("RoundLabel","Round "+(study.rounds.length+Number(to!=="Result"))+" · "+(study.rules.recall?"Test remembered methods":study.rules.feedback?"Feedback on":"Fresh prompts"))
  }
  function task(id,fn){
    $(id).onclick=async()=>{
      if(busy)return;
      busy=true;$(id).disabled=true;msg();
      try{await fn()}catch(e){msg(e.message)}
      finally{busy=false;$(id).disabled=false}
    }
  }
  $("Usual").onchange=()=>{
    show("Reference",$("Usual").checked);
    $("Setup").classList.toggle("withUsual",$("Usual").checked)
  };
  function rule(name="",op="<",target=""){
    const slot=make("div",$("Metrics"),"","evRule");
    const title=make("input",make("label",slot,"What will you measure?"));
    title.maxLength=90;title.placeholder="E.g. longest wait in seconds";title.value=name;title.className="evName";
    const row=make("div",slot,"","evRuleRow");
    const cond=make("select",make("label",row,"Must be"));
    for(const [v,s] of [["<","under"],["<=","at most"],["=","exactly"],[">=","at least"],[">","over"]])make("option",cond,s).value=v;
    cond.value=op;
    const goal=make("input",make("label",row,"Target"));
    goal.inputMode="decimal";goal.maxLength=64;goal.value=target;goal.className="evTarget";
    const extra=make("div",slot,"","evUsualRow");
    const value=make("input",make("label",extra,"Usual measured result"));
    value.className="evBaseValue";value.maxLength=64;value.inputMode="decimal";
    const pref=make("select",make("label",extra,"What matters after passing?"));
    pref.className="evDirection";
    for(const [id,t] of [["limit","Just meet the limit"],["lower","Lower is better"],["higher","Higher is better"]])make("option",pref,t).value=id;
    const wrap=make("label",extra,"Minimum improvement in these units");
    const min=make("input",wrap);min.maxLength=64;min.inputMode="decimal";min.value="0";min.className="evMinimum";
    make("small",wrap,"Zero means any strictly positive improvement.");
    pref.onchange=()=>{wrap.hidden=pref.value==="limit"};
    cond.onchange=()=>{pref.disabled=cond.value==="=";if(pref.disabled)pref.value="limit";pref.onchange()};
    cond.onchange();
    if($("Metrics").children.length>1)make("button",slot,"Remove","secondary").onclick=()=>{slot.remove();show("Add",true)};
    show("Add",$("Metrics").children.length<4)
  }
  let mode="both",drafts={};
  function selectMode(){
    if(mode!=="both"&&mode!=="recall")drafts[mode]=$("Treatment").value;
    mode=$("Mode").value;
    const adaptive=mode==="recall",custom=mode!=="both"&&!adaptive;
    show("RecallInfo",adaptive);show("More",!adaptive);
    if(adaptive)$("Full").checked=$("Use").checked=$("Feedback").checked=false;
    show("TreatmentPanel",custom);show("FullWrap",!custom);
    show("UseWrap",!custom&&!!window.studio?.data?.candidate);
    if(custom){
      $("Full").checked=$("Use").checked=false;
      $("Treatment").value=drafts[mode]??(mode==="method"?get("methodText").value:
        mode==="saved"?window.studio?.data?.candidate?.text||"":"")
    }
  }
  $("Mode").onchange=selectMode;
  function setup(preset=null){
    study=null;dirty=false;phaseTo("Setup");
    setupKey=questionKey();
    $("Metrics").replaceChildren();
    $("Usual").checked=false;$("Usual").onchange();$("UsualName").value=$("UsualSource").value="";
    if(/lunch queue at our school/.test(intro()))rule("Longest wait in seconds","<","300");else rule();
    text("TaskTitle",intro()||"Go back and enter a problem first.");
    const saved=$("Mode").querySelector('[value="saved"]');
    saved.hidden=saved.disabled=!window.studio?.data?.candidate;
    $("Use").checked=$("Full").checked=$("Feedback").checked=false;
    $("RecallText").value=preset??get("methodText").value;
    drafts=preset?{method:preset}:{};
    mode="both";$("Mode").value=preset?"method":"both";selectMode()
  }
  $("Add").onclick=()=>rule();
  const overwrite=()=>!touched()||confirm("Replace the unsaved comparison and any unfinished ratings?");
  task("New",()=>{if(overwrite())setup()});
  task("Lock",async()=>{
    const metrics=[...$("Metrics").children].map(el=>({name:el.querySelector(".evName").value,
      op:el.querySelector("select").value,target:el.querySelector(".evTarget").value}));
    const saved=window.studio?.data?.candidate?.text||"";
    if($("Use").checked&&(!saved||get("candidateBody")?.value!==saved))throw Error("Save the edited Prompt first.");
    const spec={task:intro(),facts:get("ideaFacts").value.trim(),bans:get("ideaBans").value.split("\n").map(t=>t.trim()).filter(Boolean),
      model:$("Model").value,instructions:$("Use").checked?saved:"",metrics,count:Number($("Count").value),
      full:$("Full").checked,feedback:$("Feedback").checked,trialIds:true};
    if($("Usual").checked){
      spec.reference={name:$("UsualName").value,source:$("UsualSource").value,
        measures:[...$("Metrics").children].map(el=>{
          const prefer=el.querySelector(".evDirection").value;
          return {value:el.querySelector(".evBaseValue").value,prefer,
            minimum:prefer==="limit"?"0":el.querySelector(".evMinimum").value}
        })}
    }
    if(mode==="recall"){
      spec.recall=true;spec.instructions=$("RecallText").value
    }else if(mode!=="both"){
      if(!$("Treatment").value.trim())throw Error("Enter the instructions you want to test.");
      spec.treatment=$("Treatment").value.trim()
    }
    study=await core.start(spec);
    dirty=true;fresh()
  });
  function referenceText(r){
    if(!r.reference)return [];
    const {name,source,measures}=r.reference;
    return ["Usual method · "+name+" · "+source,...measures.map((m,i)=>
      r.metrics[i].name+" · "+m.value+" · "+(m.prefer==="limit"?"limit only":m.prefer+" preferred, minimum gain "+m.minimum))]
  }
  function rules(){
    const r=study.rules;
    text("Rules",[r.task,r.facts,...r.metrics.map(m=>m.name+" "+m.op+" "+m.target),"Excluded approaches · "+r.bans.join(" / "),
      "Source · "+r.model,r.recall?"Shared instructions\n"+(r.instructions||"None"):r.treatment?"Only one group receives these instructions\n"+r.treatment:r.instructions?"Includes saved prompt in every group":"No saved prompt added",
      ...(r.recall?["Repeated request vs previously passing method names. Both chats get the same exclusions and rarity request."]:[]),
      ...referenceText(r),"Rules SHA-256 · "+study.lock].join("\n"))
  }
  function fresh(){
    rules();
    cart={};sequence=core.order(study.rules.arms.length).map(i=>study.rules.arms[i]);
    chat=0;review=[];collect()
  }
  function collect(){
    phaseTo("Collect");
    const a=sequence[chat],n=study.rules.count;
    text("ChatTitle","Chat "+(chat+1)+" of "+sequence.length);
    $("Prompt").value=core.prompt(study,a);
    $("Ideas").value=(cart[a]||[]).join("\n").trimEnd();
    text("Budget","Up to "+n+" idea"+(n===1?"":"s")+". Use a dash for a missing idea. Missing slots stay in the count.");
    text("Copy","Copy prompt");show("ChatPrev",chat>0);
    text("ChatNext",chat+1===sequence.length?"Review ideas":"Next chat")
  }
  task("Copy",async()=>{
    const el=$("Prompt");
    try{await navigator.clipboard.writeText(el.value);text("Copy","Copied · Paste in a fresh chat")}
    catch{el.focus();el.select();text("Copy","Text selected · Choose Copy")}
  });
  function capture(){
    const lines=$("Ideas").value.trim().split(/\r?\n/).map(t=>t.trim()).filter(Boolean);
    if(lines.length>study.rules.count||lines.some(t=>t.length>2000))throw Error("Keep each proposal on one line, up to 2000 characters. Remove extra lines.");
    while(lines.length<study.rules.count)lines.push("");
    cart[sequence[chat]]=lines
  }
  task("ChatPrev",()=>{capture();chat--;collect()});
  task("ChatNext",async()=>{
    capture();
    if(chat+1<sequence.length){chat++;collect();return}
    review=core.entriesFor(study,cart);
    linked.clear();
    order=core.order(review.length).filter(i=>review[i].idea);
    if(!order.length){if(confirm("All slots are blank. Record this round as missing?"))await finish();return}
    position=0;card()
  });
  function data(){
    const choice=$("Excluded").value;
    return {...review[order[position]],family:$("Family").value.trim(),excluded:choice?choice==="yes":null,
      source:$("Source").value.trim(),values:[...$("Observations").querySelectorAll("input")].map(t=>t.value.trim())}
  }
  function preview(){
    const item=data();
    try{
      const result=grading.assess(study.rules.metrics,item.values,item.source);
      text("CheckInfo",result.status.toUpperCase()+" · "+result.detail+(item.excluded===null?" Exclusion review pending.":""))
    }catch(e){text("CheckInfo",e.message)}
  }
  function card(){
    phaseTo("Review");
    const item=review[order[position]];
    text("Which","Idea "+(position+1)+" of "+order.length);
    text("Proposal",core.mechanism(item.idea));
    text("Banned","Excluded · "+study.rules.bans.join(" / "));
    $("Family").value=item.family;$("Excluded").value=item.excluded===null?"":item.excluded?"yes":"no";
    $("Families").replaceChildren();
    const known=[...study.rounds.flatMap(t=>t.entries),...review].map(r=>r.family).filter(Boolean);
    for(const f of new Set(known))make("option",$("Families")).value=f;
    $("Source").value=item.source;
    $("Observations").replaceChildren();
    study.rules.metrics.forEach((m,i)=>{
      const lab=make("label",$("Observations"),m.name+" · target "+m.op+" "+m.target);
      const field=make("input",lab);field.className="evMeasure";field.maxLength=64;
      field.inputMode="decimal";field.placeholder="Untested";field.value=item.values[i]
    });
    preview();show("Prev",position>0);show("Finish",position<order.length-1);
    text("Next",position<order.length-1?"Next idea":"Compare results")
  }
  $("Review").oninput=preview;
  function record(){
    const item=data();
    grading.assess(study.rules.metrics,item.values,item.source);
    const idx=order[position];
    review[idx]=item;
    for(const j of linked.get(idx)||[])review[j]={...review[j],values:item.values.slice(),source:item.source,
      family:item.family,excluded:item.excluded}
  }
  task("Prev",()=>{record();position--;card()});
  task("ShareReading",async()=>{
    record();
    const i=order[position],entry=review[i];
    if(!entry.source||!entry.values.some(Boolean)||!entry.family||entry.excluded===null)
      throw Error("Enter a reviewed method, a measurement and its observation ID first.");
    const matches=new Set(core.copies(review,i));
    const keep=order.filter((j,k)=>{
      const other=review[j];
      if(k<=position||!matches.has(j)||other.family||other.source||other.values.some(Boolean)||other.excluded!==null)return true;
      if(!linked.has(i))linked.set(i,[]);
      linked.get(i).push(j);
      review[j]={...other,values:entry.values.slice(),source:entry.source,family:entry.family,excluded:entry.excluded};
      return false
    });
    order=keep;
    if(position+1===order.length)await finish();else{position++;card()}
  });
  task("Next",async()=>{record();if(position+1===order.length)await finish();else{position++;card()}});
  task("Finish",async()=>{
    record();
    if(confirm("Finish the round? You cannot edit recorded observations after comparing."))await finish()
  });
  async function finish(){
    study=await core.advance(study,review);dirty=true;
    report()
  }
  function report(){
    phaseTo("Result");rules();
    $("Past").replaceChildren();$("History").replaceChildren();
    const projected=core.inspect(study).view;
    const totals=core.contrast(projected);
    for(const warning of totals.warnings||[])make("p",$("History"),warning,"guideWarning");
    make("p",$("History"),totals.included+" rounds compared · "+totals.skipped+(study.rules.recall?" omitted because prompts matched or records were incomplete.":" incomplete rounds omitted."));
    if(totals.included)for(const g of totals.rows){
      make("p",$("History"),core.names[g.arm]+" had more "+(study.rules.recall?"first passes for methods":"passing methods including a method absent from the standard proposals")+" without fewer passes in "+g.up+" of "+totals.included+" compared rounds. More methods with fewer passes in "+g.cost+".")
    }
    for(const t of projected.rounds){
      make("option",$("Past"),"Round "+t.index).value=t.index-1;
      make("p",$("History"),"Round "+t.index+" · "+(t.score.covered?"outcomes decided":"incomplete")+"\n"+
        t.score.groups.map(g=>core.names[g.arm]+"   "+g.pass+"/"+g.total+" passed · "+g.families.length+" distinct eligible methods").join("\n"))
    }
    $("Past").selectedIndex=study.rounds.length-1;
    show("Repeat",study.rules.schema!=="idea-comparison-1"&&study.rounds.length<core.maxRounds);
    text("Repeat",study.rules.recall?"Next round · test the reminder":study.rules.feedback?"New round using observed failures":"Repeat with fresh replies");
    make("small",$("History"),study.rules.recall?"Both sides count only methods absent from the shared list of earlier passes. Rounds are dependent.":study.rules.feedback?"Feedback changes the prompts. These are dependent rounds.":"The prompts repeat. The chats and settings are self-reported.");
    display()
  }
  function picks(round,summary){
    show("Picks",!summary.legacy&&!!summary.methods.length);
    if(summary.legacy||!summary.methods.length)return;
    const limit=$("Limit"),out=$("PickResult"),count=study.rules.count;
    const previous=limit.value;
    limit.replaceChildren();
    for(let i=1;i<=count;i++)limit.add(new Option(String(i),String(i)));
    limit.value=String(Math.min(count,Number(previous)||2));
    const methods=new Map(summary.methods.map(m=>[m.family,m]));
    function refresh(){
      out.replaceChildren();
    for(const result of core.selectReviewed(core.inspect(study,round.index).view,round.index,Number(limit.value))){
        const block=make("div",out,"","evCard");
        make("strong",block,core.names[result.arm]);
        make("p",block,"Different methods · first in order "+result.first+" · shuffle expectation "+result.uniform.toFixed(2)+" · with memory "+result.memory);
        for(const [i,r] of result.rounds.entries()){
          make("small",block,"Round "+(i+1)+" · "+r.fresh.length+" newly picked");
          for(const key of r.fresh){
            const group=methods.get(key);
            const idea=group.entries.find(e=>e.round===i+1&&e.arm===result.arm);
            const card=make("details",block);
            make("summary",card,key);
            make("p",card,idea.mechanism);
            make("small",card,study.rules.metrics.map((m,j)=>m.name+" "+idea.values[j]).join(" · ")+" · Source "+idea.source);
            make("small",card,"Across all chats for this method · "+group.passCount+" passed, "+group.failCount+" failed, "+group.missingCount+" missing.")
          }
          if(r.backfill.length)make("small",block,"Returning · "+r.backfill.join(", "));
          if(r.plain.length)make("small",block,"First in order · "+r.plain.join(", "))
        }
      }
      if(round.index===1)make("p",out,"One round has no prior picks. Repeat to see how much the lists overlap.")
    }
    limit.onchange=refresh;refresh()
  }
  function mix(round){
    const select=$("Partner");
    const arms=study.rules.arms.slice(1),old=select.value;
    select.replaceChildren();
    for(const arm of arms)select.add(new Option(core.names[arm],arm));
    if(arms.includes(old))select.value=old;
    show("PartnerBox",arms.length>1);
    const refresh=()=>{
      const m=core.mixReviewed(core.inspect(study,round.index).view,round.index,select.value),out=$("MixRows");
      out.replaceChildren();
      text("MixNote",m.reason||"Average across all choices of "+m.budget+" lists · "+m.slots+" planned slots.");
      for(const row of m.rows){
        const card=make("div",out,"","evCard");
        make("strong",card,row.ordinary+" standard + "+row.other+" from "+core.names[select.value]);
        make("p",card,row.distinct.toFixed(2)+" different passing methods · "+row.hits.toFixed(2)+" eligible passes");
        const rail=make("div",card,"","s-rail");
        make("span",rail,"","tail").style.width=(100*row.distinct/m.slots)+"%";
        make("small",card,row.draws+" whole-list selections")
      }
    };
    select.onchange=refresh;refresh()
  }
  function shortlist(round){
    mix(round);
    const summary=core.portfolio(core.inspect(study,round.index).view,round.index),out=$("Kept");
    picks(round,summary);
    out.replaceChildren();
    const entries=summary.methods;
    show("CopyKept",!!entries.length);show("ExportBox",false);
    text("CopyKept","Copy shortlist");
    text("KeptSummary",summary.legacy?"This older comparison did not record explicit exclusion reviews. Inspect the original results below.":entries.length+" distinct reviewed method"+(entries.length===1?"":"s")+" with a pass through round "+round.index+".");
    text("KeptNote",summary.warnings.join("\n"));show("KeptNote",!!summary.warnings.length);
    const lines=[study.rules.task,"Recorded results through round "+round.index,"These are separate observations. Any combination still needs testing."];
    for(const group of entries){
      const box=make("details",out,"","evCard");
      make("summary",box,group.family);
      const stats=group.passCount+" passed · "+group.failCount+" failed · "+group.missingCount+" missing";
      make("small",box,stats);
      lines.push("",group.family,stats);
      for(const e of group.entries){
        const where=core.names[e.arm]+" · round "+e.round;
        const numbers=study.rules.metrics.map((m,i)=>m.name+" "+e.values[i]+" (target "+m.op+" "+m.target+")").join(" · ");
        make("p",box,e.mechanism);make("small",box,where+" · "+numbers+" · "+e.source);
        lines.push(e.mechanism,where,numbers+" · Source "+e.source)
      }
    }
    $("Shortlist").value=entries.length?[...lines,...summary.warnings].join("\n"):""
  }
  task("CopyKept",async()=>{
    const target=$("Shortlist");
    if(!target.value)return;
    try{await navigator.clipboard.writeText(target.value);text("CopyKept","Shortlist copied")}
    catch{show("ExportBox",true);target.focus();target.select();text("CopyKept","Select Copy above your keyboard")}
  });
  function compareUsual(round){
    const r=study.rules,box=$("UsualResults");box.replaceChildren();
    show("UsualResults",!!r.reference);if(!r.reference)return;
    const report=core.againstUsual(core.inspect(study,round.index).view,round.index);
    make("h3",box,"Did anything beat my usual method?");
    make("p",box,referenceText(r).join("\n"));
    const failed=report.usual.checks.filter(c=>c.status==="fail");
    make("p",box,failed.length?"Usual method missed a target. "+failed.map(c=>c.detail).join(" "):"Usual method met every target.");
    const methods=report.gains;
    make("strong",box,methods.length?"Methods with an observed gain this round · "+methods.join(", "):
      "No eligible alternative showed a clear gain this round.");
    if(report.mixed.length)make("p",box,"Review other observations without a confirmed gain for "+report.mixed.join(", ")+".","s-warning");
    make("small",box,"Each gain must meet every target and worsen no selected measure. A fix meets a target the usual method missed. A pass alone can still be a tie or a trade-off.");
    const titles={improved:"Improved",fix:"Fixed a missed target",tradeoff:"Trade-off",worse:"Worse",small:"Below minimum gain",tie:"Tied on priorities",missing:"Missing evidence",fail:"Missed target"};
    const kinds={better:"improved",small:"below minimum gain",same:"tied",worse:"worse",limit:"limit only"};
    for(const row of report.current){
      const card=make("details",box,"","evCard");
      const tag=row.same?"Same method":!row.eligible&&["improved","fix"].includes(row.status)?"Gain withheld":titles[row.status];
      make("summary",card,core.names[row.arm]+" · "+(row.family||"Unlabelled")+" · "+tag);
      make("p",card,row.idea||"No idea supplied.");
      make("strong",card,titles[row.status]);
      if(!row.eligible)make("small",card,"No distinct gain counted. Check the method, exclusions, evidence and review decisions.");
      for(const c of row.changes)make("p",card,c.name+" · "+(c.kind==="unknown"?"unknown":c.from+" → "+c.to+" · "+kinds[c.kind]));
    }
    make("small",box,"This compares your recorded observations. It cannot establish repeatability or which prompt is better. The full shortlist below still includes other passing ideas.")
  }
  function display(){
    const audit=core.inspect(study,$("Past").selectedIndex+1);
    const round=audit.view.rounds.at(-1),score=round.score;
    show("Audit",!audit.legacy);
    const root=$("Audit");root.replaceChildren();
    if(!audit.legacy){
      make("strong",root,"Which methods were actually different?");
      const count=(n,word)=>n+" "+word+(n===1?"":"s");
      make("p",root,"Through round "+round.index+" · "+count(audit.supplied,"proposal")+" · "+count(audit.uniqueProposals,"distinct text")+" · "+count(audit.uniqueTrials,"cited test")+".");
      for(const entry of audit.collisions)
        make("p",root,"Conflicting readings for "+entry.fields.join(", ")+" · "+entry.ids.join(", ")+". These results cannot establish a winner.","guideWarning");
      const shared=audit.methods.filter(t=>t.proposed.length>1);
      const unique=audit.methods.filter(t=>t.exclusive);
      if(!unique.length)make("p",root,"No group has a passing method of its own.");
      for(const arm of study.rules.arms){
        const items=unique.filter(t=>t.exclusive===arm);
        if(items.length)make("p",root,"Only "+core.names[arm]+" proposed these methods with a recorded pass · "+items.map(x=>x.name+(x.fail?" (also failed)":x.missing?" (incomplete)":"")).join(", "))
      }
      if(shared.length)make("small",root,"Proposed by multiple groups · "+shared.map(t=>t.name).join(", ")+". A repeated idea can pass a new test and still count as one method.");
      if(audit.slots!==audit.supplied||audit.view.rounds.some(t=>!t.score.covered))make("small",root,"The record is incomplete or disputed. Check the missing slots and warnings before comparing groups.");
      const detail=make("details",root);
      make("summary",detail,"Inspect labels, repeats and counterexamples");
      for(const a of audit.methods){
        make("p",detail,a.name+" · "+a.proposed.map(t=>core.names[t]).join(" / ")+" · "+a.trials+" cited tests · "+a.fail+" failed slots · "+a.missing+" missing slots"+(a.withheld?" · withheld":a.usual?" · usual method":""))
      }
      make("small",detail,"These are reviewer labels and reported observations. Copies count toward reply rates. Shared readings count once per proposal and observation ID. Different wording can conceal the same mechanism.")
    }
    compareUsual(round);
    $("Groups").replaceChildren();$("Rows").replaceChildren();
    text("Status",score.covered?"All outcomes decided. Counts rely on the observations and labels you entered.":"Incomplete comparison. Missing evidence or inconsistent labels can change which methods look different.");
    const target=study.rules.recall?"recall":study.rules.treatment?"custom":"both";
    const delta=core.contrast(audit.view).rows.find(g=>g.arm===target).pairs.find(p=>p.index===round.index);
    const change=d=>d===0?"no change":Math.abs(d)+(d>0?" more":" fewer");
    text("Delta",delta?core.names[target]+" compared with standard\nIdeas meeting the targets · "+change(delta.passed)+"\nDistinct eligible methods · "+change(delta.different)+"\n"+(audit.legacy?"Historical pass difference":"Passing methods the other side hasn’t proposed")+" · "+delta.added+" gained, "+delta.lost+" lost.":"");
    if(study.rules.recall){
      const trial=core.discoveries(audit.view)[round.index-1];
      const report=trial.exposed?
        "First passes beyond "+trial.prior+" earlier passing methods\nRepeat request · "+trial.repeat.length+"\nRemember methods · "+trial.recall.length+"\n"+
        (trial.eligible?"Change in passing ideas · "+change(trial.passed):"Incomplete evidence or inconsistent labels. Counts only."):
        "Both chats received the same prompt. This round sets a starting point. The reminder needs a reviewed alternative that passed.";
      text("Delta",report)
    }
    shortlist(round);
    $("Status").classList.toggle("s-warning",!score.covered);
    text("Warnings",score.warnings.join("\n"));
    for(const g of score.groups){
      const block=make("div",$("Groups"),"","evResult");
      make("strong",block,core.names[g.arm]+" · "+g.pass+" of "+g.total+" passed");
      const bar=make("div",block,"","evBar");
      make("span",bar,"","good").style.width=(g.pass*100/g.total)+"%";
      make("span",bar,"","bad").style.width=(g.fail*100/g.total)+"%";
      make("small",block,g.fail+" failed · "+g.missing+" missing · "+g.supplied+(g.supplied===1?" idea":" ideas")+" received");
      make("p",block,g.families.length+" distinct eligible method"+(g.families.length===1?"":"s")+(g.families.length?" · "+g.families.join(", "):""));
      if(g.arm!=="normal"&&!study.rules.recall&&score.covered)make("small",block,(audit.legacy?"Historical difference":"Passing alternatives absent from standard proposals so far")+" · "+(g.novel.join(", ")||"none"));
    }
    for(const [i,e] of round.entries.entries()){
      const row=score.rows[i], box=make("div",$("Rows"),"","evCard");
      make("strong",box,core.names[e.arm]+" · "+row.status.toUpperCase());
      make("p",box,e.idea||"Missing proposal");
      make("small",box,(e.family||"Method unlabelled")+(e.excluded===null?" · pending review":e.excluded?" · excluded approach":"")+" · "+(e.source||"No observation source"));
      for(const c of row.checks)make("p",box,c.detail);
    }
    for(const arm of study.rules.arms){
      const d=make("details",$("Rows"));make("summary",d,core.names[arm]+" prompt");
      make("pre",d,round.prompts[arm],"quickPrompt")
    }
    make("small",$("Rows"),"Round SHA-256 · "+round.hash)
  }
  $("Past").onchange=display;
  task("Repeat",fresh);
  task("Save",()=>{
    const link=document.createElement("a");
    link.href=URL.createObjectURL(new Blob([core.serialize(study)],{type:"application/json"}));
    link.download="idea-comparison-"+study.lock.slice(0,10)+"-r"+study.rounds.length+".json";
    document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),30000);dirty=false
  });
  window.measuredIdeas={
    dirty:touched,
    open(preset=null){
      if(preset||(!study&&questionKey()!==setupKey)){
        if(!overwrite())return false;
        setup(preset)
      }
      if(study&&[intro(),get("ideaFacts").value.trim(),get("ideaBans").value.split("\n").map(x=>x.trim()).filter(Boolean).join("\n")].some((v,i)=>v!==[study.rules.task,study.rules.facts,study.rules.bans.join("\n")][i]))
        msg("This comparison still uses your locked question. Choose New comparison to use the changes.");
      return true
    },
    async restore(file){
      if(file.size>5000000)throw Error();
      const s=await core.restore(await file.text());
      if(!s.rounds.length)throw Error();
      if(!overwrite())return false;
      study=s;dirty=false;report();return true
    }
  }
})();
