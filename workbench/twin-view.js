// The contrast is a private edit. Only the reviewed question and facts can leave this panel.
;(()=>{
 "use strict";
 const node=typeof module==="object"&&module.exports;
 const api=node?require("./twin-draft"):window.TwinDraft;
 // Highlight complete tokens, including changed signs and negations. Never reassemble
 // fragments to make a sentence or infer whether a changed word is evidence.
 function highlight(left,right){
   const tokenize=t=>t.match(/\s+|[+-]?\p{N}+(?:[.,:]\p{N}+)*%?|[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*|./gu)||[];
   const words=[left,right].map(tokenize);
   const [a,b]=words.map(v=>v.map((w,i)=>[w,i]).filter(t=>t[0].trim()));
   const common=[new Set(),new Set()];
   if(a.length*b.length<=180000){
     const d=Array.from({length:a.length+1},()=>new Uint16Array(b.length+1));
     for(let i=a.length-1;i>=0;i--)for(let j=b.length-1;j>=0;j--)
       d[i][j]=a[i][0]===b[j][0]?1+d[i+1][j+1]:Math.max(d[i+1][j],d[i][j+1]);
     let i=0,j=0;
     while(i<a.length&&j<b.length){
       if(a[i][0]===b[j][0]){
         common[0].add(a[i++][1]);common[1].add(b[j++][1])
       }else if(d[i+1][j]>=d[i][j+1])i++;
       else j++
     }
   }
   return words.map((tokens,t)=>tokens.map((word,i)=>({word,changed:!!word.trim()&&!common[t].has(i)})))
 }
 // A second look at an edit. Shared words can be a fact or shared pressure.
 // This is an omission warning, never a proposed fact or a substitute for review.
 function inspectEdit(left,right,next){
   const tokens=highlight(left,right);
   const key=s=>s.normalize("NFKC").replace(/[’‘]/gu,"'").replace(/\s+/gu," ").trim().toLowerCase();
   const quantity=/\p{N}/u;
   const condition=/^(?:no|not|never|without|only|before|after|unless|must|cannot|until|except|minimum|maximum|less|more|atleast|under|over|.*n't|[<>=≤≥])$/u;
   const flags=row=>row.filter(t=>quantity.test(t.word)||condition.test(key(t.word))).map(t=>key(t.word));
   const differ=JSON.stringify(flags(tokens[0]))!==JSON.stringify(flags(tokens[1]));
   const omitted=new Set(),words=key(next);
   const counts=flags(highlight(next,"")[0]);
   for(const row of tokens){
     let segment=[];
     function flush(){
       const phrase=segment.join("").trim();
       if((phrase.match(/[\p{L}\p{N}]+/gu)||[]).length>=4&&!words.includes(key(phrase)))omitted.add(phrase);
       segment=[]
     }
     for(const t of row)if(t.changed)flush();else segment.push(t.word);
     flush();
     const available=counts.slice();
     for(const f of flags(row)){
       const j=available.indexOf(f);
       if(j<0)omitted.add(f);else available.splice(j,1)
     }
   }
   return {differ,omitted:[...omitted]}
 }
 if(node){module.exports={highlight,inspectEdit};return}
 const $=k=>document.getElementById("ps"+k);
 const add=(p,tag,s="",cls="")=>{const v=document.createElement(tag);v.textContent=s;v.className=cls;p.append(v);return v};
 const fields=tag=>({goal:$(tag+"Goal").value,facts:$(tag+"Facts").value});
 const set=(tag,obj)=>{$(tag+"Goal").value=obj.goal;$(tag+"Facts").value=obj.facts};
 const snapshot=()=>JSON.stringify([fields(""),fields("Twin")]);
 function mount(words,touch){
   const panel=$("Twins"),list=$("TwinBlocks"),result=$("TwinResult");
   const message=s=>$("TwinError").textContent=s;
   const visible=()=>panel.scrollIntoView({block:"start"});
   const showError=s=>{message(s);$("TwinError").scrollIntoView({block:"center"})};
   let session=null,undo=null;
   const enabled=()=>$("Mode").value==="grow"&&$("Independent").checked;
   const active=()=>!!session||!!($("TwinGoal").value||$("TwinFacts").value);
   function clear(){
     result.hidden=true;list.replaceChildren();session=null;message("");
     $("TwinSummary").replaceChildren()
   }
   function forget(){undo=null;$("TwinUndo").hidden=true}
   function reset(){
     clear();forget();panel.open=false;set("Twin",{goal:"",facts:""})
   }
   function changed(){
     clear();forget();words.reset();touch()
   }
   function ready(){
     if(!active())return true;
     panel.hidden=false;panel.open=true;
     message("Finish comparing your drafts or return to the first version before continuing.");
     visible();return false
   }
   function card(parent,block,edits){
     if(block.both){
       const box=add(parent,"div","","twSame");
       add(box,"strong","In both");
       add(box,"p",block.both,"twText");
       const flag=window.PressureReview.scan(block.both).find(s=>s.action==="review");
       if(flag)add(box,"small","Check both versions · "+flag.why,"twWarn");
       return
     }
     const box=add(parent,"div","","twChange");
     add(box,"strong","Different wording");
     const tokens=highlight(block.left,block.right);
     tokens.forEach((v,i)=>{
       const line=add(box,"p","","twText");
       add(line,"b",i?"B · ":"A · ");
       if(!v.length)add(line,"em","No matching passage");
       for(const t of v)if(t.changed)add(line,"mark",t.word);else line.append(document.createTextNode(t.word))
     });
     if(block.numeric)add(box,"strong","Numbers differ. Check for a real change to the facts.","twWarn");
     const select=add(add(box,"label","What changed?"),"select");
     for(const [k,v] of [["","Choose one"],["private","Only pressure · leave both out"],["rewrite","Keep the shared facts in my words"],["separate","Different facts · keep tests separate"]])
       select.add(new Option(v,k));
     const label=add(box,"label","Shared task, evidence or limits");
     const text=add(label,"textarea");text.maxLength=1800;text.rows=3;
     label.hidden=true;text.autocomplete="off";
     const review=add(box,"div","","twCaution"),tip=add(review,"p");
     const ack=add(review,"label"),ok=add(ack,"input");
     ok.type="checkbox";
     add(ack,"span","I checked the original facts and limits. The shared version preserves what matters.");
     review.hidden=true;
     function update(){
       ok.checked=false;
       const change=select.value;
       const {differ,omitted}=inspectEdit(block.left,block.right,change==="rewrite"?text.value:"");
       review.hidden=!(["private","rewrite"].includes(change)&&(differ||omitted.length));
       tip.textContent=(differ?"Some numbers or conditions differ. If they change the task, keep separate tests. ":"")+
         (omitted.length?"Check what would disappear or change · "+omitted.join("  •  "):"")
     }
     text.oninput=update;
     select.onchange=()=>{
       label.hidden=select.value!=="rewrite";
       update();
       if(!label.hidden)text.focus();
       message(select.value==="separate"?"Use the buttons below to work on one version at a time.":"")
     };
     edits.push(()=>{
       if(!review.hidden&&!ok.checked){
         ok.focus();
         throw Error("Check the highlighted details before applying this edit.")
       }
       return {kind:select.value,text:text.value}
     })
   }
   function compare(){
     changed();
     try{
       const data=api.compare(fields(""),fields("Twin")),edits=[];
       for(const [key,title] of [["goal","Question"],["facts","Facts and limits"]]){
         const r=data[key];if(!r.blocks.length)continue;
         const section=add(list,"section");
         add(section,"h3",title);
         for(const b of r.blocks)card(section,b,edits)
       }
       session={data,edits,key:snapshot()};
       result.hidden=false;
       add($("TwinSummary"),"p",edits.length?"Check "+edits.length+(edits.length===1?" difference. ":" differences. ")+"A and B are shown in a fixed order. Highlights show changed words. Check the surrounding facts too.":"No difference in whole passages. Both versions could still lead the answer.");
       result.scrollIntoView({block:"start"})
     }catch(error){clear();showError(error.message)}
   }
   function apply(shared){
     const before=snapshot();
     reset();set("",shared);words.reset();touch();
     undo={before,after:snapshot()};$("TwinUndo").hidden=false;
     $("AllWords").click()
   }
   $("TwinCopy").onclick=()=>{
     if(!fields("").goal.trim())return showError("Write your question above first.");
     if(active()&&!confirm("Replace your second version with the current first version?"))return;
     set("Twin",fields(""));changed();$("TwinGoal").focus()
   };
   $("TwinCompare").onclick=compare;
   $("TwinUse").onclick=()=>{
     if(!session||session.key!==snapshot())return showError("The versions changed. Compare them again.");
     try{apply(api.resolve(session.data,session.edits.map(f=>f())))}
     catch(error){showError(error.message)}
   };
   $("TwinCancel").onclick=()=>{reset();words.reset();touch();$("Goal").focus()};
   $("TwinOther").onclick=()=>{
     if(!fields("Twin").goal.trim())return showError("Write the second version first.");
     apply(fields("Twin"))
   };
   $("ApplyWords").addEventListener("click",()=>{if(undo&&undo.after!==snapshot())forget()});
   $("TwinUndo").onclick=()=>{
     if(!undo||undo.after!==snapshot())return;
     const [a,b]=JSON.parse(undo.before);
     set("",a);set("Twin",b);changed();panel.open=true;visible()
   };
   for(const k of ["Goal","Facts","TwinGoal","TwinFacts"]){
     $(k).addEventListener("input",()=>{if(active()||undo||k.startsWith("Twin"))changed()})
   }
   // Require the comparison to be resolved before an alternate control can
   // prepare a request or start the ordinary review on the unedited first copy.
   $("AllWords").addEventListener("click",e=>{if(!ready())e.stopImmediatePropagation()},true);
   const data=window.TwinStudy;
   for(const [k,phrase] of [["separate","a separate sentence"],["mixed","the same sentence as facts"],["shared","both drafts"]]){
     const x=data[k];
     add($("TwinStudy"),"p","When pressure was in "+phrase+", keeping identical passages alone preserved the required details and dropped the marked pressure in "+x.shared.both+" of "+x.total+" pairs.")
   }
   add($("TwinStudy"),"p","All "+data.changed.total+" real evidence changes produced differences. Only "+data.changed.numeric+" changed a number. Review meaning even if all numbers match.");
   return {reset,ready,active,sync:()=>{panel.hidden=!enabled();if(!enabled())reset()}}
 }
 window.TwinView={mount}
})();
