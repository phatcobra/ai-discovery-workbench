;(()=>{
  "use strict";
  const engine=window.PersonalPlan,cap=engine.limits,$=id=>document.getElementById("np"+id);
  const copy=x=>JSON.parse(JSON.stringify(x));
  const metric=()=>({name:"",op:"<=",target:""});
  const item=n=>({name:"",min:"0",max:"1",values:Array(n).fill("")});
  const blank=()=>({title:"",metrics:[metric(),{...metric(),op:">="}],items:[item(2),item(2)],goal:0,direction:"min",blocks:[]});
  const example={...blank(),title:"Fill two garden beds",metrics:[
    {name:"Cost",op:"<=",target:"34"},{name:"Litres",op:">=",target:"60"}],
    items:[{name:"Small bag",min:"0",max:"6",values:["5.50","10"]},
           {name:"Medium bag",min:"0",max:"3",values:["9","20"]},
           {name:"Large bag",min:"0",max:"2",values:["13.25","30"]}]};
  let draft=blank(),runs=[],edited=false,unsaved=false,changes=[],prepDirty=false;
  const dirty=()=>edited||unsaved||prepDirty;
  const jump=id=>{$(id).focus({preventScroll:true});$(id).scrollIntoView({block:"start"})};
  function add(parent,tag,text="",cls=""){
    const el=document.createElement(tag);el.textContent=text;
    if(cls)el.className=cls;
    parent.append(el);return el
  }
  const row=parent=>add(parent,"div","","npRow");
  const card=parent=>add(parent,"div","","npCard");
  const tag=(m,j)=>m.name.trim()||"Measurement "+(j+1);
  const rule=m=>m.name+(m.op?" "+({"<=":"≤",">=":"≥","=":"="})[m.op]+" "+m.target:"");
  const mix=(p,q)=>q.map((v,i)=>v+" × "+(p.items[i].name||"item "+(i+1))).join(" · ");
  function error(message=""){$("Error").textContent=message;if(message)jump("Error")}
  function button(parent,text,action){
    const el=add(parent,"button",text);el.type="button";el.onclick=action;return el
  }
  function update(){
    const valid=draft.items.every(a=>/^\d{1,4}$/.test(a.min)&&/^\d{1,4}$/.test(a.max)&&+a.min<=+a.max);
    const size=valid?draft.items.reduce((n,a)=>n*BigInt(+a.max-Number(a.min)+1),1n):null;
    $("Space").textContent=(valid?size.toLocaleString("en-US")+" possible mixes":"Check the quantity ranges")+" · limit 50,000 per round";
    $("Space").classList.toggle("npBad",!valid||size>BigInt(cap.space));
    $("State").textContent=edited&&runs.length?"Inputs changed. Check again to update the results below.":"";
    $("Results").querySelectorAll("[data-np-block]").forEach(b=>b.disabled=edited||draft.blocks.length>=cap.blocks);
  }
  function clearAnswer(){
    $("Policy").hidden=true;$("PrepError").textContent="";
    $("DownloadPrep").onclick=null
  }
  function change(){edited=true;clearAnswer();error();update()}
  function field(parent,label,id,obj,key,mode="",placeholder="",extra=()=>{}){
    const box=add(parent,"label");add(box,"span",label);
    const input=add(box,"input");input.id="np"+id;input.value=obj[key];
    // A maxlength on a decimal could silently change a pasted value.
    if(mode)input.inputMode=mode;
    else input.maxLength=80;
    input.placeholder=placeholder;
    input.oninput=()=>{obj[key]=input.value;extra();change()};
    return input
  }
  function labelMetrics(){
    $("Goal").replaceChildren();
    draft.metrics.forEach((m,j)=>{
      const label=tag(m,j);add($("Goal"),"option",label).value=j;
      draft.items.forEach((_,i)=>$("Value"+i+"_"+j).previousElementSibling.textContent=label+" per unit")
    });
    $("Goal").value=draft.goal;
    renderChanges()
  }
  function blocks(){
    const panel=$("Blocks");panel.replaceChildren();
    if(!draft.blocks.length)return;
    add(panel,"strong","Excluded mixes · "+draft.blocks.length+" / "+cap.blocks);
    add(panel,"small","Each exclusion applies to the exact quantities shown, even if you rename items. Remove exclusions to add or remove items.");
    draft.blocks.forEach((q,i)=>{
      const line=card(panel);add(line,"span",mix(draft,q));
      button(line,"Allow this mix",()=>{draft.blocks.splice(i,1);redraw()})
    })
  }
  function render(){
    $("Title").value=draft.title;$("Direction").value=draft.direction;
    $("Metrics").replaceChildren();$("Items").replaceChildren();
    draft.metrics.forEach((m,j)=>{
      const box=card($("Metrics"));
      field(box,"Measurement "+(j+1),"Metric"+j,m,"name","",["Cost","Servings"][j]||"Name and unit",labelMetrics);
      const group=row(box),op=add(add(group,"label","Rule"),"select");op.id="npOp"+j;
      for(const [v,t] of [["<=","≤ At most"],[">=","≥ At least"],["=","= Exactly"],["","No limit"]])add(op,"option",t).value=v;
      op.value=m.op;
      const target=field(group,"Target","Target"+j,m,"target","decimal","",renderChanges);
      target.disabled=!m.op;
      op.onchange=()=>{
        m.op=op.value;target.disabled=!m.op;if(!m.op)target.value=m.target="";
        for(const c of changes)c[j]="";
        renderChanges();change()
      };
      if(draft.metrics.length>1)button(box,"Remove measurement "+(j+1),()=>{
        draft.metrics.splice(j,1);draft.items.forEach(a=>a.values.splice(j,1));changes.forEach(row=>row.splice(j,1));
        if(draft.goal===j)draft.goal=0;else if(draft.goal>j)draft.goal--;
        redraw()
      })
    });
    draft.items.forEach((a,i)=>{
      const box=card($("Items"));
      field(box,"Item "+(i+1),"Item"+i,a,"name","","Item name",blocks);
      const range=row(box);
      field(range,"Minimum","Min"+i,a,"min","numeric");
      field(range,"Maximum","Max"+i,a,"max","numeric");
      const values=row(box);
      draft.metrics.forEach((m,j)=>field(values,"","Value"+i+"_"+j,a.values,j,"decimal"));
      if(draft.items.length>1)button(box,"Remove item "+(i+1),()=>{
        draft.items.splice(i,1);redraw()
      }).disabled=!!draft.blocks.length
    });
    $("AddMetric").disabled=draft.metrics.length>=cap.metrics;
    $("AddItem").disabled=draft.items.length>=cap.items||!!draft.blocks.length;
    labelMetrics();blocks();update()
  }
  function redraw(){render();change()}
  $("Title").oninput=()=>{draft.title=$("Title").value;change()};
  $("Direction").onchange=()=>{draft.direction=$("Direction").value;change()};
  $("Goal").onchange=()=>{draft.goal=Number($("Goal").value);change()};
  $("AddMetric").onclick=()=>{
    draft.metrics.push(metric());draft.items.forEach(a=>a.values.push(""));changes.forEach(row=>row.push(""));redraw();jump("Metric"+(draft.metrics.length-1))
  };
  $("AddItem").onclick=()=>{draft.items.push(item(draft.metrics.length));redraw();jump("Item"+(draft.items.length-1))};
  function detail(parent,title){
    const d=add(parent,"details");add(d,"summary",title);return d
  }
  function result(parent,run,n,latest){
    const {plan:p,passed,blocked,tested,tied}=run,m=p.metrics[p.goal];
    const goal=(p.direction==="min"?"Lowest ":"Highest ")+m.name;
    add(parent,"small","Round "+n+(p.title?" · "+p.title:""));
    add(parent,"h3",passed?goal+" = "+run.best[0].totals[p.goal]:"No mix fits",passed?"npGood":"npBad");
    add(parent,"p",passed+" passed · "+(tested-passed-blocked)+" failed · "+blocked+" excluded · "+tested+" checked");
    const rules=detail(parent,"Review inputs for round "+n);
    add(rules,"p",goal+" · "+p.metrics.map(rule).join(" · "));
    p.items.forEach(a=>add(rules,"p",a.name+" ("+a.min+"–"+a.max+") · "+a.values.map((v,j)=>p.metrics[j].name+" "+v).join(" · ")));
    p.blocks.forEach(q=>add(rules,"small","Excluded · "+mix(p,q)));
    function witness(box,w){
      add(box,"strong",mix(p,w.counts));
      const calc=detail(box,"Check the arithmetic");
      p.metrics.forEach((metric,j)=>{
        const fail=w.failed.includes(j);
        const label=metric.name+" "+w.totals[j]+(metric.op?(fail?" · failed ":" · passed ")+rule(metric).slice(metric.name.length):"");
        box.insertBefore(add(box,"small",label,fail?"npBad":"npGood"),calc);
        add(calc,"p",metric.name+" = "+w.counts.map((v,i)=>v+" × ("+p.items[i].values[j]+")").join(" + ")+" = "+w.totals[j])
      })
    }
    if(passed){
      add(parent,"small",tied+" at the optimum. Showing "+run.best.length+" of "+passed+" passing mixes, recalculated and checked.");
      if(run.best.length>1){
        const compare=detail(parent,"Compare passing mixes");
        add(compare,"small","Quantities in order · "+p.items.map(a=>a.name).join(" / "));
        run.best.forEach((w,i)=>{
          const line=card(compare);
          add(line,"strong","#"+(i+1)+" · "+w.counts.join(" / "));
          add(line,"small",p.metrics.map((metric,j)=>metric.name+" "+w.totals[j]).join(" · "))
        })
      }
      run.best.forEach((w,i)=>{
        const box=card(parent);add(box,"small","#"+(i+1)+" · "+(i===0?"Best mix":i<tied?"Tied for best":"Alternative"));
        witness(box,w);
        if(latest)button(box,"Exclude this mix and recheck",()=>{
          if(edited)return;
          const next=copy(p);next.blocks.push(w.counts);runPlan(next)
        }).dataset.npBlock=i
      })
    }else if(blocked===tested)add(parent,"p","Every mix is excluded. Allow a mix or widen the ranges.");
    if(tested>passed+blocked){
      const fails=detail(parent,"Why did mixes fail?");fails.open=!passed;
      add(fails,"small","A mix can fail several rules. Each example comes closest to that rule among its failures.");
      run.failures.forEach((count,j)=>{
        if(!count)return;
        const box=card(fails);
        add(box,"strong",count+" missed "+rule(p.metrics[j]),"npBad");
        witness(box,run.misses[j])
      });
      const impossible=p.metrics.filter((_,j)=>run.failures[j]===tested-blocked);
      if(!passed)add(fails,"p",impossible.length?
        "No allowed mix meets "+impossible.map(rule).join(" or ")+". Try adjusting the limits or changing the item ranges.":
        "Each rule can be met separately, but no allowed mix meets them together. Try changing one limit.")
    }
    if(latest)button(parent,"Edit inputs",()=>jump("Title"));
    else button(parent,"Use these inputs again",()=>{
      if(edited&&!confirm("Replace your unchecked edits?"))return;
      if(changes.length&&!confirm("Clear the possible changes for this new set of inputs?"))return;
      changes=[];prepDirty=false;draft=copy(p);redraw();jump("Title")
    })
  }
  function output(){
    $("Results").replaceChildren();$("History").replaceChildren();
    $("Results").hidden=$("Archive").hidden=!runs.length;
    if(!runs.length)return;
    result(add($("Results"),"div","","panel"),runs.at(-1),runs.length,true);
    for(let i=runs.length-2;i>=0;i--){
      const r=runs[i],m=r.plan.metrics[r.plan.goal].name;
      const title="Round "+(i+1)+" · "+(r.passed?m+" "+r.best[0].totals[r.plan.goal]:"No mix fits");
      result(detail($("History"),title),r,i+1,false)
    }
    update()
  }
  function runPlan(input){
    try{
      if(runs.length>=cap.rounds)throw Error("12 rounds reached. Download your rounds, then start a new plan.");
      const run=engine.solve(input);
      runs.push(run);draft=copy(run.plan);edited=false;unsaved=true;
      clearAnswer();error();render();output();jump("Results")
    }catch(e){error(e.message)}
  }
  $("Run").onclick=()=>runPlan(draft);
  function replace(input,history=[],rows=[]){
    if(dirty()&&!confirm("Replace this plan and all rounds? Download both your checked rounds and preparation plan first to keep them."))return false;
    draft=copy(input);runs=history;edited=unsaved=prepDirty=false;changes=copy(rows);
    clearAnswer();error();render();output();$("Load").open=false;$("Prep").open=!!rows.length;
    jump(runs.length?"Results":"Start");return true
  }
  function renderChanges(){
    const box=$("Changes");box.replaceChildren();
    changes.forEach((row,k)=>{
      const group=card(box);
      add(group,"strong","Possible change "+(k+1));
      let fields=0;
      draft.metrics.forEach((m,j)=>{
        if(!["<=",">="].includes(m.op))return;
        const panel=add(group,"label",tag(m,j)+(m.op===">="?" · at least":" · at most"));
        const input=add(panel,"input");input.id="npChange"+k+"_"+j;input.inputMode="decimal";
        input.placeholder="Keep "+(m.target||"original");input.value=row[j];
        input.oninput=()=>{row[j]=input.value;prepDirty=true;clearAnswer()};fields++
      });
      if(!fields)add(group,"small","Set an At least or At most rule above first.");
      button(group,"Remove change "+(k+1),()=>{changes.splice(k,1);prepDirty=true;clearAnswer();renderChanges()})
    });
    $("AddChange").disabled=changes.length>=cap.scenarios;
  }
  $("AddChange").onclick=()=>{
    changes.push(draft.metrics.map(()=>""));prepDirty=true;clearAnswer();renderChanges();
    const input=$("Changes").lastElementChild.querySelector("input");if(input)input.focus()
  };
  $("EditPrep").onclick=()=>$("Changes").scrollIntoView({block:"start"});
  const shortMix=(p,q)=>q.flatMap((v,i)=>v?[v+" × "+p.items[i].name]:[]).join(" + ");
  function decide(index=null,saved=false){
    clearAnswer();
    try{
      const {cases,optimal,infeasible,frontier,tested}=engine.commit(draft,changes);
      const p=cases[0],j=p.goal,measure=p.metrics[j].name;
      const demo=JSON.stringify(p)===JSON.stringify(engine.prepare(engine.lunch().plan));
      const money=measure==="Cost ($)",fmt=value=>money?"$"+value:value;
      const description=k=>k===0?"Usual limits":cases[k].metrics.flatMap((m,i)=>
        m.target!==p.metrics[i].target&&changes[k-1][i]!==""?[rule(m)]:[]).join(" and ");
      const choices=$("PrepChoices"),answer=$("PrepAnswer");
      choices.replaceChildren();answer.replaceChildren();
      $("PrepTitle").textContent=p.title||"Preparation plan";
      $("PrepLimits").textContent=tested.toLocaleString("en-US")+" quantity combinations checked for each of "+
        cases.length+" situations. Each item counts as one unit, regardless of size. Unnecessary extras are excluded. Only the listed situations are covered.";
      const current=frontier.length?(index??frontier.length-1):0;
      if(!Number.isInteger(current)||current<0||current>=Math.max(1,frontier.length))throw Error("Check the saved choice.");
      let selection=current;
      if(infeasible.length){
        $("PrepLead").textContent="No start can cover every listed situation. Even with a free choice, no final mix meets these requirements.";
        for(const k of infeasible)add(answer,"p",description(k),"npBad")
      }else{
        const first=frontier[0],last=frontier.at(-1),cost=p.direction==="min"?"more":"less";
        const unit=n=>n+(demo?" carton":" unit")+(n===1?"":"s");
        const gap=value=>fmt(value)+" "+cost+(money?"":" in "+measure);
        $("PrepLead").textContent="You can prepare "+unit(first.units)+" and still get the "+
          (money&&p.direction==="min"?"lowest price":"best result for "+measure)+
          " in every situation."+(last.units>first.units?" Prepare "+unit(last.units)+" if you can accept up to "+
          gap(last.regret)+" than if you waited.":" No larger start covers all situations.");
        function select(at){
          if(selection!==at)prepDirty=true;
          selection=at;answer.replaceChildren();
          const r=frontier[at];
          for(const b of choices.querySelectorAll("button"))b.setAttribute("aria-pressed",String(+b.value===at));
          const top=add(answer,"div","","npPick");
          add(top,"strong",r.units?"Prepare first":"Start with nothing");
          add(top,"p",shortMix(p,r.counts)||"Wait until you know which change applies.","npReady");
          add(top,"small",r.regret==="0"?"Matches the best outcome in every listed situation.":
            "Largest difference from waiting · "+gap(r.regret)+".");
          if(demo){
            const amounts=engine.verify(p,r.counts).totals;
            add(top,"p","Your "+fmt(amounts[3])+" start gives you "+amounts[0]+" wraps, "+amounts[1]+" fruit portions and "+amounts[2]+" drinks.");
            const key=detail(top,"What is in each carton?");
            for(const b of p.items){
              const parts=b.values.slice(0,3).flatMap((v,k)=>+v?[v+" "+["wraps","fruit","drinks"][k]]:[]);
              add(key,"p",b.name+" · "+parts.join(" + ")+" for "+fmt(b.values[3]))
            }
          }
          add(answer,"h3","Then pick one finish");
          add(answer,"small","The amounts below are additions to your start. Use only one row.");
          r.finals.forEach((w,k)=>{
            const group=card(answer);
            add(group,"h4",description(k));
            const extra=shortMix(p,w.counts.map((v,i)=>v-r.counts[i]));
            add(group,"strong",extra?"Add "+extra:"Ready as is","npGood");
            add(group,"small",(money?"Total":measure)+" "+fmt(w.totals[j])+" · Best if you waited "+fmt(optimal[k]));
            const verify=detail(group,"Show final mix and checks");
            add(verify,"strong",shortMix(p,w.counts)||"No items");
            cases[k].metrics.forEach((m,i)=>add(verify,"p",m.name+" = "+w.totals[i]+(m.op?" · "+rule(m):"")))
          })
        }
        if(frontier.length<=4){
          frontier.forEach((r,k)=>button(choices,unit(r.units)+" first",()=>select(k)).value=k)
        }else{
          const dropdown=add(add(choices,"label","How much to prepare"),"select");
          frontier.forEach((r,k)=>add(dropdown,"option",unit(r.units)+" · "+measure+" gap "+r.regret).value=k);
          dropdown.value=current;dropdown.onchange=()=>select(Number(dropdown.value))
        }
        select(current)
      }
      $("DownloadPrep").onclick=()=>{
        const data={version:"prepare-1",plan:p,scenarios:changes,choice:selection};
        download(data,"preparation-plan.json");prepDirty=edited=false
      };
      prepDirty=!saved;$("Prep").open=true;$("Policy").hidden=false;jump("Policy")
    }catch(e){$("PrepError").textContent=e.message;jump("PrepError")}
  }
  $("Decide").onclick=()=>decide();
  $("Lunch").onclick=()=>{
    const {plan,scenarios}=engine.lunch();
    if(replace(plan,[],scenarios))decide()
  };
  $("Example").onclick=()=>replace(example);
  $("Blank").onclick=()=>replace(blank());
  $("File").onchange=async()=>{
    const file=$("File").files[0];if(!file)return;
    try{
      if(file.size>1024*1024)throw Error("Use a saved plan under 1 MB.");
      const doc=JSON.parse(await file.text());
      if(doc.version==="prepare-1"){
        if(Object.keys(doc).sort().join()!=="choice,plan,scenarios,version")throw Error("Check the saved fields.");
        const check=engine.commit(doc.plan,doc.scenarios);
        if(!Number.isInteger(doc.choice)||doc.choice<0||doc.choice>=Math.max(1,check.frontier.length))throw Error("Check the saved choice.");
        if(replace(doc.plan,[],doc.scenarios))decide(doc.choice,true);
        return
      }
      const history=engine.restore(doc);
      replace(history.at(-1).plan,history)
    }catch(e){error(e instanceof SyntaxError?"Choose a valid plan JSON file.":e.message)}
    finally{$("File").value=""}
  };
  function download(data,name){
    const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"});
    const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }
  $("Save").onclick=()=>{download({version:engine.version,runs},"my-checked-plan.json");unsaved=false};
  render();
  window.personalNumbers={open(){jump("Start")},dirty,tighten(limits){
    const {plan}=engine.lunch();
    plan.title="Lunch · stricter requirements";
    plan.metrics.forEach((m,i)=>m.target=String(limits[i]));
    if(replace(plan))runPlan(plan)
  }}
})();
