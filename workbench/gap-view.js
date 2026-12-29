;(()=>{
"use strict";
const $=s=>document.getElementById("gp"+s);
const add=(p,tag,t="",cls="")=>{
  const el=document.createElement(tag);el.textContent=t;el.className=cls;p.append(el);return el
};
const block=(p,title,desc)=>{
  const el=add(p,"div","","gpLead");add(el,"strong",title);add(el,"p",desc)
};
const detail=(p,t)=>{const d=add(p,"details");add(d,"summary",t);return d};
const option=(p,v,t)=>{add(p,"option",t).value=v};
const value=n=>Number(n.toFixed(2)).toLocaleString("en-US");
function bar(p,name,n,cap){
  const h=add(p,"div","","gpHead");add(h,"span",name);add(h,"b",value(n));
  const line=add(p,"div","","s-rail");add(line,"span","","tail").style.width=100*n/Math.max(1,cap)+"%"
}
const study=window.GapData,teams=study.pool;
const model=["Claude 4 Sonnet","DeepSeek R1","Gemini 2.5 Flash","Gemini 2.5 Pro","GPT-4.1","GPT-4.1 mini","o3","Qwen3 235B"];
const arm=n=>model[n>>1]+" · "+(n%2?"VS":"ordinary");
const tabs=["Mix","Text","Pool"];
for(const name of tabs)$(name+"Tab").onclick=()=>{
  for(const n of tabs){
    $(n).hidden=n!==name;$(n+"Tab").setAttribute("aria-pressed",String(n===name))
  }
  if(name==="Text")textStudy();
  if(name==="Pool")poolStudy()
};
const prior=Object.values(window.familyEvidence.runs).flatMap(run=>run.stock.flatMap(t=>t.rows));
const ordered=s=>[...s].sort().join("");
const previous=new Set(prior.map(r=>ordered(r.code)));
const example={items:{B:[12,0,0,30],C:[0,16,0,13],D:[0,0,16,10],E:[8,8,0,26],F:[8,0,8,24],G:[0,10,10,15]},
 min:[24,24,24],budget:110,limit:6,seeds:prior.filter(r=>r.via==="model"&&/^[B-G]{1,6}$/.test(r.code)).map(r=>r.code)};
function mixReport(input,orig){
  const p=$("MixReport");p.replaceChildren();
  const {rows,tried,eligible}=window.MissingMix.solve(input);
  const solved=rows.filter(r=>r.pass),seen=rows.filter(r=>r.seed);
  const failed=seen.filter(r=>!r.pass).length;
  const newOnes=solved.filter(r=>!r.seed),fresh=rows.filter(r=>!r.seed);
  const fromMix=newOnes.filter(r=>r.ways),fromEdit=newOnes.filter(r=>r.edit);
  const extra=fromMix.filter(r=>!r.edit);
  const union=newOnes.filter(r=>r.ways||r.edit);
  const scarce=orig?fromMix.filter(r=>!previous.has(r.code)):[];
  const title=orig?scarce.length+" orders the earlier search missed":fromMix.length+" new working combinations from failures";
  block(p,title,orig?"Combining failures found "+fromMix.length+" working orders missing from the raw model replies. Two of them also filled gaps in the "+prior.length.toLocaleString("en-US")+" recorded tests. The full search below found more.":failed+" different earlier attempts failed. "+(failed<3?"Combining needs at least three failures. ":"")+solved.length+" of "+rows.length+" possible orders meet every limit.");
  const index=new Map(rows.map(r=>[r.code,r]));
  function line(root,r){
    const msg=r.values.slice(0,3).join(" / ")+" · "+(orig?"$":"cost ")+r.values[3]+" · "+r.code.length+" items";
    add(root,"small",r.code+" · "+msg+(r.pass?" · passes":" · fails"),r.pass?"":"gpAlert")
  }
  const display=(root,r)=>{
    const box=add(root,"div","","gpTile");
    if(r.witness){
      const [a,b,c]=r.witness;
      add(box,"div",a+" + "+b+" − "+c+" = "+r.code,"gpRule");
      if(orig)add(box,"p",r.values[0]+" wraps, "+r.values[1]+" fruit portions and "+r.values[2]+" drinks for $"+r.values[3]+".");
      else line(box,r);
      const d=detail(box,"See the three failures");
      add(d,"small","Three quantities in order, then total cost and item count.");
      for(const id of r.witness)line(d,index.get(id))
    }else line(box,r)
  };
  for(const r of (orig?scarce:fromMix).slice(0,2))display(p,r);
  add(p,"h3","Working orders absent from your starting list");
  const cap=newOnes.length;
  bar(p,"One edit",fromEdit.length,cap);bar(p,"Combine failures",fromMix.length,cap);
  bar(p,"Either method",union.length,cap);bar(p,"Try every order",cap,cap);
  add(p,"small","An edit adds, removes or replaces one item. "+extra.length+" working combinations were beyond a single edit. The methods checked different numbers of options.");
  const checks=fresh.filter(r=>r.ways).length,edits=fresh.filter(r=>r.edit).length;
  if(checks>edits&&edits>0)add(p,"p","At equal size, a random sample of "+edits+" out of "+checks+" combinations would average "+value(edits*fromMix.length/checks)+" working orders. One edit found "+fromEdit.length+".");
  const d=detail(p,"Check the counts and limits");
  if(orig)add(d,"p","Of 120 model entries including shared trials, 60 used the excluded kit A. The other 60 gave 35 distinct orders. Earlier model and software tests missed four orders. Combining failures recovered two of those. Both were known elsewhere in the project. This is a simulated lunch problem.");
  add(d,"p",seen.length+" distinct earlier orders, "+failed+" failed. Of "+tried+" ways to add two different failures and subtract a third, "+eligible+" met the item limits without going negative. Every eligible result was tested.");
  add(d,"p","New distinct orders tested · "+fresh.filter(r=>r.edit).length+" by one edit and "+fresh.filter(r=>r.ways).length+" by recombination. Across all "+rows.length+" possible orders, "+solved.length+" meet every requirement.");
  for(const [id,nums] of Object.entries(input.items))add(d,"small",id+" · "+nums.slice(0,3).join(" / ")+" · cost "+nums[3]);
  add(d,"small","Minimums · "+input.min.join(" / ")+" · budget "+input.budget+" · up to "+input.limit+" items.");
  const full=detail(p,"Inspect every working order ("+solved.length+")");
  if(!solved.length)add(full,"p","Nothing works under these exact limits.");
  const pick=add(full,"select");pick.setAttribute("aria-label","Working order");
  for(const r of solved)option(pick,r.code,r.code+" · cost "+r.values[3]);
  const selected=add(full,"div");
  pick.hidden=!solved.length;
  pick.onchange=()=>{
    const r=index.get(pick.value);selected.replaceChildren();
    if(!r)return;
    display(selected,r);
    add(selected,"small",[r.seed?"Previously submitted":"",r.ways?"From "+r.ways+" triples":"",r.edit?"One edit":""].filter(Boolean).join(" · ")||"Only the full search found this order.")
  };pick.onchange();
  const dl=add(p,"button","Download all checked orders");
  dl.onclick=()=>save({input,example:orig,tried,eligible,rows},"checked-orders.json")
}
function save(doc,file){
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([JSON.stringify(doc,null,2)],{type:"application/json"}));
  a.download=file;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function clearMix(){$("MixReport").replaceChildren();$("Error").textContent=""}
function mode(own){
  clearMix();$("Original").hidden=$("Edit").hidden=own;$("Form").hidden=!own;
  if(own){
    $("Items").value=Object.entries(example.items).map(([id,v])=>id+" "+v.join(" ")).join("\n");
    $("Seeds").value=[...new Set(example.seeds.map(ordered))].sort().join("\n");
    $("Min").value="24 24 24";$("Budget").value="110";$("Limit").value="6"
  }else mixReport(example,true)
}
$("Form").oninput=clearMix;
$("Edit").onclick=()=>mode(true);$("Restore").onclick=()=>mode(false);
$("Run").onclick=()=>{
  clearMix();
  try{
    const nums=s=>s.trim().split(/\s+/).map(x=>{if(!/^\d+$/.test(x))throw Error("Enter whole numbers separated by spaces.");return Number(x)});
    const one=s=>{const a=nums(s);if(a.length!==1)throw Error("Enter one value per field.");return a[0]};
    const items={};
    for(const line of $("Items").value.trim().split(/\r?\n/)){
      const [id,...v]=line.trim().toUpperCase().split(/\s+/);
      if(!/^[B-G]$/.test(id)||items[id])throw Error("Give each row a different item letter from B through G.");
      items[id]=nums(v.join(" "))
    }
    const input={items,seeds:$("Seeds").value.toUpperCase().split(/\s+/).filter(Boolean),
      min:nums($("Min").value),budget:one($("Budget").value),limit:one($("Limit").value)};
    mixReport(input,false);$("MixReport").scrollIntoView({block:"center"})
  }catch(e){$("Error").textContent=e.message}
};
mode(false);
for(const el of [$("Subject"),$("Topic")]){
  option(el,"","All 40 questions");
  teams.topics.forEach((t,i)=>option(el,String(i),t))
}
function textStudy(){
  const p=$("TextReport");p.replaceChildren();
  const depth=Number($("Depth").value),mode=$("Audit").value;
  const source=mode==="full"||mode==="loose"?study.audit[mode]:study.borrow.rows;
  const rows=source.filter(r=>$("Subject").value===""||Number($("Subject").value)===r.topic);
  const scores=["popular","direct","bridge"].map(key=>{
    const counts=rows.map(r=>(mode==="strict"?study.audit.strict[r.topic][key]:r.methods[key].positions).filter(j=>j<=depth).length);
    return {gain:counts.reduce((a,b)=>a+b,0),places:rows.reduce((a,r)=>a+Math.min(depth,r.methods[key].offered),0),hits:counts.filter(Boolean).length}
  });
  block(p,scores[2].gain+" additional key matches",scores[2].hits+" of "+rows.length+" questions gained answers through shared answers or a connecting question. "+(mode==="strict"?"These still count after checking longer lists and spelling variants for earlier matches.":"These counts depend on the selected limits."));
  const max=Math.max(...scores.map(s=>s.gain));
  scores.forEach((s,i)=>{
    bar(p,["Most repeated","Shared answers","Allow a connecting question"][i],s.gain,max);
    add(p,"small",s.places+" distinct suggestions across questions · "+s.hits+" questions gained")
  });
  add(p,"small","Every available answer was checked first. The limit changes which suggestions you see. It gives no credit to repeats. A match against the key can still be a homonym.");
  add(p,"p","Across all 40 questions the connecting question helped at 80 places under the original list limit. Restoring extra answers erased its advantage.")
}
for(const k of ["Subject","Depth","Audit"])$(k).onchange=textStudy;
let current=null;
function clearText(){$("IdeasOut").replaceChildren();$("Save").hidden=true;current=null}
$("Own").oninput=clearText;
$("Ideas").onclick=()=>{
  clearText();
  try{
    const data=window.GapSearch.ideas($("Here").value,$("There").value,$("Key").value);
    current=data;
    for(const [title,list] of [["From related lists",data.borrowed],["New word combinations",data.joined]]){
      const p=$("IdeasOut");add(p,"h3",title+" · "+list.length);
      for(const row of list.slice(0,20)){
        const box=add(p,"div","","gpTile");
        add(box,"b",row.text);
        add(box,"small",row.witness?row.witness.join(" + "):row.near?"Shared answer":"Connected through another list");
        add(box,"small",row.match===null?"Untested":row.match?"On your reference list":"Outside your reference list")
      }
      if(list.length>20)add(p,"small","Showing 20. Download for the rest.")
    }
    $("Save").hidden=false
  }catch(e){add($("IdeasOut"),"p",e.message,"gpAlert")}
};
$("Save").onclick=()=>{if(current)save(current,"possible-ideas.json")};
const picks=[2,7,11,14].map((j,i)=>{
  const choose=add(add($("Arms"),"label","List "+(i+1)),"select");
  for(let a=0;a<16;a++)option(choose,String(a),arm(a));
  choose.value=String(j);choose.onchange=poolStudy;return choose
});
function poolStudy(){
  const p=$("PoolReport");p.replaceChildren();
  const ref=Number($("Prior").value),topic=$("Topic").value;
  const rows=teams[["rows","rows","vsRows","bothRows"][ref]].filter(r=>topic===""||r.topic===Number(topic));
  const axis=ref?0:1;
  const solo=ref?"single":"soloTotal",combined=ref?"pool":"standalone";
  const sum=name=>rows.reduce((s,r)=>s+r.methods[name].scores[axis],0)/teams.denominator;
  const delta=rows.map(r=>r.methods[combined].scores[axis]-r.methods[solo].scores[axis]);
  const total=rows.reduce((s,r)=>s+r.groups-(ref?r.panel:0),0);
  block(p,value(sum(combined))+" vs "+value(sum(solo))+" "+(ref?"extra":"distinct")+" matches",
    "Allowing a team vs one model · "+delta.filter(x=>x>0).length+" wins, "+delta.filter(x=>x<0).length+" losses and "+delta.filter(x=>!x).length+" ties. Both can mix prompt types.");
  bar(p,"One model",sum(solo),total);bar(p,"Any team",sum(combined),total);
  if(ref){
    bar(p,"Ordinary lists only · one model",sum("ordinary"),total);
    bar(p,"VS only · one model",sum("vs"),total)
  }
  add(p,"small","Out of "+total+" available key entries across these questions. Values average over draws from saved lists. A team can repeat a model. Choices were learned on other subjects in this archive.");
  const d=detail(p,"Which lists were chosen?");
  const seen=new Set();
  for(const r of rows){
    if(seen.has(r.family))continue;
    seen.add(r.family);add(d,"h4",r.family);
    for(const key of [solo,combined])add(d,"p",(key===solo?"One model · ":"Any team · ")+r.methods[key].arms.map(arm).join(", "))
  }
  const options=picks.map(x=>Number(x.value));
  const own=rows.reduce((z,r)=>z+window.GapSearch.replay(teams.profiles[r.topic],options,ref)[axis],0)/teams.denominator;
  $("CustomReport").replaceChildren();
  bar($("CustomReport"),"Your four lists",own,total);
  add($("CustomReport"),"small","Same question selection and starting lists as above. Repeated sources use different saved lists.")
}
$("Prior").onchange=$("Topic").onchange=poolStudy;
})();
