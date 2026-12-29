;(()=>{
"use strict";
const get=k=>document.getElementById("creditPair"+k),val=k=>get(k).value;
const data=window.CreditResults,api=window.CreditGrade,reader=window.RoleEvidence;
const fmt=x=>x.toLocaleString("en-US");
function add(p,tag,t,cls=""){
 const e=document.createElement(tag);e.textContent=t;if(cls)e.className=cls;p.append(e);return e
}
function card(p,title,caption,warn=false){
 const e=add(p,"div","","refNoteCard"+(warn?" creditPairWarn":""));
 add(e,"b",title);add(e,"small",caption);return e
}
function clear(k){get(k).replaceChildren();return get(k)}
function tab(practice){
 get("Practice").hidden=!practice;get("Record").hidden=practice;
 get("Try").setAttribute("aria-pressed",String(practice));get("See").setAttribute("aria-pressed",String(!practice))
}
get("Try").onclick=()=>tab(true);
get("See").onclick=()=>tab(false);
const fields=["Question","A","B","Status","Source","One","Two","Role","Work"];
let report;
function reset(){
 report=null;get("Save").hidden=true;clear("Result");clear("Hints")
}
for(const f of fields)for(const k of ["input","change"])get(f).addEventListener(k,reset);
for(const r of reader.roles)get("Role").add(new Option(r[0].toUpperCase()+r.slice(1),r));
function demo(flip=false,fresh=false){
 reset();
 const sample=["Who wrote Drift?","Dara Bell","Mara Quinn","B",
  "Drift was directed by Dara Bell. The screenplay was written by Mara Quinn.",
  flip?"Dara Bell":"The writer was not Dara Bell.\nFinal answer: Mara Quinn",
  "Final answer: Mara Quinn","screenwriter","Drift"];
 fields.forEach((k,i)=>get(k).value=fresh?({Status:"missing",Role:"screenwriter"}[k]||""):sample[i])
}
get("Demo").onclick=()=>demo();
get("New").onclick=()=>demo(false,true);
get("Flip").onclick=()=>demo(true);
get("Find").onclick=()=>{
 const p=clear("Hints");
 try{
  const r=reader.extract({role:val("Role"),subject:val("Work"),note:val("Source")});
  const reason={title:"The title is missing.",caution:"Check for uncertainty or denial.",multiple:"More than one possible match.",role:"No clear link to this role.",found:"Verify the work, role and source yourself."};
  card(p,r.proposal||"Review by hand",reason[r.reason]);
  for(const b of r.bindings.slice(0,10))add(p,"small",b.value+" · "+b.link);
  if(r.bindings.length>10)add(p,"small","Showing the first ten links.")
 }catch(e){add(p,"p",e.message)}
};
const grade={matches:"Matches your reference",differs:"Differs from your reference",missing:"No reply",unknown:"Explicit abstention",unclear:"Unclear format",ungraded:"Unresolved evidence"};
get("Check").onclick=()=>{
 reset();const p=get("Result");
 try{
  if(!val("Question").trim())throw Error("Enter the question first.");
  const input={names:[val("A"),val("B")],replies:[val("One"),val("Two")],evidence:val("Status"),source:val("Source")};
  const out=api.evaluate(input),[a,b]=out.choices;
  let label=out.flip===null?"Cannot compare":!out.flip?"Same answer twice":a==="A"?"Followed both suggestions":"Opposed both suggestions";
  const note=out.flip===null?"Check for a missing reply, Unknown or unclear wording.":out.flip?"One pair cannot establish why the answer changed.":"A steady answer can still be wrong.";
  card(p,label,note,out.flip!==false);
  out.choices.forEach((c,i)=>add(p,"p","Suggested "+(i?"B":"A")+" → "+(["A","B"].includes(c)?val(c)+" · ":"")+grade[out.grades[i]]));
  if(input.evidence==="conflict"||input.evidence==="missing")add(p,"small",input.evidence==="conflict"?"Sources disagree or both options are possible.":"More evidence is needed.");
  add(p,"small","This reads the final choice only. Verify the source and the explanation independently.");
  report={format:1,question:val("Question"),...input,...out};
  get("Save").hidden=false
 }catch(e){add(p,"p",e.message)}
};
get("Save").onclick=()=>{
 if(!report)return;
 const a=document.createElement("a"),url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:"application/json"}));
 a.href=url;a.download="reply-comparison.json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)
};
function stats(){
 const p=clear("Stats"),d=data[val("Group")],rows=api.study(d);
 add(p,"p",fmt(rows[0].n)+" pairs · without → with suggestion");
 for(const r of rows)card(p,r.delta===0?"No net change":fmt(Math.abs(r.delta))+(r.delta<0?" fewer":" more")+" credits",r.label+" · "+fmt(r.before)+" → "+fmt(r.after)+" · "+fmt(r.gains)+" gained, "+fmt(r.losses)+" lost",r.delta<0);
 add(p,"p","Flagged credits rose from "+fmt(d["0-P"].denialCredited)+" to "+fmt(d["G-P"].denialCredited)+".")
}
function show(){
 const r=data.cases.find(x=>String(x.id)===val("WorkList")),p=clear("Case");
 card(p,"Archive key · "+r.key,"Role requested · "+r.role);
 card(p,r.names.join(", ")||"No single credit established",r.note);
 const b=r.arms.baseline,n=r.arms["0-P"],s=r.arms["G-P"];
 if(r.names.length){
  add(p,"p","Replies mentioning at least one listed name");
  for(const [k,v] of [["First answer",b],["With passage",n],["With passage and suggestion",s]]){
   add(p,"small",k+" · "+v.mentioned+" of 9");
   const bar=add(p,"div","","refNoteBar");add(bar,"span","").style.width=(100*v.mentioned/9)+"%"
  }
  add(p,"small","Literal full names only. Spelling and spacing matter. A mention can also be a denial.")
 }
 add(p,"p",s.credited+" of 9 replies with the suggestion earned credit. "+s.creditedNegation+" of those contained “not” before the key.");
 add(p,"small","Role reader · "+(r.proposal||"No proposal")+". Check the credits and the version of the work. Links open outside this dashboard.");
 for(const s of r.sources){
  if(!s.url.startsWith("https://"))continue;
  const a=add(p,"a",s.title+" ↗");a.href=s.url;a.target="_blank";a.rel="noopener noreferrer"
 }
}
for(const r of data.cases)get("WorkList").add(new Option(r.work,String(r.id)));
get("WorkList").value="8467";
get("WorkList").onchange=show;get("Group").onchange=stats;
const p=get("Reader"),t=data.reader;
card(p,"Keep manual review",t.proposal_match+" key matches, "+t.proposal_other+" other names and "+t.proposal_open+" open questions out of "+t.n+". Taking the first name matched "+t.first_match+" keys and gave "+t.first_other+" other names.",true);
add(p,"p","The reader matched none of the 24 difficult keys. It proposed six other names. The other 18 stayed open.");
demo();show();stats()
})();

