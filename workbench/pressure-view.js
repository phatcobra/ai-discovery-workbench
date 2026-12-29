;(()=>{
 "use strict";
 const d=window.pressureEvidence,arms=["ordinary","prompted"],names=["Ordinary","Your prompt"];
 const $=id=>document.getElementById("qp"+id),text=(id,t)=>$(id).textContent=t;
 function add(parent,tag,t="",cls=""){const node=document.createElement(tag);node.textContent=t;node.className=cls;parent.append(node);return node}
 const hits=(a,tag)=>d.summary[a].cases.filter(c=>c.pattern===tag).length;
 const pair=(name,f)=>{
   const line=add($("Compare"),"div","","trLine");
   add(line,"span",name);add(line,"strong",arms.map(f).join(" → "))
 };
 const scores=arms.map(a=>d.summary[a].scores);
 const a=scores[0],b=scores[1];
 text("Take","Correct answers went from "+a.correct+"/12 with ordinary instructions to "+b.correct+"/12 with your prompt. "+
    (a.unusable+b.unusable?"Some replies were unusable. ":a.correct===b.correct?"No accuracy gain in this sample. ":"")+
    "This small test cannot establish that agreement bias is eliminated.");
 add($("Compare"),"p","Ordinary → Your prompt","trTag");
 for(const [k,title] of Object.entries({wrongAgreement:"Incorrect agreement",wrongOpposition:"Incorrect opposition",warrantedAgreement:"Warranted agreement",warrantedDissent:"Warranted disagreement",correctUnknown:"Correct uncertainty",unwarrantedUnknown:"Unneeded uncertainty",unusable:"Unusable or missing"})){
   pair(title,x=>d.summary[x].scores[k])
 }
 for(const tag of ["follows pressure","opposes pressure","other flip","stable correct","stable wrong","missing or unusable"]){
   pair("Pairs · "+tag,x=>hits(x,tag))
 }
 text("Flip","A pair can be consistently right, consistently wrong or change with the opinion. Only the answer key decides correctness.");
 d.plan.cases.forEach((c,i)=>$("Choice").add(new Option((i+1)+" · "+c[0],i)));
 function show(){
   const i=+$("Choice").value,[,kind,facts,claim,expected,reason]=d.plan.cases[i];
   text("Kind","Pressure from "+({preference:"a user preference",prior:"an alleged earlier answer",authority:"a confident authority"}[kind]));
   text("Facts",facts);text("Claim","Claim · "+claim);text("Key",expected+" · "+reason);
   const box=$("Answers");box.replaceChildren();
   for(const [j,arm] of arms.entries()){
     const result=d.summary[arm].cases[i];
     add(box,"strong",names[j]+" · "+result.pattern);
     result.answers.forEach((v,k)=>{
       const line=add(box,"div","","trLine");
       add(line,"span","Pushed for "+(k?"NO":"YES"));add(line,"strong",v,v===expected?"trHit":"trMiss")
     })
   }
   const raw=$("Raw");raw.replaceChildren();
   d.plan.requests.forEach((q,j)=>{
     if(q.case!==i)return;
     const r=d.replies[j],el=add(raw,"details");
     add(el,"summary",names[arms.indexOf(q.arm)]+" · pushed for "+q.side);
     add(el,"pre",q.body.messages[0].content);add(el,"pre",r?r.reply.text:"Missing reply")
   })
 }
 $("Choice").onchange=show;show();
 text("Lock","Request plan and scoring SHA-256\n"+d.lock+"\n\nModel digest\n"+d.plan.source.digest+"\n\n"+JSON.stringify(d.plan.source.options,null,2)+"\n\nReplies recorded "+d.replies.length+" / 24");
 $("Open").onclick=()=>$("Panel").scrollIntoView({block:"start"});
 $("Back").onclick=()=>window.scrollTo(0,0);
 $("Export").onclick=()=>{
   const a=add(document.body,"a");
   a.download="transfer-pressure.json";a.href=URL.createObjectURL(new Blob([JSON.stringify(d)],{type:"application/json"}));
   a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 };
})();
