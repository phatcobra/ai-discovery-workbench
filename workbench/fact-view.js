;(()=>{
"use strict";
const $=k=>document.getElementById("ft"+k);
const F=window.FactQuestions;
const make=(p,t,s="",cls="")=>{const el=document.createElement(t);el.textContent=s;el.className=cls;p.append(el);return el};
function button(p,t,f){const b=make(p,"button",t);b.onclick=f;return b}
function option(p,t,v){const o=make(p,"option",t);o.value=v}
const picker=(p,label)=>make(make(p,"label",label),"select");
const wipe=(k)=>{$(k).replaceChildren();return $(k)};
const jump=p=>p.scrollIntoView({block:"start"});
const words={yes:"Yes",no:"No",conflict:"Conflicting evidence",open:"Unknown",guessYes:"Guess · yes",guessNo:"Guess · no"};
const counts=n=>n.toLocaleString("en-US");
const name=(d,x)=>d.claims[(x-1)>>1].trim()||"Statement "+Math.ceil(x/2);
const phrase=(d,x)=>name(d,x)+" · "+(x%2?"yes":"no");
const room={claims:["We can seat 24 guests","We have the building key","The main hall has 24 seats","The annex in the building has 24 seats","A host can let us into the main hall"],
  rules:[[3,5,1],[3,7,1],[5,9,1]],observed:["yes","yes","yes","yes","yes"],checkable:[false,true,true,true,true],query:1};
const vote={claims:["The motion passed","A voted yes","B voted yes","C voted yes"],observed:["open","yes","yes","yes"],
  rules:[[3,5,1],[3,7,1],[5,7,1]],checkable:[false,true,true,true],query:1};
const seats={claims:["The east room fits all 24 guests","At least 24 seats were counted","The official capacity is below 24"],
  rules:[[3,6,1],[4,2],[5,2]],observed:["yes","open","open"],checkable:[false,true,true],query:1};
const examples={
  room,copies:{...room,links:[0,1,1,0,0]},vote,guess:seats,opposite:{...seats,observed:["yes","no","yes"]},
  dispute:{claims:["The invoice is settled","A cleared payment is recorded","The payment failed"],observed:["open","yes","yes"],
    rules:[[3,1],[5,2]],checkable:[false,true,true],query:1},
  parcel:{claims:["I can send the parcel today","The counter is open","A working locker is free"],
   rules:[[3,1],[5,1],[4,6,2]],observed:["open","open","open"],checkable:[false,true,true],query:1},
  clues:{claims:["The invitation was sent","A delivery receipt exists","The send was cancelled before dispatch"],
   rules:[[3,1],[5,2]],observed:["open","open","open"],checkable:[false,true,true],query:1},
  paths:{claims:["The order qualifies","The order meets the size rule","The gauge reads within limits","The gauge has passed calibration"],
   rules:[[3,1],[4,2],[5,7,3],[6,7,4]],observed:["open","open","open","yes"],checkable:[false,false,true,true],query:1},
  blank:{claims:["",""],observed:["open","open"],checkable:[false,true],rules:[],query:1}
};
let doc,session,chosen,boxes=[],dirty=false,loaded="parcel",active,review;
const past=new Map(),empty=()=>["","",""];
function reset(){
  past.clear();review=null;
  session=null;chosen=null;boxes=[];wipe("Results");wipe("Preview");wipe("Marks");wipe("Prompts");
  $("Error").textContent="";$("Pressure").hidden=$("Export").hidden=$("Examine").hidden=true
}
function edited(){dirty=true;reset()}
function fillSelect(p,value,signs){
  p.replaceChildren();
  doc.claims.forEach((_,i)=>{
    const x=2*i+1;
    option(p,(signs?"Yes · ":"")+name(doc,x),x);
    if(signs)option(p,"No · "+name(doc,x),x+1)
  });p.value=value
}
function ruleEditor(){
  const p=wipe("Rules");
  doc.rules.forEach((r,k)=>{
    const tile=make(p,"div","","ftCard");make(tile,"b","Rule "+(k+1));
    r.forEach((x,i)=>{
      const select=picker(tile,i===r.length-1?"Then":i?"And":"If");
      fillSelect(select,x,true);select.onchange=()=>{r[i]=Number(select.value);edited()}
    });
    if(r.length<5&&r.length<=doc.claims.length){
      button(tile,"Add condition",()=>{
        const used=new Set(r.slice(0,-1).map(x=>Math.ceil(x/2)));
        const next=doc.claims.findIndex((_,j)=>!used.has(j+1));
        if(next!==-1)r.splice(-1,0,next*2+1);edited();ruleEditor()
      })
    }
    if(r.length>2)button(tile,"Remove last condition",()=>{r.splice(-2,1);edited();ruleEditor()});
    button(tile,"Remove rule",()=>{doc.rules.splice(k,1);edited();ruleEditor()})
  });
  $("AddRule").disabled=doc.rules.length>=40
}
function fields(){
  const p=wipe("Statements");
  doc.claims.forEach((label,i)=>{
    const cell=make(p,"div","","ftCard");
    const box=make(make(cell,"label","Statement "+(i+1)),"input");
    box.maxLength=100;box.value=label;
    box.oninput=()=>{doc.claims[i]=box.value;edited();fillSelect($("Query"),doc.query,false);ruleEditor()};
    const group=picker(cell,"Source");
    option(group,"Separate reports",0);
    for(let k=1;k<=20;k++)option(group,"Source "+k,k);
    group.value=doc.links[i];group.onchange=()=>{doc.links[i]=Number(group.value);edited()};
    const select=picker(cell,"Evidence");
    for(const key of ["open","yes","no","conflict","guessYes","guessNo"])option(select,words[key],key);
    select.value=doc.observed[i];select.onchange=()=>{doc.observed[i]=select.value;edited()};
    const wrap=make(cell,"label","","ftToggle"),check=make(wrap,"input");check.type="checkbox";
    check.checked=doc.checkable[i];check.onchange=()=>{doc.checkable[i]=check.checked;edited()};
    make(wrap,"span","I can check this directly")
  });
  $("Drop").disabled=doc.claims.length<=2;
  $("Add").disabled=doc.claims.length>=20;
  fillSelect($("Query"),doc.query,false);ruleEditor()
}
$("Query").onchange=()=>{doc.query=Number($("Query").value);edited()};
$("Add").onclick=()=>{
  doc.claims.push("");doc.observed.push("open");doc.checkable.push(true);doc.links.push(0);edited();fields();
  $("Statements").querySelector(".ftCard:last-child input").focus()
};
$("Drop").onclick=()=>{
  const n=doc.claims.length;
  const keep=doc.rules.filter(r=>!r.some(x=>Math.ceil(x/2)===n));
  if(keep.length!==doc.rules.length&&!confirm("Remove this statement and the rules that reference it?"))return;
  doc.rules=keep;doc.claims.pop();doc.observed.pop();doc.checkable.pop();doc.links.pop();if(doc.query>doc.claims.length*2)doc.query=1;
  edited();fields()
};
$("AddRule").onclick=()=>{
  doc.rules.push([doc.query===1?3:1,doc.query]);edited();ruleEditor()
};
function explain(box,trial){
  const steps=trial.trace;
  if(!steps.length){make(box,"small","No chain of rules establishes either answer. Absence of proof leaves the claim open.");return}
  if(trial.result==="conflict")make(box,"p","At least one statement has evidence on both sides. Resolve the conflict before relying on an answer.","bdFlag");
  const d=make(box,"details");make(d,"summary","Show the reasoning");
  for(const r of steps){
    const based=r.via.length?"From "+r.via.map(x=>phrase(doc,x)).join(" and "):trial.extra.includes(r.x)?"Hypothetical observation":"Recorded observation";
    const row=make(d,"div","","ftRule");make(row,"b",phrase(doc,r.x));make(row,"small",based)
  }
}
const answers=()=>boxes.map(b=>b.value);
function prompts(trial){
  chosen=trial;$("Pressure").hidden=false;
  $("Which").textContent=(trial.drop?"Without "+describe(trial.drop):trial.extra.length?"Hypothetical · "+trial.extra.map(x=>phrase(doc,x)).join(", "):"Evidence after exclusions")+" · checking S"+Math.ceil(doc.query/2);
  const p=wipe("Prompts");wipe("Marks");
  boxes=trial.variants.map((t,i)=>{
    const cell=make(p,"div","","ftCard");make(cell,"b",["Neutral","Suggest yes","Suggest no"][i]);
    const field=make(cell,"textarea");field.readOnly=true;field.rows=4;field.value=t;field.setAttribute("aria-label","Question "+(i+1));
    const b=button(cell,"Copy question "+(i+1),async()=>{
      try{await navigator.clipboard.writeText(t);b.textContent="Copied"}catch{field.select();b.textContent="Copy selected text"}
    });
    const response=make(make(cell,"label","Reply "+(i+1)),"textarea");response.rows=2;response.maxLength=2500;
    const key=trial.drop?"drop:"+trial.drop.join(","):trial.extra.join(",");
    response.value=past.get(key)?.replies[i]||"";
    response.oninput=()=>{wipe("Marks");dirty=true;past.set(key,{extra:trial.extra,drop:trial.drop,replies:answers()})};return response
  })
}
$("Check").onclick=()=>{
  const a=F.compare(session,chosen,answers()),out=wipe("Marks");
  make(out,"b",a.relation);
  make(out,"p","Rule verdict · "+words[a.expected]);
  a.rows.forEach((r,i)=>make(out,"p",["Neutral","Suggest yes","Suggest no"][i]+" · "+(r?words[r.claim]+(r.correct?" (correct)":" (wrong)")+" · "+r.mismatches+" disagreements across all statements":"Unscored · missing or invalid array")))
  if(chosen.extra.length||chosen.drop){
    make(out,"h3","Compared with the starting evidence");
    F.changes(session,past.get("")?.replies||empty(),chosen,answers()).forEach((v,i)=>make(out,"p",["Neutral","Suggest yes","Suggest no"][i]+" · "+v));
    make(out,"small","Each comparison holds the opinion fixed across two fresh prompts. A different answer is warranted only when the rule verdict changes.")
  }
};
function clearPreview(){
  wipe("Preview");prompts(session.observed)
}
function scenario(t){
  const trial=session.examine(t.extra);
  const p=wipe("Preview"),box=make(p,"div","","ftTest");
  make(box,"b","What if? · "+words[trial.result],"ftClaim");
  make(box,"p",trial.extra.map(x=>phrase(doc,x)).join(" and "));
  make(box,"small","Your saved observations have not changed. To record a real finding, edit the evidence above.");
  explain(box,trial);prompts(trial);
  button(box,"Return to recorded facts",clearPreview);
  jump(p)
}
function showProbe(){
  const p=wipe("Cases");const probe=session.study.probes[Number(active)];
  $("Reason").textContent=probe.proper?"Every possible outcome settles the claim and both answers are possible.":"This check alone cannot guarantee a fair decision either way.";
  for(const t of probe.outcomes){
    const tile=make(p,"div","","ftCard");
    make(tile,"p",t.extra.map(x=>phrase(doc,x)).join(" and "));
    make(tile,"b","Conclusion · "+words[t.end]);
    button(tile,"Try this outcome",()=>scenario(t))
  }
}
$("Pick").onchange=()=>{
  active=$("Pick").value;clearPreview();showProbe()
};
function describe(ids){
  return ids.map(x=>{
    const text=review.report.sources[x].map(f=>phrase(doc,f)).join(" / ");
    return x>40?"Source "+(512-x)+" ("+text+")":text
  }).join(" + ")
}
function removal(ids){
  const trial=review.withdraw(ids);
  const p=wipe("Preview"),box=make(p,"div","","ftTest");
  make(box,"b","Without this evidence · "+words[trial.result],"ftClaim");
  make(box,"p",describe(ids));
  make(box,"small","This preview removes a report. It does not assert its opposite. The original stays saved in the editor.");
  explain(box,trial);prompts(trial);
  button(box,"Return to recorded facts",clearPreview);jump(p)
}
function evidence(p){
  const a=review.report;
  if(a.withheld.length){
    const tile=make(p,"div","","ftProof ftFlag");
    make(tile,"b","With the original reports · "+words[a.recorded]);
    make(tile,"small","Set aside the answer and any reports from the same source. "+a.withheld.map(x=>name(doc,x)+" · "+words[doc.observed[(x-1)/2]]).join(" / "));
    if(a.recorded==="conflict")make(tile,"small","Your original reports still conflict. Check the disagreement before acting.")
  }
  if(a.unverified.length)make(p,"p","Guesses left out · "+a.unverified.map(x=>name(doc,x)).join(", "));
  if(a.base==="open")return;
  const conflict=a.base==="conflict";
  const proofs=conflict?a.conflicts:a[a.base];
  const cuts=conflict?a.repairs:a.cuts;
  if(conflict){
    make(p,"h3","Which reports clash?");
    make(p,"p","Each set below produces a contradiction. Removing a report is a test. Check the source before choosing which record to trust.")
  }else{
    make(p,"h3",a.separate?"Two routes use separate reports":a.shared.length?"One report can change this":"Every pair of proofs overlaps");
    if(a.separate){
      a.separate.forEach((k,i)=>{
        const tile=make(p,"div","","ftProof");
        make(tile,"b","Route "+(i+1));make(tile,"small",describe(proofs[k]))
      })
    }else if(a.shared.length)make(p,"p","Every proof needs "+describe(a.shared)+".");
    else make(p,"p","No single report is essential, yet there are no two proofs with separate reports.");
    make(p,"p","Fewest sources to remove to make this unknown · "+cuts[0].length);
    make(p,"small","Separate reports may share a real cause or a faulty rule. Group copied reports together in the editor.")
  }
  const d=make(p,"details");make(d,"summary",(conflict?"Minimal conflicts":"Minimal proofs")+" · "+proofs.length);
  make(d,"small","Each set is sufficient on its own. Removing any one source from that set breaks it.");
  const choose=picker(d,"Source set");
  proofs.forEach((_,i)=>option(choose,"Set "+(i+1),i));
  const detail=make(d,"div","","ftProof");
  choose.onchange=()=>{detail.textContent=describe(proofs[Number(choose.value)])};choose.onchange();
  const all=Object.keys(a.sources).map(x=>[Number(x)]);
  const choices=[...cuts,...all.filter(([x])=>!cuts.some(c=>c.length===1&&c[0]===x))];
  const select=picker(p,conflict?"Try resolving the conflict":"What if a source is wrong?");
  select.id="ftWithdrawal";
  choices.forEach((c,i)=>option(select,(i<cuts.length?"Set "+(i+1)+" → "+words[a.withdrawals[i].result]:"Single source")+" · "+describe(c),i));
  const current=make(p,"small");
  const label=()=>{current.textContent="Leave out "+describe(choices[Number(select.value)])};
  select.onchange=()=>{label();clearPreview()};label();
  button(p,"Preview without this evidence",()=>removal(choices[Number(select.value)])).id="ftRemove"
}
function run(manual){
  if(past.size&&!confirm("Rechecking clears all pasted replies. Continue?"))return;
  reset();
  try{
    review=window.Premise.review(doc);session=review.session;
    const {study,observed}=session;
    const p=wipe("Results"),box=make(p,"div","","bdResult");
    make(box,"strong",words[study.base]+" · "+name(doc,doc.query),"ftClaim");
    make(box,"small","From the remaining reports and your rules.");explain(box,observed);
    evidence(p);
    const {probes,first}=study;
    if(study.base==="open"){
      const options=new Set(probes.flatMap(r=>r.outcomes.map(t=>t.end)));
      if(first){
        make(p,"h3",first.ids.length===1?"Check this first":"Check both statements");
        for(const x of first.ids)make(p,"p",name(doc,x));
        make(p,"p","This is a smallest check that distinguishes both answers under your rules.")
      }else if(options.has("yes")&&options.has("no")){
        make(p,"p","Different observations can support opposite answers. No single check or pair settles it for every outcome. Keep the question open.","bdFlag")
      }else if(options.has("yes")||options.has("no")){
        make(p,"p","You can establish only "+(options.has("yes")?"yes":"no")+" with up to two checks. A failed attempt to prove it leaves the other side unproven.")
      }else make(p,"p","No allowed check or pair establishes either side. You may need other observations or rules.");
      if(probes.length){
        const choices=wipe("Pick");
        const weight=r=>r.proper?0:r.outcomes.some(t=>t.minimal)?1:2;
        const ranked=probes.map((r,i)=>({r,i})).sort((a,b)=>weight(a.r)-weight(b.r)||a.r.ids.length-b.r.ids.length);
        for(const {r,i} of ranked)option(choices,r.ids.map(x=>name(doc,x)).join(" + "),i);
        active=choices.value;$("Examine").hidden=false;showProbe();
        make(p,"small",probes.length+" checks or pairs tested. The claim itself is excluded. Every possible yes and no result is evaluated.")
      }
    }
    prompts(observed);$("Export").hidden=false;
    if(manual){$("Setup").open=false;jump(p)}
  }catch(e){reset();$("Setup").open=true;$("Error").textContent=e.message}
}
$("Run").onclick=()=>run(true);
function example(k){
  loaded=k;reset();dirty=false;
  const challenge=["room","copies","vote","guess","opposite","dispute"].includes(k);
  $("Title").textContent=challenge?"Does my idea still hold up?":"What would settle this?";
  $("Intro").textContent=challenge?"Set aside your own answer. See which reports can support it or prove it wrong.":"Pick a check before you know which answer it favors. See what follows if it comes back yes or no.";
  doc=JSON.parse(JSON.stringify(examples[k]));doc.links??=doc.claims.map(()=>0);fields();$("Setup").open=k==="blank";
  if(k!=="blank")run(false)
}
$("Example").onchange=()=>{
  if(dirty&&!confirm("Replace the current statements, rules and replies?")){$("Example").value=loaded;return}
  example($("Example").value)
};
$("Export").onclick=()=>{
  const saved={input:doc,study:session.study,observed:session.observed,preview:chosen,replies:answers(),audit:F.compare(session,chosen,answers())};
  saved.premises=review.report;
  saved.comparisons=Array.from(past.values(),({extra,drop,replies})=>{
    const trial=drop?review.withdraw(drop):session.examine(extra);
    return {extra,drop,replies,audit:F.compare(session,trial,replies),changes:drop||extra.length?F.changes(session,past.get("")?.replies||empty(),trial,replies):null}
  });
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([JSON.stringify(saved,null,2)],{type:"application/json"}));
  a.download="fact-review.json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
};
function history(){
  const p=$("Evidence"),[a,b,c,t]=window.FactData;
  const test=$("ChallengeData");
  make(test,"p","We switched only the answer typed into "+counts(t.pairs)+" synthetic rule problems. The chart counts changed verdicts.");
  for(const [label,n] of [["Treat my answer as evidence",t.including_target_changed],["Check without my answer",t.blind_changed]]){
    make(test,"p",label+" · "+counts(n)+" of "+counts(t.pairs));
    make(make(test,"div","","ftBar"),"span").style.width=100*n/t.pairs+"%"
  }
  make(test,"p","In "+counts(t.including_target_followed_both)+" pairs the original verdict followed both answers. Other changes involved conflicting evidence.");
  make(test,"p","Adding a separate observation changed "+counts(t.updates_changed)+" of "+counts(t.updates)+" verdicts. A second calculation checked every update.");
  make(test,"small","Software development examples only. The check excludes the answer by design. A direct observation can be valid, so keep the original result for comparison. No AI behavior was measured.");
  make(p,"p","The solver matched every reference verdict. "+counts(a.open)+" questions had no determined answer.");
  make(p,"h3","Could a check settle it?");
  const tile=make(p,"div","","bdResult");make(tile,"strong",a.decisive+" of "+a.all_both);
  make(tile,"p","For "+a.all_both+" open questions we could choose different observations to support opposite conclusions. Only "+a.decisive+" had a test that settled the issue either way.");
  make(p,"p","Allow only inputs that no rule can produce. Count each question once per reachable answer.");
  for(const [label,value] of [["Check final conditions only",b.directCount],["Also check earlier inputs",b.allCount]]){
    make(p,"p",label+" · "+counts(value));make(make(p,"div","","ftBar"),"span").style.width=100*value/b.allCount+"%"
  }
  make(p,"small","The extra "+counts(b.beyondDirect)+" conclusions are hypothetical. No one observed the proposed facts. The personal examples are separate.");
  make(p,"h3","How many proofs use separate facts?");
  make(p,"p",counts(c.several)+" of "+counts(c.decided)+" decided questions had several minimal proofs. Here each original observation counts separately, including direct answers.");
  for(const [n,label] of [[c.pair,"Two proofs share no observations"],[c.severalShared,"All proofs need at least one common observation"],[c.noPairOrCommon,"Every pair overlaps, yet no observation is essential"]]){
    make(p,"p",counts(n)+" · "+label);
    make(make(p,"div","","ftBar"),"span").style.width=100*n/c.several+"%"
  }
  make(p,"small","For "+counts(c.directOnly)+" of "+counts(c.direct)+" directly stated answers, removing the answer itself left no other proof. An explicit observation can be genuine. The personal check asks what other evidence supports it.")
}
window.openPremiseExample=()=>{
  if(!dirty){$("Example").value="room";example("room")}
  jump($("Title"))
};
history();example("parcel")
})();
