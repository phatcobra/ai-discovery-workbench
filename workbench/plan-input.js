// Private conditional plans never enter the independent generation packet.
;(()=>{
 "use strict";
 const add=(p,tag,text="")=>{const el=document.createElement(tag);el.textContent=text;p.append(el);return el};
 const button=(p,t,fn)=>{const b=add(p,"button",t);b.type="button";b.onclick=fn;return b};
 const sample=[["Use the cart","the ramp is blocked","Take the lift","Time each delivery."]];
 function mount(root,changed){
   const labels=["Start with this action","Does this happen?","If yes, do this next","What test could show a problem?"];
   const wrap=add(root,"details");add(wrap,"summary","Add a fallback plan or paste an AI reply");
   add(wrap,"small","The starting action always runs. If the condition occurs, the other action runs next. Test both paths separately. Enter up to three plans, from any source.");
   const raw=add(add(wrap,"label","Paste the JSON list from the independent prompt"),"textarea");
   raw.autocomplete="off";raw.rows=3;raw.maxLength=40000;raw.placeholder=JSON.stringify(sample);
   const tools=add(wrap,"div");tools.className="psRow";
   button(tools,"Read reply",()=>{
     try{
       const rows=window.Growth.parsePlans(raw.value);
       if(inputs().length+rows.length>3)throw Error("Keep at most three plans per round. Remove a plan before adding these.");
       rows.forEach(append);raw.value="";note("");changed()
     }catch(e){note(e.message)}
   });
   button(tools,"Enter by hand",()=>{if(inputs().length<3){append(["","","",""]);changed();note("")}else note("Up to three plans per round.")});
   const alert=add(wrap,"p");alert.setAttribute("role","alert");
   function note(v){alert.textContent=v;alert.hidden=!v}
   const rows=add(wrap,"div");rows.className="piRows";
   function inputs(){return [...rows.children].map(g=>[...g.querySelectorAll("textarea")])}
   function append(values){
     const box=add(rows,"div");box.className="clItem";
     labels.forEach((name,i)=>{
       const el=add(add(box,"label",name),"textarea");el.rows=2;el.maxLength=500;el.autocomplete="off";
       el.value=values[i];el.placeholder=sample[0][i]
     });
     button(box,"Remove this plan",()=>{box.remove();note("");changed()})
   }
   add(wrap,"small","Check every field before running. The suggested test is a note. Only your recorded observations against the locked checks can earn a pass. The search may try pieces separately too.");
   add(root,"small","Single steps only in the ordinary idea box. Put any condition and fallback in the four fields above.");
   const reset=()=>{wrap.open=false;rows.replaceChildren();raw.value="";note("")};
   reset();
   function read(){
     if(!inputs().length&&!raw.value.trim())return;
     try{
       if(root.hidden)throw Error("Switch back to independent idea search or clear the fallback draft first.");
       if(raw.value.trim())throw Error("Tap Read reply first or clear the pasted text. Nothing has been recorded.");
       return window.Growth.submissions(inputs().map(group=>group.map(f=>f.value)))
     }catch(e){wrap.open=true;note(e.message);throw e}
   }
   function check(flat){
     read();
     for(const field of flat){
       if(window.Growth.needsParts(field.value)){
         wrap.open=true;field.focus();
         throw Error("This looks like a conditional plan or structured reply. Move it out of the single-step box. Use Read reply or Enter by hand for a fallback. If it is one action, describe only that action.")
       }
     }
     const entries=inputs().flatMap((group,i)=>group.map((field,j)=>({field,title:"Plan "+(i+1)+" · "+labels[j],whole:true})));
     return window.PrivateReview.review(entries,t=>confirm(t),field=>{wrap.open=true;field.focus()})
   }
   root.addEventListener("input",()=>{changed();note("")});
   function revise(values){
     if(inputs().length>=3)throw Error("Make room for the revision. Use at most three plans in a round.");
     append(values);wrap.open=true;note("");changed();inputs().at(-1)[0].focus()
   }
   return {read,reset,check,revise,active:()=>!!(inputs().length||raw.value.trim()),visible:v=>{root.hidden=!v}}
 }
 window.PlanInput={mount}
})();
