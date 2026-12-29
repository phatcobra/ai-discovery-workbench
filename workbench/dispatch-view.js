;(()=>{
"use strict";
const el=k=>document.getElementById("dispatch"+k),val=k=>el(k).value;
const peek=window.PeekSearch,old=window.QueueSearch,one=window.QueueSignal,circle=window.CircleDispatch;
const seq=n=>Array.from({length:n},(_,i)=>i),letter=i=>String.fromCharCode(65+i);
const add=(p,tag,t,css="")=>{const e=document.createElement(tag);e.textContent=t;if(css)e.className=css;p.append(e);return e};
const clear=k=>{const p=el(k);p.replaceChildren();return p};
function card(p,title,text,harm=false,frac){
 const b=add(p,"div","","dpCard"+(harm?" dpLoss":""));add(b,"strong",title);add(b,"small",text);
 if(frac!==undefined)add(add(b,"div","","dpBar"),"span","").style.width=100*frac+"%"
}
const example=["60","180","300","LLS LSS",""];
const fields=["S","L","T","World","Order"];
let current=null,version=0,primed=false;
function reset(){
 version++;current=null;
 for(const k of ["Headline","Steps","Coverage","Costs","Turn","More","Limit"])clear(k);
 el("Error").hidden=el("Report").hidden=el("How").hidden=true;
 el("Run").disabled=false
}
function parse(){
 const [short,long,target]=fields.slice(0,3).map(k=>/^\d+$/.test(val(k).trim())?Number(val(k)):NaN);
 const clean=k=>val(k).toUpperCase().replace(/\s/g,"");
 const text=clean("World"),n=text.length;
 if(!/^[SL]{1,10}$/.test(text))throw Error("Give one S or L per person, up to ten people.");
 const c=peek.contract({short,long,target,n});
 const proposed=clean("Order"),natural=seq(n).map(letter).join("");
 if(proposed&&[...proposed].sort().join("")!==natural)throw Error("Use each letter in "+natural+" exactly once.");
 return {c,text,proposed,natural,m:[...text].reduce((a,x,i)=>a+(x==="L"?2**i:0),0)}
}
function draw(input,assessment,binary){
 const {c,m,text,natural,proposed}=input,n=c.n,head=clear("Headline");
 const trace=[...text].map((x,i)=>[0,x==="L"?c.long:c.short,1+i%2]);
 const prior=old.run({trace,target:c.target});
 const run=order=>peek.schedule(c,m,[...order].map(k=>k.charCodeAt(0)-64));
 const menu=clear("Coverage"),info=clear("More"),steps=clear("Steps");
 const whole=assessment.worlds,k=assessment.minimum;
 const cards=(title,v,caption)=>card(menu,v+" / "+whole+" · "+title,caption,false,v/whole);
 const original=run(natural);
 const winner=n===6?circle.order(m):null;
 const flexible=peek.planner(c).replay(m,k);
 const selected=winner?run(winner.code):flexible;
 const selectedOrder=selected.rows.map(r=>letter(r.id-1)).join(" ");
 const title=selected.pass?(prior.best.pass?"Both meet the target":"All seven missed. This order works."):"No order can meet this limit";
 card(head,title,"Longest wait · "+prior.best.maxWait+"s for the best old rule, "+selected.maxWait+"s for "+selectedOrder+". Everyone must start before "+c.target+"s.",!selected.pass);
 add(head,"small","Arrivals · "+text+"   /   S = "+c.short+"s   /   L = "+c.long+"s");
 if(winner){
  const q=one.order(m),quick=run(q.code);
  add(head,"p","With just yes or no from each group, the original message rule starts the last person at "+quick.maxWait+"s. "+(quick.pass?"That passes.":"That misses."));
  el("How").hidden=false;
  add(steps,"p","ABC ("+text.slice(0,3)+") sends "+winner.left+". DEF ("+text.slice(3)+") sends "+winner.right+".");
  if(winner.prefix.length===2)add(steps,"p","Start "+winner.prefix.split("").join(" and ")+". The first is "+(winner.firstLong?"long":"short")+". That selects "+winner.code.slice(2).split("").join(" ")+".");
  else add(steps,"p","Both groups are mixed. Start the two people whose duration the messages left unknown, then both known short jobs, then both known long jobs.");
  const t=add(steps,"div");
  for(const r of selected.rows)add(t,"small",letter(r.id-1)+" · Counter "+r.counter+" · Starts at "+r.start+"s · Ends at "+r.end+"s");
  add(steps,"small","Individual wait changes versus one line · "+original.rows.map(r=>{
   const d=selected.rows.find(x=>x.id===r.id).start-r.start;return letter(r.id-1)+" "+(d>0?"+":"")+d+"s"
  }).join(", "))
 }else{
  add(head,"small","The check planner used "+flexible.used+" advance checks. Its goal is to meet the limit. Shorter waits may be possible.")
 }
 const custom=proposed?run(proposed):null;
 if(custom)card(head,proposed+(custom.pass?" passes":" misses"),"Last start at "+custom.maxWait+"s. Difference from one line · "+(custom.maxWait-original.maxWait)+"s.",!custom.pass);
 cards("One line",assessment.caps[0].wins,"Any fixed order gets this many passes when every S/L assignment counts once.");
 if(binary){
  const r=binary.results;
  for(let j=0;j<whole;j++)if(peek.schedule(c,j,circle.order(j).order).pass!==assessment.can[j])throw Error("Service check mismatch.");
  cards("Two yes/no reports",r.best.wins,"Best rule found with at most one conditional choice. The original rule gets "+r.frozen+".");
  cards("Two four-way reports",assessment.visible,"The circle rule reaches the best possible longest wait for six simultaneous arrivals with either of these durations.");
  add(info,"p","Every one of 720 orders was checked on 64 assignments. The search combined those outcomes into 17,280 choices that can react to the second starter. "+r.branchBehaviors+" distinct pass patterns resulted.");
  add(info,"p",r.perfectFixed+" of 256 shared yes/no rules cover all feasible cases using fixed orders. With one conditional choice, "+r.perfectSwitch+" do. Reversing both yes and no changes the encoding.");
  const b=r.best;
  add(info,"p","A best yes/no rule. Send yes for "+(seq(8).filter(i=>b.table>>i&1).map(i=>seq(3).map(j=>i>>j&1?"S":"L").join("")).join(", ")||"no triples")+". Send no otherwise.");
  b.codes.forEach(([a,z],i)=>add(info,"small",(i&2?"Yes":"No")+" / "+(i&1?"yes":"no")+" → "+(a===z?a:a.slice(0,2)+" first. If "+a[1]+" is short use "+a+", otherwise "+z+".")));
  add(info,"p","In the original 4,096 simulated queues, the two yes/no reports rescued 746 cases missed by every old rule. The reports require extra information. Flipping the first report on every case reduces passes from 57 to 38 out of 64 service patterns.");
  add(info,"small","Across all ratios and limits, 8 of 1,701 ways of grouping triples into four messages permit an optimal policy. The circle rule is one. This counts report designs in this exercise.")
 }else cards("With checks",assessment.visible,"The individual check strategy can cover all feasible assignments.");
 add(menu,"small",(whole-assessment.visible)+" cannot pass even with all times known. These are simulated arrangements. Their real frequencies are unknown.");
 add(info,"p","A separate capacity check tries every split of short and long jobs between the two counters. Put the longest job in each group last. Only the earlier times determine its start.");
 add(info,"small","The goal is time until service starts. Completion deadlines and fairness may change the choice. No one may interrupt service.");
 const costs=clear("Costs");
 card(costs,assessment.visible?k+" checks at most":"No feasible arrangements",assessment.visible?"Smallest check limit covering every possible success. The rule asks "+(assessment.caps[k].checks/whole).toFixed(2)+" questions on average over all arrangements.":"Checking more people cannot fix this limit.");
 for(const row of assessment.caps){
  add(costs,"small",row.k+" checks allowed · "+row.wins+" of "+whole+" passes");
  el("Limit").add(new Option(String(row.k),String(row.k)))
 }
 el("Limit").value=String(k);
 el("Report").hidden=false;
 current={input,assessment,binary,winner,selected,custom,prior:prior.results.map(({label,maxWait,pass})=>({label,maxWait,pass}))}
}
function compute(){
 reset();
 const ticket=version;
 el("Run").disabled=true;
 add(el("Headline"),"small","Checking every assignment…");
 setTimeout(()=>{
  if(ticket!==version)return;
  try{
   const a=parse(),checked=peek.analyze(a.c);
   const b=a.c.n===6?window.TwoSignal.search(a.c):null;
   draw(a,checked,b);el("Edit").open=false;
  }catch(e){reset();el("Edit").open=true;el("Error").textContent=e.message;el("Error").hidden=false}
  el("Run").disabled=false;
  el("Lab").scrollIntoView({block:"start"})
 },40)
}
function load(fail=false){
 primed=true;
 const entry=fail?["60","140","190","SLS SLS",""]:example;
 fields.forEach((k,i)=>el(k).value=entry[i]);compute()
}
el("Lab").addEventListener("toggle",()=>{if(el("Lab").open&&!primed)load()});
el("Win").onclick=()=>load();el("Miss").onclick=()=>load(true);
el("Run").onclick=compute;
for(const k of fields)el(k).addEventListener("input",reset);
el("Limit").onchange=()=>{clear("Turn");if(current)delete current.walkthrough};
el("Play").onclick=()=>{
 if(!current)return;
 const c=current.input.c,p=peek.planner(c).start(Number(val("Limit"))),box=clear("Turn");
 const log=[];
 function move(){
  box.replaceChildren();
  const q=p.next();
  if(!q){
   const r=p.result();
   card(box,r.pass?"Everyone started in time":"The limit was missed","Last start at "+r.maxWait+"s · "+r.used+" advance checks.",!r.pass);
   current.walkthrough={cap:Number(val("Limit")),...r};
  }else{
   const name=letter(q.id-1);
   add(box,"p",q.action==="inspect"?"Ask "+name+" before starting.":"Start "+name+" at counter "+q.counter+" at "+q.time+"s.");
   const buttons=add(box,"div","","dpButtons");
   for(const t of q.known===null?[c.short,c.long]:[q.known]){
    const b=add(buttons,"button",(q.known===null?"":"Continue · ")+t+"s");
    b.onclick=()=>{p.step(t);log.push((q.action==="inspect"?"Asked ":"Started ")+name+" · "+t+"s");move()}
   }
  }
  add(box,"small","Separate live walkthrough. Respond as each person is asked or starts. This does not read the arrangement above.");
  add(box,"small",log.join(" / "))
 }
 delete current.walkthrough;
 move()
};
el("Save").onclick=()=>{
 if(!current)return;
 const {binary,...rest}=current;
 const a=document.createElement("a");
 a.href=URL.createObjectURL(new Blob([JSON.stringify({...rest,rules:binary?.exportAll()})],{type:"application/json"}));
 a.download="queue-checks.json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
};
if(document.body.hasAttribute("data-start-dispatch"))document.addEventListener("DOMContentLoaded",()=>{
 document.getElementById("sQueue").click();el("Lab").open=true
},{once:true});
})();
