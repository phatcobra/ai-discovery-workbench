;(()=>{
  "use strict";
  const study=window.RetryStudy, {rows,models,summary,sensitivity}=study;
  const el=k=>document.getElementById("rt"+k);
  function add(root,tag,text="",cls=""){
    const item=document.createElement(tag);
    item.textContent=text;
    if(cls)item.className=cls;
    root.append(item);
    return item
  }
  function line(root,title,value,detail="",style=""){
    const item=add(root,"div","","rtLine");
    add(item,"span",title);add(item,"strong",value,style);
    if(detail)add(item,"small",detail)
  }
  const passed=x=>x[1]==="pass"&&x[2]==="pass";
  const all=summary.all, joint=all.shared;
  const sharedTasks=rows.filter(r=>r.starts.some(a=>a.other!==null&&a.same!==null)).length;
  el("Matched").textContent="Switching models had "+joint.onlyOther+" wins and "+joint.onlySame+" losses in "+joint.n+" matched comparisons.";
  el("Ties").textContent="Both retries passed in "+joint.both+" comparisons. Both failed in "+joint.neither+".";
  el("Caution").textContent="Only "+sharedTasks+" tasks had both retries available after a failure. The advantage shrinks when the answer order changes.";
  function inspect(){
    const row=rows.find(r=>r.id===el("Task").value),start=row.starts[Number(el("Start").value)];
    const flat=row.samples.flat(),perModel=row.samples[0].length;
    const name=i=>models[Math.floor(i/perModel)]+" #"+(i%perModel+1);
    const trace=el("Trace"),samples=el("Samples");
    trace.replaceChildren();samples.replaceChildren();
    function show(label,i){
      if(i===null)return line(trace,label,"Unavailable","No different basic pass from this model.");
      const ok=passed(flat[i]);
      line(trace,label,name(i),ok?"Passed both tests.":"Passed basic tests, failed extra tests.",ok?"rtGood":"rtBad")
    }
    if(start.first===null){
      add(trace,"p","No basic pass from the starting model. The retry rule never starts here.")
    }else{
      show("First choice",start.first);
      if(passed(flat[start.first]))add(trace,"p","No retry needed. Keep the first choice.");
      else{
        show("Same model",start.same);
        show("Other model",start.other)
      }
    }
    const good=flat.flatMap((x,i)=>passed(x)?[i]:[]);
    const unique=new Set(good.map(i=>flat[i][0])).size;
    el("Sole").textContent=good.length+" of "+flat.length+" submissions passed both tests. "+
      (unique===1?"Only one distinct program passed, submitted as "+good.map(name).join(", ")+"."
        :unique?unique+" different program hashes passed.":"Neither model supplied a passing program.");
    row.samples.forEach((group,m)=>{
      const box=add(samples,"div");add(box,"h3",models[m]);
      group.forEach(([id,base,extra],i)=>{
        const result=base!=="pass"?"Basic failed":extra==="pass"?"Both passed":"Extra failed";
        line(box,"#"+(i+1)+" · program "+id,result,"",passed(group[i])?"rtGood":"rtBad")
      })
    })
  }
  rows.forEach(r=>el("Task").add(new Option(r.id,r.id)));
  models.forEach((name,i)=>el("Start").add(new Option(name,String(i))));
  el("Task").value="HumanEval/55";
  el("Task").onchange=el("Start").onchange=inspect;inspect();
  const policy=[["same","Same model"],["other","Other model"],["hybrid","Switch if possible, else retry same model"]];
  function report(box,r){
    add(box,"p",r.kept+" first choices passed both tests. "+r.failed+" failed the extra tests. "+r.noFirst+" had no basic pass.");
    for(const [k,label] of policy){
      const p=r[k];
      line(box,label,p.total+" / "+r.n+" passed",p.rescued+" recoveries from "+p.attempts+" retries. "+p.missing+" unavailable.")
    }
  }
  el("Scope").textContent=rows.length+" tasks, each started once with each model. These starts share submissions. Missing retries add no successes.";
  report(el("All"),all);
  function order(box,label,r){
    const n=r.shared;
    add(box,"p",label+" · "+n.onlyOther.toFixed(2)+" wins and "+n.onlySame.toFixed(2)+" losses for switching on average. "+
      "Total passes averaged "+r.same.total.toFixed(2)+" for same model and "+r.other.total.toFixed(2)+" for switching.")
  }
  add(el("Order"),"small","These are expected counts under random order within each model and task. Fractional results come from averaging the same saved answers. No new trials were run.");
  order(el("Order"),"All starts",sensitivity.all);
  models.forEach((name,i)=>{
    const box=el("Model"),r=summary.byModel[i],s=r.shared;
    add(box,"h3","Start with "+name);
    add(box,"small","In "+s.n+" matched comparisons, only switching worked in "+s.onlyOther+", only staying worked in "+s.onlySame+", and "+(s.both+s.neither)+" tied.");
    report(box,r);
    order(el("Order"),name+" first",sensitivity.byModel[i])
  });
  summary.pools.forEach((p,i)=>{
    line(el("Pool"),models[i]||"Both models together",p.solved+" / "+p.tasks+" tasks solved",
      p.sole+" tasks had one distinct passing program. "+p.distinct+" distinct passes counted across tasks.")
  })
})();
