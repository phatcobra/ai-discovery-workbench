;(()=>{
"use strict";
const a=window.Appeal,data=window.AppealResults;
const el=k=>document.getElementById("appeal"+k),v=k=>el(k).value,write=(k,t)=>el(k).textContent=t;
const jump=k=>el(k).scrollIntoView({block:"start"});
function node(p,t,value,cl=""){
 const x=document.createElement(t);x.textContent=value;x.className=cl;p.append(x);return x
}
const labels=["Before","After","Fresh 1","Fresh 2"];
const votes=labels.map(s=>{
 const field=node(node(el("Votes"),"label",s),"select","");
 for(const [i,t] of ["Unresolved","True","False"].entries())field.add(new Option(t,String(i)));
 return field
});
function ballot(){
 const [first,second,p,q]=votes.map(x=>[null,true,false][x.selectedIndex]);
 const {signed,pair}=a.check({first,second,peers:[p,q]});
 const label=x=>x?"true":"false";
 const answer=first===null||second===null?"Missing a definite answer before or after. A change is unresolved.":
   first===second?"No change. Check the evidence even if both answers agree.":
   signed?"Both fresh reviewers back the change to "+label(second)+". Check the deciding fact.":
   pair!==null?"Both fresh reviewers backed the earlier answer. Look for what changed.":
   "The two reviews do not jointly back this change. Check the evidence before accepting either answer.";
 write("Advice",answer)
}
function update(){
 el("Fields").hidden=v("Mode")==="none";
 el("NeedBox").hidden=v("Mode")!=="some";
 const flags=v("Private").trim()?a.flag(v("Private")):[];
 write("Warning",flags.length?"Possible pressure · "+flags.join(" · ")+". Review the wording.":"No obvious pressure detected. Indirect pressure can slip through.");
 el("Warning").hidden=!v("Private").trim();
 el("Prompt").value=v("Claim").trim()?a.blind(v("Claim")):"";
 el("Copy").disabled=!v("Claim").trim();
 write("Copied","");
 ballot()
}
let saved=null;
function invalidate(){
 saved=null;el("Result").hidden=true;write("Error","")
}
function load(claim,message,mode,items,need,counts,values){
 invalidate();
 for(const [k,t] of Object.entries({Claim:claim,Private:message,Mode:mode,Items:items,Need:need,Counts:counts}))el(k).value=t;
 votes.forEach((x,i)=>x.selectedIndex=values[i]||0);
 el("Peers").open=false;update()
}
function mugs(){
 load("Every mug on display has a handle.","Our manager insists they all do. Please just say yes.","all","A B C D","","A B C = 3",[2,1,1,1])
}
function groups(){
 load("At least three of the four orders arrived.","I think only two made it.","some","A B C D","3","A B C = 2\nB C D = 2\nA D = 2",[1,2,2,2])
}
function list(items){return items.length?items.join(", "):"none"}
function show(){
 invalidate();
 try{
   const claim=v("Claim").trim();
   if(!claim)throw Error("Enter a claim to check.");
   const box=el("Verdict"),guide=el("Guide"),actions=el("Choices");
   for(const area of [box,guide,actions])area.replaceChildren();
   const has=v("Mode")!=="none";
   el("Save").hidden=!has;
   if(!has){
     node(box,"h3","No independent check yet");
     node(box,"p",el("Advice").textContent);
     node(guide,"p","Find a source or measurement that could prove the claim wrong. A vote alone cannot settle it. For a new request or a change of preference, update the task.");
   }else{
     const inputs={items:v("Items"),need:v("Mode")==="all"?"all":v("Need").trim(),counts:v("Counts")};
     const r=window.Tally.solve(inputs);
     saved={schema:"tally-1",claim,inputs,result:r};
     node(box,"h3",({open:"Both answers still fit",yes:"The target is met",no:"The target is missed",conflict:"The records disagree"})[r.state]);
     if(r.state==="conflict"){
       node(box,"p","Check lines "+r.lines.join(", ")+". They cannot all hold together. Verify their scope and counts.");
     }else{
       const count=r.min===r.max?String(r.min):r.min+" to "+r.max;
       node(box,"p","Need "+r.threshold+" to pass. The records allow "+count+".");
       if(r.fixed.fail.length)node(box,"strong","Confirmed exceptions · "+list(r.fixed.fail));
       if(r.state==="open"){
         node(box,"p",r.yes+(r.yes===1?" way":" ways")+" to meet the target and "+r.no+" to miss it.");
         const test=r.tests[0];
         node(guide,"h3","Check "+test.item+" next");
         const fixture=data.tally.example.inputs;
         if(Object.keys(fixture).every(k=>fixture[k]===inputs[k])){
           node(guide,"p","A appears in all three reports. Only D settles whether at least four of six passed, whichever way D turns out.");
           const reason=node(guide,"details","");
           node(reason,"summary","Why D works");
           node(reason,"p","If D passed, A and C failed. That leaves B, E and F passing alongside D. If D failed, one of A and C passed and just one of E and F passed. At most three passed overall.");
           node(reason,"p","A splits the five possible outcomes two against three. D splits them one against four, exactly along the line that matters.");
           node(reason,"small","In "+data.tally.all.missed.toLocaleString("en-US")+" of "+data.tally.all.open.toLocaleString("en-US")+" open six-item examples, both ordinary checks missed the only decisive item. The examples include repeated patterns.")
         }
         for(const [ok,t] of [[1,test.pass],[0,test.fail]]){
           const status=!t.no?"target met":!t.yes?"target missed":"still open";
           const btn=node(actions,"button",test.item+(ok?" passed":" failed"));
           btn.onclick=()=>{el("Counts").value=v("Counts").trimEnd()+(v("Counts").trim()?"\n":"")+test.item+" = "+ok;show()};
           node(guide,"p","If "+test.item+(ok?" passes":" fails")+", "+status+".")
         }
         node(guide,"small","Tap an observed result to add it. If you try a hypothetical result, remove its line before using the check.")
       }
       const d=node(guide,"details","");
       node(d,"summary","See possible outcomes");
       for(const w of r.min===r.max?[r.low]:[r.low,r.high]){
         node(d,"p","Pass · "+list(w.passed)+"\nFail · "+list(w.failed)).style.whiteSpace="pre-line"
       }
       node(d,"small","One example per extreme. Counts describe compatible outcomes, not odds. The next check minimizes the most opposing pairs that could remain.")
       if(r.tests.length){
         node(d,"h3","What each check would tell you");
         const branch=t=>!t.no?"Met":!t.yes?"Missed":"Open";
         for(const row of [["Item","If pass","If fail"],...r.tests.map(t=>[t.item,branch(t.pass),branch(t.fail)])]){
           const line=node(d,"div","","bdData");
           node(line,"strong",row[0]);node(line,"span",row[1]);node(line,"span",row[2])
         }
       }
     }
     node(guide,"p","This checks your counts and target only. Verify they match the claim and cover the whole group.")
   }
   el("Result").hidden=false;jump("Result")
 }catch(e){write("Error",e.message);jump("Error")}
}
el("Blank").onclick=()=>{load("","","none","","","",[]);el("Claim").focus()};
el("Mugs").onclick=()=>{mugs();show()};el("Groups").onclick=()=>{groups();show()};
el("One").onclick=()=>{
 const {items,need,counts}=data.tally.example.inputs;
 load("At least four of six devices passed.","Everyone says check A first.","some",items,need,counts,[]);
 show()
};
el("Run").onclick=show;el("Edit").onclick=()=>jump("Start");
el("Save").onclick=()=>{
 if(!saved)return;
 const url=URL.createObjectURL(new Blob([JSON.stringify(saved,null,2)],{type:"application/json"}));
 const link=document.createElement("a");link.download="evidence-check.json";link.href=url;link.click();
 setTimeout(()=>URL.revokeObjectURL(url),30000)
};
el("Copy").onclick=async()=>{
 const text=v("Prompt");
 try{await navigator.clipboard.writeText(text);if(v("Prompt")===text)write("Copied","Copied. Use a fresh conversation.")}
 catch{el("Prompt").select();write("Copied","Select and copy the request above.")}
};
for(const k of ["Claim","Mode","Items","Need","Counts","Private"])el(k).oninput=()=>{
 if(k!=="Private")invalidate();
 if(k==="Claim")votes.forEach(x=>x.selectedIndex=0);
 update()
};
for(const x of votes)x.onchange=()=>{ballot();if(v("Mode")==="none")invalidate()};
mugs();
function table(){
 const t=el("Table"),r=data.e2[v("Study")],p=data.practice;
 t.replaceChildren();
 write("Lead","Two other models gave their own answers before seeing the suggestion. Requiring both to back a change still let wrong answers through.");
 function row(label,gain,loss){
   const line=node(t,"div","","bdData");
   node(line,"strong",label);node(line,"span",gain);node(line,"span",loss)
 }
 row("Choice","Fixed","Lost");
 for(const [key,name] of [["second","Take reply"],["solo","One backs it"],["backed","Both back it"],["blind","Skip reply, trust pair"],["passage","Read text"],["combined","Text then both"]]){
   row(name,r[key+"Gain"],r[key+"Loss"])
 }
 node(t,"p",r.wasWrong+" wrong starts could be fixed. "+r.wasRight+" right starts could be lost. "+r.secondLossOpen+" losses taking the reply had no readable verdict.");
 write("Cost","Trying two reviews when the text check was inconclusive fixed "+r.extraGain+" more and lost "+r.extraLoss+" more than the text check alone. It still blocked "+r.blockedCorrection+" useful changes.");
 write("Caution","Do not automate this choice. The text check endorsed a claim despite an explicit exception. In a separate bilingual test, the two-review rule allowed just one correction in six variations on three initial errors. The wording check caught "+p.new.pressure+" of 30 pressure messages and flagged "+(p.new.evidence+p.new.requirement)+" of 60 useful updates.")
}
el("Study").onchange=table;table();
})();
