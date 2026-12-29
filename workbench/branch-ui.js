;(()=>{
  "use strict";
  const core=window.BranchEngine,cap=core.limits,$=id=>document.getElementById("br"+id);
  const add=(p,tag,text="",cls="")=>{
    const el=document.createElement(tag);el.className=cls;el.textContent=text;p.append(el);return el
  };
  function button(p,label,fn){
    const b=add(p,"button",label);b.type="button";b.onclick=fn;return b
  }
  function details(p,title){const d=add(p,"details");add(d,"summary",title);return d}
  function focus(el){el.focus({preventScroll:true});el.scrollIntoView({block:"start"})}
  const clone=x=>JSON.parse(JSON.stringify(x));
  const key=x=>x.normalize("NFKC").replace(/\p{Cf}/gu,"").trim().replace(/\s+/g," ").toLowerCase();
  const newCase=(q,values=null)=>({name:"",values:values||q.signals.map(()=>""),outcomes:q.actions.map(()=>"?")});
  function blank(goal="",actions=[]){
    const q={goal,actions:[...actions],signals:[""],cases:[]};
    while(q.actions.length<2)q.actions.push("");
    q.cases=[newCase(q),newCase(q)];return q
  }
  const demo={
    goal:"Practice only · Which workshop setup lets everyone participate?",signals:["Guests","Helpers"],
    actions:["One table","Separate stations","Two sessions"],
    cases:[{name:"Small class · Monday",values:["6","1"],outcomes:["yes","no","?"]},
      {name:"Small class · Tuesday",values:["6","3"],outcomes:["yes","?","no"]},
      {name:"Large class · Wednesday",values:["18","1"],outcomes:["no","no","yes"]},
      {name:"Large class · Thursday",values:["18","3"],outcomes:["no","yes","no"]}]
  };
  const labels={yes:"Worked",no:"Failed","?":"Unknown"};
  const colors={yes:"brGood",no:"brBad","?":""};
  const counts=r=>r.pass+" worked · "+r.fail+" failed · "+r.unknown+" unknown";
  const total=r=>r.pass+" / "+r.hits.length;
  let runs=[],task=blank(),edited=false,unsaved=false,pending=null;
  const dirty=()=>edited||unsaved;
  const hear=s=>{$("Message").textContent=s;$("Message").hidden=!s};
  const error=e=>{$("Error").textContent=e?e.message:"";if(e)focus($("Error"))};
  function change(){
    edited=true;error();
    $("Changes").textContent=runs.length?"Inputs changed. Check the observations against any changed labels, then rebuild. Saved runs keep their original inputs.":"";
    $("Output").hidden=true;
  }
  function field(root,name,id,value,write,hint="",digits=false){
    const label=add(root,"label"),caption=add(label,"span",name),input=add(label,"input");
    input.id="br"+id;input.value=value;input.placeholder=hint;
    if(digits)input.inputMode="decimal";
    input.oninput=()=>write(input.value);return caption
  }
  function caption(which,j){return task[which][j].trim()||((which==="actions"?"Choice ":"Signal ")+(j+1))}
  function names(which,id,short,title,min,max){
    const root=$(id);root.replaceChildren();const list=task[which],actions=which==="actions";
    list.forEach((s,j)=>{
      const row=add(root,"div","","brField");
      field(row,title+" "+(j+1)+(actions&&j===0?" · usual":""),short+j,s,v=>{
        list[j]=v;change();
        $("Cases").querySelectorAll(".brCap"+short+j).forEach(el=>el.textContent=caption(which,j))
      },(actions?["One table","Separate stations"]:["Guests","Helpers"])[j]||"");
      if(list.length>min){
        const b=button(row,"Remove",()=>{
          const target=actions?"outcomes":"values";
          if(task.cases.some(c=>c[target][j]!== (actions?"?":""))&&!confirm("Remove this field and all its observation entries?"))return;
          task.cases.forEach(c=>c[target].splice(j,1));list.splice(j,1);redraw()
        });b.setAttribute("aria-label","Remove "+title+" "+(j+1))
      }
    });
    $("Add"+short).hidden=list.length>=max
  }
  function cases(){
    const root=$("Cases");root.replaceChildren();
    task.cases.forEach((c,i)=>{
      const group=add(root,"div","","brCase");
      field(group,"Situation "+(i+1)+" · label or source","Name"+i,c.name,v=>{c.name=v;change()},"Monday’s workshop");
      const measures=add(group,"div","","brRow");
      task.signals.forEach((s,j)=>{
        const captionEl=field(measures,caption("signals",j),"Value"+i+"x"+j,c.values[j],v=>{c.values[j]=v;change()},"Number",true);
        captionEl.className="brCapSignal"+j
      });
      const choices=add(group,"div","","brRow");
      task.actions.forEach((a,j)=>{
        const label=add(choices,"label");add(label,"span",caption("actions",j),"brCapAction"+j);
        const select=add(label,"select");select.id="brHit"+i+"x"+j;
        for(const value of ["?","yes","no"])select.add(new Option(labels[value],value));
        select.value=c.outcomes[j];select.onchange=()=>{c.outcomes[j]=select.value;change()}
      });
      if(task.cases.length>2)button(group,"Remove situation "+(i+1),()=>{
        if((c.name||c.values.some(Boolean)||c.outcomes.some(x=>x!=="?"))&&!confirm("Remove this situation from the next run?"))return;
        task.cases.splice(i,1);redraw()
      })
    });
    $("AddCase").hidden=task.cases.length>=cap.cases
  }
  function render(){
    $("Goal").value=task.goal;
    names("actions","Actions","Action","Choice",2,cap.actions);
    names("signals","Signals","Signal","Signal",1,cap.signals);
    cases()
  }
  function redraw(){change();render()}
  function replace(q,prior=[],note=""){
    if(dirty()&&!confirm("Replace the current observations and runs? Save first to keep them."))return false;
    runs=prior;task=clone(q);edited=unsaved=false;pending=null;
    $("Load").open=false;$("Changes").textContent="";$("SaveStatus").textContent="";
    error();hear(note);render();$("Output").hidden=true;showArchive();
    if(runs.length)showRun();else focus($("Title"));return true
  }
  $("Goal").oninput=()=>{task.goal=$("Goal").value;change()};
  $("Blank").onclick=()=>replace(blank());
  $("Tie").onclick=()=>{
    if(replace({goal:"Which room fits the group?",actions:["Small room","Hall"],signals:["Guests"],
      cases:[{name:"Monday",values:["2"],outcomes:["yes","no"]},{name:"Tuesday",values:["8"],outcomes:["no","yes"]}]},[],
      "Practice only. Both rooms are possible at 5. Check why and try 8 instead.")){
      $("Run").click();$("Try0").value="5";$("Apply").click();focus($("Try0"))
    }
  };
  $("Example").onclick=()=>replace(demo,[],"Illustrative observations only. Tap Build and test rules to see whether changing the setup works better here.");
  $("AddAction").onclick=()=>{
    task.actions.push("");task.cases.forEach(c=>c.outcomes.push("?"));redraw();$("Action"+(task.actions.length-1)).focus()
  };
  $("AddSignal").onclick=()=>{
    task.signals.push("");task.cases.forEach(c=>c.values.push(""));redraw();$("Signal"+(task.signals.length-1)).focus()
  };
  function appendCase(values){
    if(task.cases.length>=cap.cases)return;
    task.cases.push(newCase(task,values));redraw();$("Name"+(task.cases.length-1)).focus()
  }
  $("AddCase").onclick=()=>appendCase(null);
  function strip(p,row){
    const bar=add(p,"div","","brStrip");bar.setAttribute("aria-hidden","true");
    for(const [n,color] of [[row.pass,"#007157"],[row.fail,"#b9502d"],[row.unknown,"#9ba9b4"]]){
      const span=add(bar,"span");span.style.background=color;span.style.width=(n*100/row.hits.length)+"%"
    }
    add(p,"small",counts(row))
  }
  function resetPreview(){
    $("Conflict").hidden=true;$("Conflict").replaceChildren();
    pending=null;$("Proposal").hidden=$("Record").hidden=true
  }
  function showOption(){
    resetPreview();
    const s=runs.at(-1),q=s.task,row=s.kept[Number($("Choice").value)],root=$("Rule");
    root.replaceChildren();
    add(root,"strong",row.pass===q.cases.length?"Covered every recorded situation":"Partial result · needs more work",row.pass===q.cases.length?"brGood":"brBad");
    add(root,"div",core.format(q,row.tree),"brPlan");strip(root,row);
    const lineage=details(root,"How this rule grew");
    const path=[];
    for(let r=row;r;r=s.trace[r.from])path.unshift(r);
    for(const p of path){
      add(lineage,"strong",p.id+" · "+p.edit);
      if(p.region.length)add(lineage,"small","Revisits a miss or unknown in "+p.region.map(i=>q.cases[i].name).join(", ")+".");
      add(lineage,"div",core.format(q,p.tree),"brPlan");add(lineage,"small",counts(p))
    }
    const detail=details(root,"Check every situation");
    q.cases.forEach((c,i)=>{
      const v=core.predict(q,row.tree,c.values),group=add(detail,"div","","brCase");
      add(group,"strong",c.name+" · "+labels[row.hits[i]],colors[row.hits[i]]);
      add(group,"p",v.trace.concat([v.choice]).join("\n"));
      add(group,"small","Recorded results · "+q.actions.map((a,j)=>a+" — "+labels[c.outcomes[j]]).join(" / "))
    })
  }
  function showArchive(){
    $("Past").replaceChildren();
    runs.forEach((s,i)=>{
      const d=details($("Past"),"Run "+(i+1)+" · "+s.task.cases.length+" situations · "+(s.kept.length?total(s.kept[0]):"no wins"));
      add(d,"p",s.task.goal);
      for(const c of s.task.cases){
        add(d,"strong",c.name+" · "+s.task.signals.map((name,j)=>name+" "+c.values[j]).join(" / "));
        add(d,"small",s.task.actions.map((a,j)=>a+" — "+labels[c.outcomes[j]]).join(" / "))
      }
      for(const row of s.kept){add(d,"div",core.format(s.task,row.tree),"brPlan");add(d,"small",counts(row))}
      button(d,"Use these inputs",()=>{
        if(edited&&!confirm("Replace the unchecked edits?"))return;
        task=clone(s.task);render();change();focus($("Title"))
      })
    });
    $("Archive").hidden=!runs.length
  }
  function showRun(){
    const s=runs.at(-1),q=s.task,best=s.kept[0],usual=s.constants[0],n=q.cases.length;
    $("Output").hidden=false;$("Changes").textContent="";
    $("RunCount").textContent="Run "+runs.length+" of "+cap.runs+" · "+s.checked.toLocaleString("en-US")+" plans tested";
    $("Headline").textContent=!best?"No recorded wins yet":best.pass===n?"Worked on all "+n+" situations":"Best fit worked on "+best.pass+" of "+n;
    $("Summary").textContent=best?"Your usual choice worked on "+usual.pass+" of "+n+". "+(best.size?"The best saved rule switches between choices.":"A fixed choice ranks first.")+" "+s.distinct+" different decision patterns on these situations.":"Record at least one working choice to guide the search. Unknowns never count as successes.";
    $("Stages").replaceChildren();
    s.steps.forEach((step,i)=>{
      const stage=add($("Stages"),"div","","brCase");
      add(stage,"strong",(!i?"Starting choices":("Growth step "+i))+" · "+step.trials+" tested");
      strip(stage,s.trace[step.best]);
      const trace=details(stage,"Best rule so far · "+step.best);
      add(trace,"div",core.format(q,s.trace[step.best].tree),"brPlan");
      add(trace,"small",step.distinct+" distinct decision patterns so far. "+step.complete+" covered every recorded situation.");
      const missed=s.trace[step.best].hits.flatMap((h,j)=>h==="yes"?[]:[q.cases[j].name+" — "+labels[h]]);
      if(missed.length)add(trace,"p",missed.join("\n"));
      if(step.capped)add(stage,"small","Trial limit reached for this step.")
    });
    const compare=$("Comparison");compare.replaceChildren();
    add(compare,"p","Each step splits a rule where it failed or lacked evidence. Thresholds come from values you entered. This search tries up to three splits, 16 parent rules and 2,000 trials per growth step. Repeats count as trials.");
    add(compare,"p","Only one rule per decision pattern on your examples survives. Up to six with recorded wins are kept, favoring different outcomes across cases. Rank favors more wins, then fewer failures, then fewer conditions. Other rules could work better.");
    for(const row of s.constants){add(compare,"p","Always use "+q.actions[row.tree]);strip(compare,row)}
    for(const row of s.retests){add(compare,"small",row.edit);add(compare,"div",core.format(q,row.tree),"brPlan");strip(compare,row)}
    $("Picks").hidden=!best;
    if(best){
      $("Choice").replaceChildren();
      s.kept.forEach((row,i)=>$("Choice").add(new Option("Rule "+(i+1)+" · "+total(row)+" worked · "+row.size+(row.size===1?" switch":" switches"),String(i))));
      $("New").replaceChildren();q.signals.forEach((name,i)=>field($("New"),name,"Try"+i,"",resetPreview,"Number",true));
      showOption()
    }
    showArchive();focus($("Output"))
  }
  $("Run").onclick=()=>{
    try{
      error();
      if(runs.length&&!edited)return showRun();
      if(runs.length>=cap.runs)throw Error("Eight runs recorded. Save your work, then start a new search.");
      const run=core.solve(task,runs.at(-1));
      runs.push(run);task=clone(run.task);edited=false;unsaved=true;render();
      $("SaveStatus").textContent="Only checked runs are saved. Download a copy before closing.";showRun()
    }catch(e){error(e)}
  };
  $("Choice").onchange=showOption;
  $("Apply").onclick=()=>{
    resetPreview();const pane=$("Proposal");pane.hidden=false;
    try{
      const s=runs.at(-1),q=s.task,row=s.kept[Number($("Choice").value)];
      pending=core.predict(q,row.tree,q.signals.map((_,i)=>$("Try"+i).value));
      const choice=pending.choice;
      pane.textContent=["One saved rule · example only"].concat(pending.trace,["This rule chooses “"+choice+"”.","Outcome unknown. Test it before recording a result."]).join("\n");
      window.RuleView.compare(q,pending.inputs,(values,mode)=>{
        values.forEach((v,i)=>$("Try"+i).value=v);$("Apply").click();
        $("TestMode").value=mode;$("TestMode").onchange();focus($("Try0"))
      });
      $("Record").hidden=task.cases.length>=cap.cases
    }catch(e){pane.textContent=e.message}
  };
  $("Record").onclick=()=>{if(pending)appendCase(pending.inputs)};
  $("Again").onclick=()=>focus($("Title"));
  $("Save").onclick=()=>{
    try{
      const blob=new Blob([core.save(runs)],{type:"application/json"}),a=document.createElement("a");
      a.href=URL.createObjectURL(blob);a.download="my-switching-rules.json";
      $("Archive").append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      unsaved=false;$("SaveStatus").textContent="Download requested. Check your files. Unchecked edits stay out of this copy."
    }catch(e){error(e)}
  };
  $("File").onchange=async()=>{
    const file=$("File").files[0];$("File").value="";if(!file)return;
    try{
      if(file.size>5000000)throw Error();
      const history=core.restore(await file.text());
      replace(history.at(-1).task,history,"Saved observations rechecked. Verify the source before relying on them.")
    }catch{error(Error("Could not verify the saved rules. Check the file and version."))}
  };
  render();
  window.branchUI={
    dirty,
    open(data){
      if(!data){focus($("Title"));return true}
      const seen=new Set(),list=[];
      for(const a of data.actions||[]){
        const k=key(a);
        if(k&&!seen.has(k)&&a.length<=600&&list.length<cap.actions){list.push(a);seen.add(k)}
      }
      const note="Copied "+list.length+" choices. Review them and put the usual one first. Enter the outcomes yourself. No results have been assumed."+
        (list.length<(data.actions||[]).length?" Includes up to five distinct choices, each up to 600 characters.":"");
      const ok=replace(blank(data.goal||"",list),[],note);if(ok)edited=true;
      return ok
    }
  }
})();

