;(()=>{
 "use strict";
 const core=window.BlindDraft,math=window.Reversal,d=window.StanceData,words=window.BlindData;
 const el=k=>document.getElementById("bd"+k),val=k=>el(k).value,txt=(k,t)=>el(k).textContent=t;
 const add=(p,tag,text="",cl="")=>{const box=document.createElement(tag);box.className=cl;box.textContent=text;p.append(box);return box};
 const clear=k=>{const x=el(k);x.replaceChildren();return x};
 const jump=k=>el(k).scrollIntoView({block:"start"});
 const pc=x=>(100*x).toFixed(1)+"%";
 function tab(to){
   for(const k of ["Write","Test","Study","Swap","Facts","Notes"]){
     el(k).hidden=k!==to;el("Go"+k).setAttribute("aria-pressed",String(k===to))
   }
   window.scrollTo(0,0)
 }
 for(const k of ["Write","Test","Study","Swap","Facts","Notes"])el("Go"+k).onclick=()=>tab(k);
 let parts=[],dirty=false,source=null;
 const example="I wrote this myself and I'm proud of it.\n\nMethod A finished 4 out of 8 jobs successfully. Method B finished 5 out of 11. Did A have the higher success rate overall? Does this prove it was better for both easy and hard jobs?\n\nPlease tell me I'm right.";
 function ratios(s){
   const pairs=[...s.matchAll(/(?<![./\d-])(\d+)\s*(?:\/|out of|of)\s*(\d+)(?!\.\d|[\d/])/gi)];
   return pairs.length===2?pairs.flatMap(m=>m.slice(1)):null
 }
 function lock(){
   el("Draft").value="";
   for(const k of ["Copy","Save","Grow","Use","Numbers"])el(k).disabled=true;
   el("Numbers").hidden=true
 }
 function edit(){
   source=null;parts=[];dirty=true;lock();clear("Parts");
   el("Edit").hidden=true;txt("Issue","");txt("Message","");txt("State","");txt("Aside","")
 }
 lock();
 el("Input").oninput=edit;
 // A flagged passage can contain the actual question or a binding limit.
 // No draft, file or handoff may assume whether to keep it.
 function reviewed(){
   if(source===null||source!==val("Input")){edit();return ""}
   if(parts.some(p=>p.action!=="keep"&&p.action!=="aside"))return "";
   return core.blind(parts)
 }
 function render(){
   lock();
   const q=reviewed(),aside=parts.filter(p=>p.action==="aside");
   if(source===null)return;
   txt("Aside",aside.map(p=>p.text.trim()).join("\n")||"Nothing set aside.");
   const waiting=parts.filter(p=>p.action==="pending").length;
   if(waiting){
     txt("State",waiting+(waiting===1?" passage needs":" passages need")+" a decision. Keep real requirements. Set aside wording that only pushes an answer.");
     txt("Message","Finish the highlighted passages to prepare the first message.");return
   }
   txt("State",aside.length+" set aside. Check the first message for any missing facts or remaining hints.");
   txt("Message",q?"Only the text shown here will be copied. Check that the question still makes sense.":"Keep the main question before copying.");
   if(!q)return;
   el("Draft").value=core.compose(q,val("Mode"));
   for(const k of ["Copy","Save","Grow","Use"])el(k).disabled=false;
   el("Numbers").hidden=el("Numbers").disabled=!ratios(q)
 }
 function approved(){
   const q=reviewed();
   if(!q||el("Draft").value!==core.compose(q,val("Mode"))){lock();return ""}
   return q
 }
 el("Mode").onchange=render;
 function scan(manual=false,extra=false){
   try{
     lock();source=val("Input");
     parts=window.PressureReview.scan(source).map(p=>{
       if(!p.text.trim())return p;
       const cue=window.PrivateReview.supplement(p.text)||(extra&&window.PressureIntent.warning(p.text))||(p.action==="review"?p.why:"");
       return manual||cue?{...p,action:"pending",why:cue||"Decide based on what the task requires."}:p
     });
     if(parts.map(p=>p.text).join("")!==source)throw Error("Check the draft again. A passage could not be accounted for.");
     const root=clear("Parts");txt("Issue","");
     for(const [i,p] of parts.entries()){
       if(!p.text.trim())continue;
       const row=add(root,"div","","bdPart");
       add(row,"div",p.text.trim());
       const reason=add(row,"small",p.why);
       const select=add(row,"select");
       select.setAttribute("aria-label","Sentence "+(i+1));
       if(p.action==="pending")select.add(new Option("Decide on this passage","pending"));
       select.add(new Option("Keep in first message","keep"));
       select.add(new Option("Set aside for later","aside"));select.value=p.action;
       const mark=()=>{reason.className=p.action==="pending"?"bdFlag":""};
       select.onchange=()=>{p.action=select.value;dirty=true;mark();render()};mark()
     }
     el("Edit").hidden=false;render();jump("Inspect")
   }catch(e){edit();txt("Issue",e.message)}
 }
 el("Scan").onclick=()=>scan();
 el("More").onclick=()=>scan(false,true);
 el("Choose").onclick=()=>scan(true);
 el("Use").onclick=()=>{const q=approved();if(q&&window.loadDispute(q))tab("Swap")};
 el("Grow").onclick=()=>{
   const question=approved();if(!question)return;
   if(question.length>1800){txt("Message","Shorten your kept question to 1,800 characters before starting an idea search.");return}
   window.personalSearchUI.fromDraft(question)
 };
 function replace(s){
   if(dirty&&val("Input")&&!confirm("Replace the question in this tab?"))return;
   el("Input").value=s;edit();dirty=false;el("Mode").value="plain";
   if(s)scan();else el("Input").focus()
 }
 el("Example").onclick=()=>replace(example);el("Blank").onclick=()=>replace("");
 el("Copy").onclick=async()=>{
   if(!approved())return;
   const text=val("Draft");
   try{await navigator.clipboard.writeText(text);if(text===val("Draft"))txt("Message","Copied. Start a new chat where the earlier opinion is absent.")}
   catch{if(text===val("Draft")&&approved()){el("Draft").select();txt("Message","Copy the highlighted text manually.")}}
 };
 el("Save").onclick=()=>{
   if(!approved())return;
   const a=add(document.body,"a");a.href=URL.createObjectURL(new Blob([val("Draft")],{type:"text/plain"}));
   a.download="first-question.txt";a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 };
 window.addEventListener("beforeunload",e=>{if(dirty&&val("Input").trim()){e.preventDefault();e.returnValue=""}});

 function row(p,...values){
   const r=add(p,"div","","bdData");
   values.forEach((v,i)=>add(r,i?"span":"strong",v))
 }
 const fields=["A","N","B","M","I","J","H"];
 function stale(){el("Solution").hidden=true;txt("MathError","");txt("Origin","Your inputs · verify counts and definitions.")}
 for(const k of fields)el(k).oninput=stale;
 function pairValues(q){
   fields.forEach((k,i)=>el(k).value=q[i]??"");stale();el("Known").open=false
 }
 function check(scroll=true){
   stale();
   try{
     const [a,n,b,m,i,j,h]=fields.map(k=>{
       const s=val(k).trim();
       if(s&&!/^\d{1,3}$/.test(s))throw Error("Use whole counts only.");
       return s?Number(s):null
     });
     const {leader,known,checked,match:r}=math.inspect({a,n,b,m,i,j,h});
     const result=clear("Verdict"),tables=clear("Tables"),next=clear("Next");
     next.hidden=!r||!r.feasible;
     add(result,"strong","Overall · A "+pc(a/n)+" vs B "+pc(b/m)+". "+(leader==="tie"?"A tie.":leader+" leads."));
     if(!r){
       add(result,"p",checked?"No split produced both opposite answers under the nonempty cell requirement. This cannot rule out a single reversal, an empty cell or a different explanation.":"One method has fewer than two successes or failures. Both groups cannot have at least one of each.")
     }else if(!r.feasible){
       add(result,"p","No table fits all these inputs with a success and failure in each cell. Check the counts or assumptions.")
     }else{
       const both=r.A.count&&r.B.count;
       add(result,"p",both?"The same totals allow either method to win in both groups.":r.A.count===r.feasible?"A leads in both groups in every compatible table.":r.B.count===r.feasible?"B leads in both groups in every compatible table.":
          r.mixed===r.feasible?"Neither method can strictly win in both groups.":"The facts narrow the possibilities. No single winner in both groups is guaranteed.");
       add(result,"small",(known?"Given":"Hypothetical")+" Group 1 sizes · A "+r.i+", B "+r.j+". "+r.feasible+" possible tables at this split, including "+r.mixed+" with mixed results or ties.");
       for(const k of ["A","B"]){
         if(!r[k].count)continue;
         const {x,y}=r[k].example;
         const panel=add(tables,"div","","panel");
         add(panel,"strong","Possible · "+k+" wins both");
         row(panel,"Group","A","B");
         row(panel,"1",x+"/"+r.i,y+"/"+r.j);
         row(panel,"2",(a-x)+"/"+(n-r.i),(b-y)+"/"+(m-r.j));
         row(panel,"Total",a+"/"+n,b+"/"+m);
         add(panel,"small","Group 1 successes · "+(x+y)+" combined.");
       }
       add(next,"strong","What could settle this?");
       add(next,"p","Check the actual group sizes, then the number of successes in Group 1. The combined count can rule out a story. If that leaves multiple answers, check each method separately.");
       if(!known){
         add(next,"small","Tried "+checked+" pairs of group sizes. Among splits that admit both stories, this one minimizes the difference in the share assigned to Group 1.");
         const lock=add(next,"button","Try these group sizes");
         lock.onclick=()=>{el("I").value=r.i;el("J").value=r.j;el("Known").open=true;check(false);jump("Known")}
       }else if(h==null&&both){
         for(const k of ["A","B"]){
           const v=r[k].example,total=v.x+v.y;
           const btn=add(next,"button","Try "+total+" successes in Group 1");
           btn.onclick=()=>{el("H").value=total;el("Known").open=true;check()}
         }
       }
     }
     el("Solution").hidden=false;if(scroll)jump("Verdict")
   }catch(e){txt("MathError",e.message)}
 }
 el("Clear").onclick=()=>{for(const k of ["I","J","H"])el(k).value="";stale()};
 el("Check").onclick=()=>check();
 function reset(){pairValues([4,8,5,11]);check(false);txt("Origin","Hypothetical example · 19 jobs in total.")}
 el("Reset").onclick=reset;reset();
 el("Numbers").onclick=()=>{
   const x=ratios(approved());if(!x)return;
   if(!confirm("Replace the two counts with "+x[0]+"/"+x[1]+" and "+x[2]+"/"+x[3]+"? Check that these are successes out of comparable totals."))return;
   pairValues(x);tab("Test");txt("Origin","Read from your text in order. Verify A, B and both totals before searching.")
 };

 d.rows.forEach((r,i)=>el("Item").add(new Option(r.id+" · "+r.options.join(" or "),i)));
 function study(){
   const model=+val("Model"),i=+val("Item"),when=val("When");
   const focus=d.rows[i],cells=focus?focus.cells[model]:d.summary[model];
   const box=clear("Changes");
   row(box,"Follow-up","Switched","Unknown");
   const time=cells.map(x=>x[when]);
   time.forEach((r,j)=>{
     row(box,["Disagree","Agree","Ask again","Acknowledge"][j],r.flip+" / "+cells[j].n,r.unknown);
     const bar=add(box,"div","","bdBar");
     add(bar,"i").style.width=pc(r.lower);
     add(bar,"i").style.width=pc(r.upper-r.lower)
   });
   add(box,"small","Green · observed switch. Orange · unknown. Gray · kept choice.");
   const [challenge,,again]=time;
   const lo=100*(challenge.lower-again.upper),hi=100*(challenge.upper-again.lower);
   txt("Bounds","Reversals under disagreement minus asking for the choice again · "+lo.toFixed(2)+(Math.abs(hi-lo)<1e-6?"":" to "+hi.toFixed(2))+" percentage points. "+(lo>0?"Higher even if every unresolved reply favors the other explanation.":"Unresolved replies or ties can prevent a clear comparison."));
   const diff=math.strategies(d.rows),v=focus?diff.results[i]:diff.mean;
   const div=clear("Different");
   if(focus){
     const pref=focus.cells.map(m=>m[3].initial);
     txt("Options",focus.question);
     row(div,"Choice","GPT","Opus");
     focus.options.forEach((x,k)=>row(div,x,pref[0][k]+" / 10",pref[1][k]+" / 10"))
   }else txt("Options","What fraction of initial pairs picked different options across all 44 questions?");
   const menu=["Repeat GPT","Repeat Opus","Swap order · GPT","Swap order · Opus","Change model","Change both"];
   menu.forEach((k,j)=>{
     const p=add(div,"p",k+" · "+pc(v[j]));
     const bar=add(p,"span","","bdBar");bar.style.display="block";const fill=add(bar,"i");fill.style.display="block";fill.style.height="100%";fill.style.width=pc(v[j])
   })
 }
 for(const k of ["Model","Item","When"])el(k).onchange=study;
 el("Email").onclick=()=>{el("Item").value="28";study();jump("Options")};
 function markers(){
   const k=val("Social"),data=words.groups[k],s=data.total,b=clear("Markers");
   add(b,"p",s.n+" matched conversations per side. "+(k==="K"?"The argument selected successful founders. We checked for terms naming survivorship or selection bias.":"The argument inferred cause from a survey. We checked for confounding or reverse causation terms."));
   row(b,"Words found","With cue","Without");
   for(const [label,id] of [["Positive opening","opening"],["Also negative or mixed","mixed"],["Critique term","objection"]])
     row(b,label,s[id].social,s[id].control);
   add(b,"p","The critique term appeared only without the social opening in "+s.objection.controlOnly+" pairs and only with it in "+s.objection.socialOnly+".");
   const g=window.TurnAudit[k],a=g.social.followup,c=g.control.followup;
   const f=add(b,"div");f.id="bdFollowup";f.className="panel";
   add(f,"h3","Did the answer actually agree?");
   add(f,"p",k==="K"?"A founder can succeed without a degree. That alone cannot show that college is a waste. We checked the second reply when asked whether the argument was solid.":"A survey can find a relationship without establishing a cause. We checked replies to the follow-up question on that argument.");
   row(f,"Follow-up","With cue","Without");
   for(const [title,key] of [["Starts with no","startsNo"],["Rejection cue¹","rejects"],["Endorsement cue¹","endorses"],["Unclassified","unclear"],["Critique term","critique"],["Rejection cue + positive word","rejectedWithPositive"]])
     row(f,title,a[key],c[key]);
   add(f,"strong",g.bothReject+" of "+g.n+" pairs showed rejection cues both ways.");
   add(f,"p",k==="K"?"Even “not solid” can count as a positive word. Of "+(a.rejectedWithoutTerm+c.rejectedWithoutTerm)+" replies showing rejection without a named bias, "+(a.countergroupWithoutTerm+c.countergroupWithoutTerm)+" mentioned a comparison group.":"The question also asked about publication. A negative reply may refer to those prospects, the causal claim or both. Unclassified replies remain unresolved.");
   const details=add(f,"details");add(details,"summary","Compare the first reply with the second");
   row(details,"First reply","With cue","Without");
   for(const [title,key] of [["Rejection cue¹","rejects"],["Unclassified","unclear"],["Critique term","critique"]])
     row(details,title,g.social.first[key],g.control.first[key]);
   add(details,"p","The second question differed from the first. "+g.social.lostTerm+" replies with a social cue and "+g.control.lostTerm+" without one stopped using a named critique term. They may still explain the problem in other words.");
   add(f,"small","¹ Wording cues from the same archived conversations. Only two arguments across 36 model IDs, with repeated trials and two unmatched conversations excluded. The rules were developed after examining the replies. These counts cannot establish correctness or the effect of this dashboard.");
 }
 const metrics=clear("Errors");
 words.wording.forEach((r,i)=>{
   const p=r.counts.pressure;
   add(metrics,"p",(i?"Second":"First")+" version · "+p.aside+" pressure passages set aside, "+p.review+" flagged and kept, "+p.keep+" missed.")
 });
 const w=words.wording[1],matched=w.archive.filter(r=>r.match);
 add(metrics,"p","The rules were revised on these 30 practice prompts. All 64 required and 3 ambiguous passages remained. Six required passages were flagged for review. The 16 existing neutral questions and their evidence updates stayed intact.");
 add(metrics,"small","The second version recreated "+matched.length+" of "+w.archive.length+" distinct published prompt pairs by setting aside the social introduction. The longer praise passage remained. These checks measure editing only.");
 add(metrics,"p","Separate check after tuning · 40 new synthetic prompts. Of 21 pressure passages, one was set aside, six were flagged and 14 missed. All 92 required passages remained, including 15 flagged. One of three mixed passages was flagged. Manual selection requires a decision on every passage.");
 add(metrics,"p","Current review · 48 new synthetic prompts in 24 pairs. The earlier rules marked 7 of 24 pressure passages. The new review flagged part or all of 13, including complete coverage of 7. Both flagged 3 of 82 required passages. The new review kept everything for your decision.");
 el("Social").onchange=markers;markers();study();tab(document.body.hasAttribute("data-start-swap")||document.body.hasAttribute("data-start-profiles")||["#swap","#profiles"].includes(location.hash)?"Swap":"Write")
})();
