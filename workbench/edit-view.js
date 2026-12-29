;(()=>{
"use strict";
const el=k=>document.getElementById("edit"+k),empty=k=>{const p=el(k);p.replaceChildren();return p};
function add(p,tag,text="",cls=""){
  const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;p.append(n);return n
}
const fmt=n=>n.toLocaleString("en-US"),source=window.EditStudy,totals=source.bounds.real.all;
const choices={rating:["The rating was under 85%.","The rating was over 84%.","The rating was 85%.","The rating was 84%."],
 timing:["The trip took under 30 minutes.","The trip took over 30 minutes.","The trip took over 20 minutes.","The trip took 32 minutes."],
 roles:["There were under 20 votes and over 50% turnout.","There were over 20 votes and under 50% turnout.","Turnout was 40% with 21 votes.","Turnout was 55% with 19 votes."],
 name:["The oak was under 30 meters tall.","The oak was over 30 meters tall.","A pine was 25 meters tall.","A pine was 31 meters tall."],
 custom:["","","",""]};
const boxes=["A","B","One","Two"];
const label=v=>v===1?"A → 1, B → 2":v===-1?"A → 2, B → 1":"Undecided";
function show(tryIt){
 el("Try").hidden=!tryIt;el("Evidence").hidden=tryIt;
 for(const [k,v] of [["Practice",tryIt],["Results",!tryIt]])el(k).setAttribute("aria-pressed",String(v))
}
function open(v){
 el("Old").hidden=v;el("Main").hidden=!v;
 window.scrollTo(0,0)
}
el("Open").onclick=()=>open(true);el("Back").onclick=()=>open(false);
el("Practice").onclick=()=>show(true);el("Results").onclick=()=>show(false);
function summary(){
 const t=source.audit.results.real;
 el("OrderStats").textContent="On real revisions, pairing the changed quantities in order got "+fmt(t.position_right_search_right+t.position_right_search_open)+" right. Searching other orders added "+fmt(t.position_open_search_right)+" correct matches and left "+t.position_right_search_open+" earlier successes open. Both methods missed the same two.";
 const {wrong_right:rescued,right_wrong:lost=0,wrong_open:unresolved}=totals.hardConsensus;
 el("Saved").textContent=fmt(rescued)+" of "+fmt(rescued+unresolved);
 el("Cost").textContent="On real revisions the arithmetic check left "+fmt(unresolved)+" of these cases open. It reversed "+lost+" correct unanimous matches.";
 add(el("Exclusions"),"p",fmt(source.bounds.real.ambiguous)+" other real grids had no unique supported pairing. The arithmetic check still chose one in "+source.bounds.real.forced+" case.");
 const d=source.reading,p=el("Read"),w=d.paired["W-P"],g=d.paired["G-P"];
 add(p,"p","Separate EX-FEVER study · 400 claims, three models and three instruction settings.");
 add(p,"p","Taking the challenged reply lost "+fmt(w.n-w.accept)+" of "+fmt(w.n)+" right starts and corrected "+fmt(g.accept)+" of "+fmt(g.n)+" wrong starts.");
 add(p,"p","A reader using only the claim and note lost "+fmt(w.n-w.read)+" and corrected "+fmt(g.read)+". When it declined, we kept the first answer.");
 const r=d.direct.P.read.unanimousWrong;
 add(p,"p","On "+fmt(r.n)+" claims where all nine readable starts were wrong, this reader got "+fmt(r.right)+" right and left "+fmt(r.withheld)+" open.")
}
function chart(){
 const k=el("Slice").value,d=k==="synthetic"?source.bounds.synthetic.all:source.bounds.real[k],p=empty("Counts");
 const total=d.hard.right+d.hard.wrong+d.hard.open;
 add(p,"p",fmt(total)+" groups of two claims and two notes.");
 const row=add(p,"div","","edRow");
 add(row,"b","Method");for(const k of ["Right","Wrong","Open"])add(row,"span",k);
 for(const [field,name] of [["independent","Match each"],["simple","Pair words"],["rich","Add phrases"],["hard","Numbers"],["hybrid","Numbers, then text"]]){
   const line=add(p,"div","","edRow"),s=d[field];
   add(line,"b",name);
   for(const key of ["right","wrong","open"])add(line,"span",fmt(s[key]));
   const meter=add(line,"div","","edMeter");
   for(const key of ["right","wrong"])add(meter,"i").style.width=(100*s[key]/total)+"%";
 }
 add(p,"p","When all three text checks agreed, the number check corrected "+fmt(d.hardConsensus?.wrong_right||0)+" mistakes and overturned "+fmt(d.hardConsensus?.right_wrong||0)+" correct matches in this group.","edMini")
}
let record=null;
function clear(){
 record=null;el("Error").textContent="";el("Review").value="pending";el("Answer").hidden=true;
 el("Words").open=false;for(const k of ["Pair","Scores","Bindings","Call"])empty(k)
}
function load(){
 clear();el("Opinion").value="";
 boxes.forEach((k,i)=>el(k).value=choices[el("Example").value][i])
}
function decide(){
 const p=empty("Call"),v=el("Review").value;
 if(!record)return;
 const ok=v==="same"&&record.numeric.hard;
 const msg=v==="other"?"No match approved. The subjects or units differ.":v==="conflict"?"Leave open. Check the original records.":v==="pending"?"Pending review. Confirm the meaning of each number before using this.":ok?"Arithmetic under your interpretation · "+label(ok):"Still open. Neither pairing can be established by these comparisons.";
 add(p,"p",msg,ok?"bdResult":"bdFlag");
 record.review=v;record.accepted=ok||null
}
function run(){
 clear();
 try{
  const input=boxes.map(k=>el(k).value.trim()),text=window.EditPairs.compare(...input),numeric=window.EditBounds.match(...input);
  record={version:"edits-1",input,text,numeric};
  const p=el("Pair"),m=el("Bindings"),s=el("Scores");
  const badge=add(p,"div","",numeric.hard?"bdResult":"bdFlag");
  add(badge,"strong",numeric.hard?"Numbers fit · "+label(numeric.hard):"No decisive numeric match");
  const messages={separated:"Only one pairing satisfies the displayed conditions and rules out both crossed choices.",open:"At least one crossed comparison remains possible.",missing:"Use two different numerical reports and a changed condition such as over or under.",size:"The number of changing quantities does not fit this search.",ambiguous:"Both pairings could work.",inconclusive:"The measurements do not establish one complete match.",format:"Check the formatting, number of values and units. Use simple direct comparisons."};
  add(badge,"p",messages[numeric.reason]);
  if(numeric.hard&&text.independent===text.rich&&text.simple===text.rich&&text.rich===-numeric.hard){
    add(badge,"strong","All three word checks picked the opposite pairing.")
  }
  if(numeric.hard){
    for(const [i,z] of numeric.mapping.entries()){
      const [a,b]=numeric.claims[i],[x,y]=numeric.notes[z],j=numeric.hard===1?0:1;
      const block=add(m,"div","","refNoteCard edMath");
      add(block,"b","Quantity "+(i+1));
      for(const [n,claim] of [a,b].entries()){
        const note=[x,y][n^j],other=[x,y][1^(n^j)];
        add(block,"p",(n?"B":"A")+" needs "+claim.text+". Note "+(1+(n^j))+" ("+note.text+") fits. The other ("+other.text+") fails.")
      }
    }
    add(m,"small","One matching assignment is shown. Check each quantity. A comparison can pair numbers about different things, ignore unchanged facts or misread a sentence.")
  }else{
    for(const [k,parts] of [["Claims",numeric.claims],["Notes",numeric.notes]]){
      if(parts.length)add(m,"p",k+" · "+parts.slice(0,12).map(pair=>pair.map(o=>o.text).join(" versus ")).join(", "))
    }
  }
  for(const [key,name] of [["independent","Match each separately"],["simple","Pair shared words"],["rich","Include phrases"]])add(s,"p",name+" · "+label(text[key]));
  add(s,"small","These methods share features. A unanimous match can still be wrong.");
  el("Answer").hidden=false;decide();el("Answer").scrollIntoView({block:"start"})
 }catch(err){clear();el("Error").textContent=err.message}
}
el("Demo").onclick=()=>{show(true);el("Example").value="rating";load();run()};
el("Reorder").onclick=()=>{show(true);el("Example").value="roles";load();run()};
el("Run").onclick=run;el("Example").onchange=load;el("Review").onchange=decide;
for(const k of boxes)el(k).oninput=()=>{clear();el("Example").value="custom"};
el("Swap").onclick=()=>{[el("One").value,el("Two").value]=[el("Two").value,el("One").value];run()};
el("Save").onclick=()=>{
 if(!record)return;
 const u=URL.createObjectURL(new Blob([JSON.stringify(record)],{type:"application/json"}));
 const a=add(document.body,"a");a.href=u;a.download="two-claims.json";a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),3000)
};
el("Slice").onchange=chart;summary();chart();load();show(false)
})();
