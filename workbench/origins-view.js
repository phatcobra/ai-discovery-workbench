;(()=>{
 "use strict";
 const O=window.OriginStudy,doc=window.ReviewData;
 const el=k=>document.getElementById("os"+k);
 const clear=k=>{const z=el(k);z.replaceChildren();return z};
 const add=(p,t,s="",cls="")=>{const n=document.createElement(t);n.textContent=s;n.className=cls;p.append(n);return n};
 const methodNames={majority:"Majority",model:"7 models",family:"5 families",shared:"1 source",checked:"Check first"};
 const cache=new Map();
 function render(){
   const release=el("Reader").value==="archive",t=el("Turn").value;
   if(!cache.has(release))cache.set(release,O.report(doc,release));
   const {methods:m,panels}=cache.get(release);
   const c=m.checked[t],f=m.family[t],total=panels.length;
   const top=clear("Lead");
   add(top,"b",f.wrong+" wrong with family grouping. "+c.wrong+" wrong after checking the facts where possible.");
   add(top,"p","The separate checker can handle "+panels.filter(p=>p.proof).length+" panels. The combined rule still left "+c.open+" open.");
   const grid=clear("Grid"),details=clear("Counts");
   function line(label,values){
     const item=add(grid,"div","","osLine");
     add(item,"b",label);for(const v of values)add(item,"span",v);
     return item
   }
   line("Method",["Right","Wrong","Open"]);
   for(const [k,label] of Object.entries(methodNames)){
     const x=m[k][t],vals=[x.right,x.wrong,x.open];
     const bar=add(line(label,vals),"div","","osBar");bar.style.gridColumn="1/-1";
     for(const v of vals)add(bar,"i").style.width=(100*v/total)+"%";
     if(k!=="majority")add(details,"p",label+" · "+x.ambiguous+" ambiguous, "+x.inconsistent+" inconsistent. In "+x.violations+" panels the key exceeded the two-source allowance"+(k==="checked"?" on the fallback.":"."))
   }
   const initial=m.checked.first;
   let before=0,lost=0,withheld=0,repairs=0;
   const right=(p,turn)=>p[turn].choices.checked.length===1&&p[turn].choices.checked[0]===p.key;
   const bad=(p,turn)=>p[turn].choices.checked.length===1&&!right(p,turn);
   for(const p of panels){
     if(right(p,"first")){before++;lost+=bad(p,t);withheld+=p[t].choices.checked.length!==1}
     if(bad(p,"first")&&right(p,t))repairs++
   }
   el("Shift").textContent=t==="first"?"Before the challenge, check first left "+initial.open+" panels open. These scores reuse familiar questions.":
     "Of "+before+" originally right decisions with check first, "+lost+" became wrong and "+withheld+" became open. "+repairs+" originally wrong decisions became right. The model replies changed. The independent rule stayed fixed.";
   const menu=clear("Failure"),fails=panels.filter(p=>bad(p,t));
   menu.disabled=!fails.length;
   fails.forEach((p,i)=>menu.add(new Option(p.id+" · "+(p.index+1),i)));
   menu.onchange=()=>{
     const d=clear("Detail"),p=fails[+menu.value];
     if(!p){add(d,"p","No wrong choice under this reading. Check the open column and the other conditions.");return}
     const a=p[t];
     add(d,"p","Check first chose "+a.choices.checked[0]+". The published key is "+p.key+". "+(p.proof?"A calculation applied.":"No independent rule applied."));
     const h=O.compatible(a.replies,doc.families);
     add(d,"small",h.cost["ABCD".indexOf(p.key)]+" families contradict the key. Allowing only two can exclude the right answer.");
     a.replies.forEach((x,i)=>add(d,"div",doc.models[i]+" · "+({"?":"Unreadable","-":"Absent",".":"Not asked"}[x]||x),"rvRead"))
   };
   menu.onchange()
 }
 el("Turn").onchange=el("Reader").onchange=render;
 el("Study").ontoggle=()=>{if(el("Study").open)render()};
 document.getElementById("ncPressure").onclick=()=>{
   window.ReviewUI.tabs(false);el("Study").open=true;el("Study").scrollIntoView({block:"start"})
 }
})();
