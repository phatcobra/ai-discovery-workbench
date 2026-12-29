// Follow a verified policy one observation at a time. Action labels return only for display.
;(()=>{
 "use strict";
 function add(root,tag,text="",cls=""){
   const el=document.createElement(tag);
   el.className=cls;el.textContent=text;root.append(el);return el
 }
 function button(parent,label,cls,fn){
   const el=add(parent,"button",label,cls);
   el.type="button";el.addEventListener("click",fn);return el
 }
 function render(root,problem,map,plan){
   root.replaceChildren();
   if(!plan?.steps?.length){
     add(root,"p","No verified procedure is available to walk through.");return
   }
   const {stocks,actions,limit,unit,readCost}=problem,choices=[];
   const quantities=row=>stocks.map((x,i)=>x.name+" "+row[i]).join(" · ");
   const budget=n=>n+" / "+limit+" "+unit;
   const summary=add(root,"div","","fgLine rwIntro fgJump");
   add(summary,"strong","Follow the plan");
   add(summary,"small","Start · "+quantities(stocks.map(s=>s.start)));
   add(summary,"small","Required minimums · "+quantities(stocks.map(s=>s.min)));
   add(summary,"small","Simulated maximum cost · "+budget(plan.cost)+". Only the listed outcomes are covered.");
   const trail=add(root,"div","","rwTrail");
   const focus=add(root,"div","","rwCurrent fgJump");focus.setAttribute("aria-live","polite");
   const controls=add(root,"div","","fgGrid");
   const back=button(controls,"Undo last choice","rwBack",()=>{choices.pop();show(focus)});
   const reset=button(controls,"Start again","rwRestart",()=>{choices.length=0;show(summary)});
   function show(target){
     trail.replaceChildren();focus.replaceChildren();
     controls.hidden=!choices.length;back.hidden=choices.length<2;
     let id=0,n=0,spent=0,read=0;
     const seen=new Set();
     while(true){
       const step=plan.steps[id];
       if(!step||seen.has(id))throw Error("Check the saved procedure before using it.");
       seen.add(id);
       if(step.action===-1){
         const result=add(focus,"div","","fgGood rwFinish");
         const ok=spent<=limit&&step.possible.length&&step.possible.every(q=>stocks.every((s,j)=>q[j]>=s.min));
         add(result,"strong",ok?"Finish · targets met in the simulation":"Stop · check the targets or budget");
         add(result,"p","Cost on this path · "+budget(spent));
         const ranges=stocks.map((s,j)=>{
           let low=Infinity,high=-Infinity;
           for(const q of step.possible){low=Math.min(low,q[j]);high=Math.max(high,q[j])}
           return low===high?low:low+"–"+high
         });
         add(result,"small","Final amounts · "+quantities(ranges));break
       }
       if(step.action===-2){
         spent+=readCost;
         if(read<choices.length){
           const branch=choices[read++],line=add(trail,"div","","bkStep rwRead");
           add(line,"strong",++n+". Check amounts · +"+readCost);
           add(line,"small","Selected · "+quantities(step.possible[branch]));
           id=step.next[branch];continue
         }
         add(focus,"strong",++n+". Check amounts · +"+readCost,"rwCheck");
         add(focus,"p","Cost so far · "+budget(spent));
         add(focus,"small","Choose what you observe. If nothing matches, stop and revisit the assumptions.");
         const grid=add(focus,"div","","fgGrid rwChoices");
         step.possible.forEach((row,i)=>{
           const btn=button(grid,quantities(row),"rwChoice",()=>{choices.push(i);show(focus)});
           btn.dataset.branch=String(i)
         });
         break
       }
       const original=map[step.action],a=actions[original-1];
       if(!a||a.off)throw Error("A step in this procedure is missing or unavailable.");
       spent+=a.cost;
       const line=add(trail,"div","","bkStep rwStep");
       line.dataset.action=String(original);
       add(line,"strong",++n+". "+a.name);add(line,"small","+"+a.cost+" · total "+budget(spent));
       id=step.next[0]
     }
     if(target)target.scrollIntoView({block:"nearest"})
   }
   show()
 }
 window.RouteWalk=Object.freeze({render})
})();
