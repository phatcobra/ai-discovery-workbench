// Keep amendments in a draft until the person explicitly applies them.
;(()=>{
 "use strict";
 const w=window.PressureReview,pass=window.ReviewPass,$=k=>document.getElementById("ps"+k);
 function inspectPacket(body){
   if(!body.stage)return "";
   const fields=[body.goal,body.limits,...body.checks,...body.avoid,...body.tried,...body.failures];
   const flagged=w.inspect(Object.fromEntries(fields.map((t,i)=>[i,t])));
   if(!flagged.length)return "";
   return "Possible pressure in "+flagged.length+(flagged.length===1?" passage":" passages")+". Review before sharing. Keep genuine evidence and edits to the requirements.\n"+flagged.slice(0,3).map(p=>"• "+p.text.trim().slice(0,160)).join("\n")
 }
 function editor(markDirty,clearPreview){
   const el=$("WordsPanel"),list=$("Parts"),note=$("WordsNote"),normal=note.textContent;
   const write=(parent,tag,text="")=>{const child=document.createElement(tag);child.textContent=text;parent.append(child);return child};
   const show=()=>el.scrollIntoView({block:"start"});
   const fields=()=>[
     {element:$("Goal"),title:"Question",canOmit:true},
     {element:$("Facts"),title:"Facts and limits",canOmit:true},
     ...[...$("Rules").children].map((x,i)=>{
       const t=x.querySelector(".psType").value;
       return {element:x.querySelector(".psName"),title:"Check "+(i+1)+(t==="review"?"":" · "+t+" "+x.querySelector(".psTarget").value),canOmit:false}
     }),
     {element:$("Avoid"),title:"Excluded defaults",canOmit:false}
   ];
   const signature=()=>JSON.stringify(fields().map(f=>[f.title,f.element.value]));
   let applied="",undoFor="",original=null,session=null;
   function close(){
     session=null;list.replaceChildren();el.hidden=true;
     const changedFacts=original&&original[1]!==$("Facts").value;
     $("OriginalFacts").hidden=!changedFacts;$("OriginalFacts").open=false;
     $("OriginalText").textContent=changedFacts?original[1]:"";
     $("AllWords").hidden=false;$("RestoreWords").hidden=!original;$("WordsError").textContent=""
   }
   function reset(){applied=undoFor="";original=null;note.textContent=normal;close()}
   function update(values){
     fields().forEach((f,i)=>{if(f.element.value!==values[i])f.element.value=values[i]});
     clearPreview();markDirty();
     // Also clear a previous local-provider preview.
     const prior=document.getElementById("gpDataStart");if(prior){prior.hidden=true;prior.textContent=""}
   }
   function open(asked,sharing){
     if(session){show();return false}
     if(!asked&&applied===signature())return true;
     const refs=fields(),source=refs.map(f=>f.element.value);
     const parts=pass.parts(source);
     const count=parts.filter(p=>p.action==="review").length;
     if(!asked&&!sharing&&!count)return true;
     applied="";
     clearPreview();close();el.hidden=false;
     $("ApplyWords").disabled=false;
     const prior=document.getElementById("gpDataStart");if(prior){prior.hidden=true;prior.textContent=""}
     $("AllWords").hidden=$("RestoreWords").hidden=true;
     $("WordsTitle").textContent=!parts.length?"Enter your question first.":count?
       "Check "+count+(count===1?" possible cue":" possible cues")+" before continuing":"Check the wording, including unflagged sentences";
     $("ApplyWords").disabled=!parts.length;
     session={refs,source,signature:signature(),edits:[]};
     const changed=()=>{
       const left=session.edits.filter(e=>!e.action).length;
       $("WordsError").textContent="";
       $("WordsLeft").textContent=left?left+" left to check":"Ready to apply. Nothing has been sent."
     };
     for(const part of parts){
       const ref=refs[part.field],box=write(list,"div");box.className="wrLine";box.dataset.choice="";
       write(box,"strong",ref.title);
       const line=write(box,"p",part.text.trim());
       const why=write(box,"small",ref.element===$("Facts")&&part.action==="keep"?
         "No wording warning. Set aside if unverified.":part.why);
       if(part.action==="review")why.className="wrCue";
       const area=write(box,"textarea");area.rows=3;area.hidden=true;area.value=part.text.trim();
       area.setAttribute("aria-label","Revise "+ref.title);area.maxLength=ref.element.maxLength;
       const row=write(box,"div");row.className="psRow";
       const keep=write(row,"button","Keep");keep.className="wrKeep";keep.setAttribute("aria-pressed","false");
       const edit=write(row,"button","Rewrite");
       const remove=ref.canOmit?write(row,"button","Set aside"):null;
       const entry={part,area,box,action:""};session.edits.push(entry);
       function choose(action){
         entry.action=entry.action===action?"":action;
         const omit=entry.action==="omit",kept=entry.action==="keep";
         area.hidden=entry.action!=="rewrite";line.hidden=!area.hidden;
         keep.setAttribute("aria-pressed",String(kept));keep.textContent=kept?"✓ Keep":"Keep";
         line.className=omit?"wrOmit":"";
         edit.textContent=area.hidden?"Rewrite":"Cancel rewrite";
         if(remove)remove.textContent=omit?"Restore":"Set aside";
         box.dataset.choice=entry.action;changed();
         if(!area.hidden)area.focus()
       };
       keep.onclick=()=>choose("keep");edit.onclick=()=>choose("rewrite");
       if(remove)remove.onclick=()=>choose("omit")
     }
     changed();
     show();return false
   }
   $("AllWords").onclick=()=>open(true);
   $("CancelWords").onclick=close;
   $("ApplyWords").onclick=()=>{
     if(!session)return;
     const {refs,source,edits}=session;
     const error=msg=>{$("WordsError").textContent=msg};
     if(session.signature!==signature())return error("The fields changed. Cancel and check the new wording.");
     const missing=edits.find(e=>!e.action);
     if(missing){
       missing.box.scrollIntoView({block:"center"});
       return error("Choose what to do with each passage first.")
     }
     let next;
     try{next=pass.project(source,edits.map(e=>({action:e.action,value:e.area.value})))}
     catch(e){return error(e.message)}
     if(!next[0].trim())return error("Keep the question. Restore it or rewrite it.");
     if(refs.some((f,i)=>next[i].length>f.element.maxLength))return error("An edited field is too long. Shorten the change.");
     if(next.some((x,i)=>x!==source[i])){original=original||source;update(next)}
     applied=signature();if(original)undoFor=applied;close();
     note.textContent="Reviewed. Preview the question or continue below. Nothing was sent.";
     note.scrollIntoView({block:"center"})
   };
   $("RestoreWords").onclick=()=>{
     if(!original||signature()!==undoFor)return;
     update(original);reset();note.textContent="Original wording restored. "+normal
   };
   return {reset,approved:()=>applied===signature()&&!session,
     check:(sharing=false)=>!$("Independent").checked||$("Mode").value!=="grow"||open(false,sharing),
     changed:()=>{if((session&&signature()!==session.signature)||(applied&&applied!==signature())||(undoFor&&undoFor!==signature()))reset()}}
 }
 window.WordingView={editor,inspectPacket}
})();
