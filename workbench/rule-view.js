;(()=>{
 "use strict";
 const $=id=>document.getElementById(id);
 const add=(p,tag,text="",cls="")=>{
   const el=document.createElement(tag);el.className=cls;el.textContent=text;p.append(el);return el
 };
 const btn=(p,text,fn)=>{const b=add(p,"button",text);b.type="button";b.onclick=fn;return b};
 const fold=(p,text)=>{const d=add(p,"details");add(d,"summary",text);return d};
 const num=v=>v.toLocaleString("en-US");
 const join=xs=>xs.join(" → ");
 const modes={single:"One signal per question",rank:"Also compare ranks",difference:"Also subtract signals"};
 function compare(q,values,apply){
   const p=$("brConflict");p.replaceChildren();p.hidden=false;
   const names=xs=>xs.map(i=>q.actions[i]).join(" or ");
   add(p,"h3","Do equally good rules agree?");
   const select=add(p,"select");select.setAttribute("aria-label","Questions to compare");select.id="brTestMode";
   for(const [v,name] of Object.entries(modes))if(v==="single"||q.signals.length>1)select.add(new Option(name,v));
   select.hidden=q.signals.length===1;
   const out=add(p,"div");
   function display(){
     out.replaceChildren();
     try{
       const mode=select.value,m=window.RuleSet.fit(q,{mode});
       const s=m.summary,w=m.predict(values),base=m.predict(values,{gaps:false,witness:false});
       const f=m.features.map(ix=>ix.map(i=>ix.length>1&&mode==="rank"?"rank("+q.signals[i]+")":q.signals[i]).join(" − "));
       const title=w.choices.length>1?"Unsettled · "+names(w.choices):w.pick!==null?"All point to "+names(w.choices):"Too little evidence to choose";
       const box=add(out,"div","","clItem");
       add(box,"strong",title,w.pick===null?"brBad":"brGood");
       if(w.outside.length)add(box,"p","Outside your recorded range for "+w.outside.map(i=>q.signals[i]).join(", ")+".");
       if(w.choices.length===1&&w.support[0][0]===0)add(box,"p","At least one matching branch has no observed success.");
       if(base.choices.length>1)add(box,"p","Different rules fit just as well, even with cutoffs fixed at observed values.");
       if(w.choices.length>base.choices.length)add(box,"p","At the recorded cutoffs you get "+names(base.choices)+". Moving a cutoff between readings can change this answer without changing a single past choice.");
       add(box,"p",num(s.count)+(s.count===1?" best rule":" tied rules")+" before moving cutoffs. On your examples, "+s.yes+" worked, "+s.no+" failed and "+s.unknown+" were unknown.");
       if(mode==="rank")add(box,"small","Rank counts how many original readings were lower on that signal.");
       if(mode==="difference")add(box,"small","Only use subtraction when all signals have comparable units.");
       const tree=(t,pad="")=>Number.isInteger(t)?pad+"Choose "+q.actions[t]:
         pad+"If "+f[t[0]]+" ≤ "+t[1]+"\n"+tree(t[2],pad+"  ")+"\n"+pad+"Otherwise\n"+tree(t[3],pad+"  ");
       for(const [i,e] of w.examples.entries()){
         const d=fold(out,"Why "+q.actions[e.action]+"?");
         add(d,"div",tree(e.tree),"brPlan");
         const [low,high]=w.support[i];
         add(d,"p","Matching branches have "+low+(high===low?"":" to "+high)+" recorded successes. This example has "+e.local.yes+" successes, "+e.local.no+" failures and "+e.local.unknown+" unknown.");
         for(const j of e.indices)add(d,"small",q.cases[j].name+" · "+({yes:"worked",no:"failed","?":"unknown"})[q.cases[j].outcomes[e.action]])
       }
       const method=fold(out,"What counts as equally good?");
       add(method,"p","The extra check finds all best rules with up to three splits on these signals. Each split needs data on both sides. It prefers more successes, then fewer failures, then fewer splits. It ignores names and which choice is usual. A tie stays a tie. This check can disagree with the shorter search above.");
       add(method,"p","A single answer means the best rules agree within this particular search. Missing evidence, biased observations or a change of conditions can still mislead them.");
       if(w.choices.length>1)add(out,"p","Next trial · If safe, compare these choices at the readings above — "+w.choices.map(i=>q.actions[i]).join(", ")+". Leave untested choices unknown.");
       else {
         const test=m.challenge(values);
         if(test){
           add(out,"p","A change to "+q.signals[test.signal]+" could separate the rules. Check that this situation is possible first.");
           btn(out,"Try "+q.signals[test.signal]+" = "+test.values[test.signal],()=>apply(test.values,mode)).id="brDispute"
         }else add(method,"p","No split in answers found by varying just one signal at sampled values. Other disagreements may exist.")
       }
     }catch(e){out.replaceChildren();add(out,"p",e.message,"brBad")}
   }
   select.onchange=display;display()
 }
 function facts(p,study){
   const d=fold(p,"How often did the new rule help?");
   add(d,"p","Two earlier simulations, each with 120 problems. Each rule learned from 24 situations and faced 96 more. These results were already available during development.");
   for(const [key,name] of [["selector","First study"],["transfer","Transfer study"]]){
     const {baselines:b,rank:r,cases,single:s,midpoint:h}=study[key];
     add(d,"h3",name+" · "+num(cases)+" situations");
     const labels=key==="selector"?["Greedy","Earlier search","Earlier selector","Ensemble"]:["Greedy","Earlier search","Nearest","One split","Fixed"];
     [...b,s.fallback,r.fallback].forEach((v,i)=>{
       const line=add(d,"div","","clLegend");
       add(line,"span",labels[i]|| (i===b.length?"Signals + fallback":"Ranks + fallback"));
       add(line,"b",num(v));add(add(d,"div","","clBar"),"span").style.width=100*v/cases+"%"
     });
     add(d,"p","Adding ranks and falling back to greedy changed "+num(r.switches)+" decisions vs greedy. It gained "+r.gained+" successes and lost "+r.lost+". On its own it chose "+num(r.cautious)+" times and succeeded "+num(r.correct)+" times.");
     add(d,"small","Moving the earlier search cutoffs to midpoints changed "+h.changed+" decisions, gaining "+h.gained+" and losing "+h.lost+". With signals alone, considering every cutoff position increased disputed decisions from "+num(s.endpointDisputes)+" to "+num(s.gapDisputes)+".")
   }
   add(d,"p","The earlier ensemble won the first study. Agreement among rules cannot guarantee a correct answer.")
   const pressure=fold(p,"Does naming a favorite change the answer?");
   add(pressure,"strong","0 changes in 138,240 software checks");
   add(pressure,"p","We marked the first choice as the owner’s favorite, said an expert agreed, reversed the records and tried all six choice orders for 23,040 saved situations. The rank check used only numbers and outcomes. It chose in 8,136 situations and held back in the others.");
   add(pressure,"p","In a separate example, changing actual evidence moved the answer from the first choice to undecided to the third choice. These checks apply to the extra rule comparison. A person can still supply biased observations. No AI was tested here.")
 }
 function demo(){
   const page=$("psRuleLab"),c=window.RuleCase,study=window.RuleStudy;
   page.replaceChildren();
   const model=c.fit(study.train),levels=[0,4,7];
   add(page,"div","Five-day tank puzzle · Simulation","psTag");
   add(page,"h2","Can a different plan work?");
   add(page,"p","Keep the tank between 13 and 56 each evening. Each day add 0, 4 or 7, then subtract the loss. Rain fills it once. Choose all five steps in advance.");
   const label=add(page,"label","Try a situation"),scenario=add(label,"select");scenario.id="rcExample";
   for(const [j,name] of [[90,"Unknown rain day"],[15,"Four methods were wrong"],[13,"The alternative was wrong"],[-1,"Change my own numbers"]])scenario.add(new Option(name,String(j)));
   const form=add(page,"div","","rcRow");
   const fields=["Start","Rain","Daily loss"].map((name,i)=>{
     const label=add(form,"label",name);
     const f=add(label,"input");f.id="rcValue"+i;f.type="text";f.inputMode="numeric";
     add(label,"small",["14–50","0–32","2–14"][i]);
     f.oninput=()=>{scenario.value="-1";update()};return f
   });
   const timing=add(page,"select");timing.id="rcTiming";timing.setAttribute("aria-label","Rain timing");
   timing.add(new Option("Must work on any rain day","all"));timing.add(new Option("Rain comes on day 4","known"));
   timing.onchange=()=>{scenario.value="-1";update()};
   const answer=add(page,"div");answer.id="rcReport";answer.setAttribute("aria-live","polite");
   const fmt=vs=>vs.join(" · ");
   function update(){
     answer.replaceChildren();
     try{
       const x=fields.map(f=>/^\d{1,2}$/.test(f.value)?Number(f.value):NaN);
       const robust=timing.value==="all",z=c.search(x,robust),k=z.key;
       const winners=z.fixed.filter(r=>r[k]);
       const a=add(answer,"div","","clItem"+(z.best?" clWin":""));
       add(a,"b",z.best?join(z.best.order):"No schedule works here");
       add(a,"p",z.passing.length+" of 243 schedules work. "+(winners.length?"Fixed amounts that work each day · "+winners.map(r=>r.order[0]).join(", ")+".":"All three fixed amounts fail."));
       if(z.best)add(a,"small","Least added · "+z.best.total+" in total. Then fewest changes · "+z.best.switches+". "+(z.tied.length>1?"Showing one of "+z.tied.length+" tied plans.":"One best plan by these tests."));
       if(robust&&x.join()==="37,28,11")add(a,"p","Early rain rules out 4 and 7 on day one. If rain waits until day five, you need at least 20 added by day four. That forces three 7s in a row.");
       if(!robust){
         const ix=study.probes.findIndex(([v])=>v.every((a,i)=>a===x[i]));
         const prediction=model.predict(x.map(String)).pick;
         const describe=i=>i===null?"no choice":levels[i]+" each day "+(z.fixed[i].known?"worked":"failed");
         const b=add(answer,"div","","clItem");
         if(ix>=0){
           const old=study.probes[ix][1];
           if(new Set(old).size===1)add(b,"strong","All four earlier methods · "+describe(old[0]));
           else old.forEach((v,i)=>add(b,"small",["Greedy","Search","Selector","Ensemble"][i]+" · "+describe(v)))
         }else add(b,"small","No stored comparison here.");
         add(b,"p","Rule using ranks · "+describe(prediction));
         const d=fold(b,"See the rule and its limits");
         const tree=model.predict(x.map(String)).examples[0].tree;
         const rank=i=>study.train.x.filter(v=>v[i]<x[i]).length;
         add(d,"p","Count the training examples with a smaller start ("+rank(0)+") and subtract the count with a smaller loss ("+rank(2)+"). At "+tree[1]+" or below choose 7, otherwise 0. The rule fits 21 of 24. A cutoff dispute or an out-of-range value can leave it undecided.");
         add(d,"p","The four methods and rank rule could only repeat one amount. The schedule above has more freedom and uses the simulator directly.")
       }
       const rows=fold(answer,"Check each day and see what failed");
       const log=(el,r)=>{
         add(el,"b",join(r.order)+(r[k]?" · passes":" · fails"));
         for(const t of r.trials)if(robust||t.day===4){
           const bad=t.trace.findIndex(v=>v<13||v>56);
           add(el,"small","Rain day "+t.day+" · "+fmt(t.trace)+(bad<0?" ✓":" · fails day "+(bad+1)))
         }
       };
       if(z.best)log(add(rows,"div","","clLine"),z.best);
       for(const r of z.fixed)if(r!==z.best)log(add(rows,"div","","clLine"),r);
       const inspect=fold(answer,"Inspect any of the 243 plans");
       const choose=add(inspect,"select");choose.setAttribute("aria-label","Daily amounts");
       z.rows.forEach((r,i)=>choose.add(new Option(fmt(r.order)+(r[k]?" ✓":" ×"),String(i))));
       const trace=add(inspect,"div","","clItem");
       choose.onchange=()=>{trace.replaceChildren();log(trace,z.rows[Number(choose.value)])};
       choose.value=String(z.rows.indexOf(z.best||z.rows[0]));choose.onchange()
     }catch(e){add(answer,"p",e.message,"brBad")}
   }
   scenario.onchange=()=>{
     const n=Number(scenario.value);if(n<0){fields[0].focus();return}
     fields.forEach((f,i)=>f.value=String(study.probes[n][0][i]));
     timing.value=n===90?"all":"known";update()
   };
   scenario.onchange();
   const census=fold(page,"Compare every starting situation");
   add(census,"p","All integer inputs in these ranges count equally. Compare the three constant plans with the larger set of 243, including those same three.");
   const run=btn(census,"Count all situations",()=>{
     const z=c.census();run.remove();
     add(census,"strong",num(z.total)+" combinations checked");
     for(const [label,a,b] of [["Day 4",z.fixed,z.variable],["Any day",z.robustFixed,z.robustVariable]])
       add(census,"p",label+" · "+num(a)+" fixed wins → "+num(b)+" with changes allowed. "+num(b-a)+" additional combinations.")
   });
   facts(page,study);
   add(page,"small","Selected examples from earlier toy problem S063 after seeing its results. Unknown timing and changing amounts are new puzzle rules. These checks do not establish real-world performance.");
   btn(page,"Try my own observations",()=>$("psBranch").click())
 }
 window.RuleView=Object.freeze({compare,demo})
})();
