;(()=>{
  "use strict";
  const data=window.feedbackResults, engine=window.FeedbackSearch, tasks=data.tasks;
  const t=window.ProbeStudy,fixed=window.ProbeFixed;
  const $=k=>document.getElementById("fl"+k);
  const add=(p,tag,text="",style="")=>{
    const el=document.createElement(tag);el.textContent=text;if(style)el.className=style;
    p.appendChild(el);return el
  };
  const total=f=>tasks.reduce((n,x)=>n+f(x),0);
  const bound=total(x=>t.bank[x.id].scenarios.length);
  const count=(arm,key)=>total(x=>x.arms[arm][2][key].covered.length);
  function bar(root,label,n,max,tone=false){
    const head=add(root,"div","","f-line");
    add(head,"span",label);add(head,"strong",n+" / "+max);
    const line=add(root,"div","","s-rail");
    const fill=add(line,"span","",tone?"tail":"");
    fill.style.width=100*n/max+"%"
  }
  function summary(){
    const totals=data.raw_totals;
    if(totals){
      const diff=totals.feedback-totals.repeat;
      $("Lead").textContent=diff===-1?"Qwen found one extra news update with feedback, but lost one route and one lunch plan.":diff?"The difference was "+diff+" working alternatives in this run.":"Feedback left the overall count unchanged in this run.";
      for(const [k,name] of [["repeat","No feedback"],["feedback","With feedback"]]){
        const box=add($("Scores"),"div","","f-score");
        add(box,"small",name);add(box,"b",totals[k]+" / 36");
        for(const x of tasks)add(box,"small",({routes:"Delivery",stock:"Lunch",news:"News"})[x.id]+" · "+x.arms[k][2].raw.distinct+" of 12")
      }
    }else $("Lead").textContent="One or more replies could not be scored. No combined comparison.";
    const control=total(x=>t.bank[x.id].check(fixed.controls[x.id]).passes.length);
    const combined=count("feedback","kept"),alone=count("solo","kept");
    $("Coverage").textContent="The starting answers cover "+control+" of "+bound+" changes. With feedback and software search, the final choices cover "+combined+". Software alone covers "+alone+".";
    for(const [key,category,name] of [["repeat","raw","Qwen alone"],["feedback","raw","Qwen with feedback"],
      ["repeat","kept","Qwen + search"],["feedback","kept","Feedback + search"],["solo","kept","Software alone"]])
      bar($("Compare"),name,count(key,category),bound,category==="kept");
    const plan=data.contract;
    $("Meta").textContent=plan.calls+" Model replies · "+plan.gpu+" · "+plan.model.model+" · seeds "+plan.seeds.join(", ")+
      " · temperature "+plan.model.options.temperature+" · up to "+plan.model.options.num_predict+" tokens. No retries.\n"+
      "Selection rule · "+plan.score+"\nModel digest · "+plan.model.digest+"\nProtocol · "+data.protocol;
    tasks.forEach((x,i)=>$("Task").add(new Option(t.bank[x.id].name,String(i))));
    $("Task").value=String(tasks.findIndex(x=>x.id==="stock"))
  }
  const via=r=>r.via==="model"?"Qwen":r.via==="edit"?"Software edit of "+r.parent:"Software exploration";
  function outcome(row,others){
    if(row.status==="duplicate"&&row.via==="model"&&!others.some(x=>x.via==="model"&&x.key===row.key))
      return "Qwen also found a previous software result";
    return {valid:"Accepted",failed:"Failed",duplicate:"Repeat",excluded:"Uses the usual method"}[row.status]
  }
  function detail(root,row,earlier){
    const box=add(root,"details","","f-item");
    add(box,"summary",row.code+" · "+outcome(row,earlier),row.status==="valid"?"f-ok":"f-warn");
    add(box,"small",via(row));add(box,"p",row.reason);
    if(row.status==="valid")add(box,"small","Group · "+row.family+". Handles "+(row.passes.join(", ")||"no changes")+".")
  }
  function display(){
    const x=tasks[Number($("Task").value)],k=$("Arm").value,n=Number($("Round").value),task=t.bank[x.id];
    const history=x.arms[k].slice(0,n),round=history.at(-1),all=history.flatMap(r=>r.rows);
    const {raw,kept}=round;
    const solo=k==="solo",start=fixed.controls[x.id];
    $("Problem").textContent=data.contract.tasks.find(row=>row.id===x.id).question;
    const trend=$("Trend"),p=$("Proposals"),list=$("Choices");
    for(const el of [trend,p,list])el.replaceChildren();
    add(trend,"p",solo?"Software trials only. No model replies.":"Distinct working answers from Qwen · "+history.map(r=>r.invalid?"unscored":r.raw.distinct).join(" → "),"s-label");
    add(trend,"p","Distinct working answers in the full pool · "+history.map(r=>r.kept.distinct).join(" → "));
    add(trend,"small",all.length+" trial checks so far. "+all.filter(r=>r.via==="model").length+" model proposals. "+all.filter(r=>r.via!=="model").length+" software proposals.");
    if(!solo)bar(trend,"Model choices + start",raw.covered.length,task.scenarios.length);
    bar(trend,"Final choices + start",kept.covered.length,task.scenarios.length,true);
    const missing=task.scenarios.filter(y=>!kept.covered.includes(y));
    add(list,"h3","Which answers survived?");
    add(list,"small","Supplied start · "+start+". "+kept.items.length+" alternatives from "+kept.families.length+" groups. "+(missing.length?"Still uncovered · "+missing.join(", "):"All changes covered."));
    for(const code of kept.items){
      const row=all.find(r=>r.status==="valid"&&r.key===code);
      const box=add(list,"details","","f-item");
      add(box,"summary",code+" · "+via(row));
      const found=history.findIndex(h=>h.rows.includes(row))+1;
      add(box,"small","First found in round "+found+" · "+row.family);
      add(box,"p",row.reason);
      add(box,"small","Handles "+(row.passes.join(", ")||"none of the changes")+".");
      if(row.parent)add(box,"p","Parent · "+row.parent+" · "+task.check(row.parent).reason);
      if(row.via!=="model"&&all.some(r=>r.via==="model"&&r.key===code))add(box,"small","Also proposed later by Qwen.")
    }
    if(!solo){
      add(list,"p","Model shortlist before software search · "+(raw.items.join(", ")||"none"));
      add(list,"small","These choices are rescored from model replies alone. A later rediscovery counts once for the model.");
      $("Prompt").value=round.prompt;$("Reply").value=round.reply.text;
      add(p,"p",round.invalid?"Reply incomplete or malformed. No raw credit.":n===1?"First reply shared by both model conditions.":k==="feedback"?"Qwen received its previous checker results.":"Qwen received the original request with the next seed.");
      if(n>1&&k==="feedback"){
        const codes=h=>h.rows.filter(x=>x.via==="model").map(x=>x.code);
        const previous=codes(history[n-2]),now=codes(round);
        add(p,"p","Previous round · "+previous.join(", ")+"\nThis round · "+now.join(", "));
        const repeated=now.filter(code=>previous.includes(code)).length;
        if(repeated)add(p,"small",repeated+" of "+now.length+" inputs repeated exactly.")
      }
      round.rows.forEach((row,i)=>{if(row.via==="model")detail(p,row,all.slice(0,all.length-round.rows.length+i))})
    }
    $("PromptBox").hidden=$("History").hidden=solo;
    add(list,"small",round.rows.length?"In this round the checker evaluated "+round.rows.length+" trial codes.":"No more untried codes in the software search space.");
    const host=$("Checks");host.replaceChildren();host.scrollTop=0;
    round.rows.forEach((row,i)=>{
      if($("Filter").value==="all"||row.status===$("Filter").value)detail(host,row,all.slice(0,all.length-round.rows.length+i))
    });
    if(!host.childElementCount)add(host,"small","No matching checks this round.")
  }
  $("Verify").onclick=async()=>{
    $("Verify").disabled=true;$("Status").textContent="Replaying the saved proposals…";
    try{
      let checked=0;
      for(const x of tasks)for(const [key,history] of Object.entries(x.arms)){
        const result=await engine.run(x.id,key,history.map(y=>y.reply));
        if(JSON.stringify(result.history)!==JSON.stringify(history))throw Error();
        checked+=history.reduce((s,r)=>s+r.rows.length,0)
      }
      $("Status").textContent="Reproduced all "+checked+" recorded checks across 27 rounds. Shared first rounds appear twice. No AI calls."
    }catch{$("Status").textContent="Replay failed. Do not rely on these scores until the saved records and checker match."}
    finally{$("Verify").disabled=false}
  };
  $("Export").onclick=()=>{
    const a=document.createElement("a");
    a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
    a.download="feedback-results.json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  };
  for(const k of ["Task","Arm","Round","Filter"])$(k).onchange=display;
  for(const k of ["Failed","Saved"])$(k).onclick=()=>{
    $("Task").value=String(tasks.findIndex(x=>x.id==="stock"));
    $("Arm").value=k==="Failed"?"feedback":"solo";$("Round").value="3";$("Filter").value="all";
    display();$("History").open=k==="Failed";
    const target=k==="Failed"?$("History"):$("Choices");
    if(k==="Saved")target.querySelector("details").open=true;
    target.scrollIntoView({block:"center"})
  };
  summary();display()
})();

