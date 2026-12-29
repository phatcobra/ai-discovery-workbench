// Read the pinned replay. The controls change only the display.
;(()=>{
 "use strict";
 const g=window.GridReplay,by=k=>document.getElementById("gc"+k),put=(k,v)=>by(k).textContent=v;
 const best=g.baselines.find(b=>b.id===g.best),prior=g.baselines.find(b=>b.id===g.incumbent);
 const rate=x=>(x/(6*g.scored)).toFixed(2),pct=b=>(100*(1-g.sum/b.sum)).toFixed(2)+"%";
 const missed=r=>r.base.every(a=>r.cost[a]>Math.min(...r.cost));
 const spoiled=r=>r.base.every(a=>r.cost[a]<r.cost[r.action]);
 const add=(parent,tag,text,cls="")=>{
   const el=document.createElement(tag);el.className=cls;el.textContent=text;parent.append(el);return el
 };
 put("Verdict",g.practical?"The new rule passed":"Keep the 28-day rule");
 put("Margin","The new rule picked the cleaner time on "+g.correct+" of "+g.scored+
   " days. Its average was "+pct(best)+" lower than the best conventional result. We required at least 1%.");
 put("Solo",g.allMissWin+" / "+g.rows.filter(missed).length);
 put("Wrong",g.allRightLoss);
 const ranks=[{id:"New rule",sum:g.sum},...g.baselines].sort((a,b)=>a.sum-b.sum);
 for(const b of ranks){
   const line=add(by("Ranks"),"div","","gcLine");
   add(line,"span",b.id==="Best fixed slot"?"Always noon":b.id);
   add(line,"b",rate(b.sum));
   const bar=add(by("Ranks"),"div","","gcTrack");
   add(bar,"span","",b.id==="New rule"?"gcFocus":"").style.width=(100*b.sum/ranks.at(-1).sum)+"%";
 }
 put("Floor","Always 2 am averaged "+rate(g.fixed[0].sum)+". Knowing the cleaner slot in advance would give "+rate(g.hindsight)+".");
 const rival=by("Rival"),filter=by("Filter"),date=by("Date");
 g.baselines.forEach((b,i)=>rival.add(new Option(b.id,String(i))));
 rival.value=String(g.baselines.indexOf(best));
 const slot=["2 am","noon"];
 function display(){
   const r=g.rows.find(x=>x.date===date.value);
   by("Day").hidden=!r;by("Empty").hidden=!!r;date.disabled=!r;
   if(!r)return;
   const a=r.action,b=r.base[+rival.value],count=r.base.filter(x=>x===a).length;
   const delta=(r.cost[b]-r.cost[a])/6,ok=r.cost[a]===Math.min(...r.cost);
   put("Night",(r.cost[0]/6).toFixed(2));put("Noon",(r.cost[1]/6).toFixed(2));
   by("Choice").className=ok?"gcPlus":"gcDelta";
   put("Choice","New rule picked "+slot[a]+(ok?" · Correct":" · Missed"));
   put("Contrast",g.baselines[+rival.value].id+" picked "+slot[b]+". "+
     (delta===0?"Both scored the same.":"The new rule was "+Math.abs(delta).toFixed(2)+" gCO₂/kWh "+(delta>0?"lower.":"higher.")));
   put("Votes",count+" of 7 conventional methods agreed with the new rule. Votes for 2 am and noon were "+
     r.votes[0]+" and "+r.votes[1]+". "+(12-r.votes[0]-r.votes[1])+" abstained."+
     (r.fallback?" Too few agreed, so the rule used the linear forecast.":""))
 }
 function refresh(){
   const i=+rival.value,b=g.baselines[i],keep=filter.value||"miss";
   put("Pairing",b.wins+" wins · "+b.losses+" losses · "+b.ties+" ties");
   put("Counts","New rule vs "+b.id+". The new rule got "+g.correct+" days right and this method got "+b.correct+" right.");
   const filters=[
     ["miss","All seven missed",missed],
     ["only","Only the new rule missed",spoiled],
     ["save","Only the new rule was right",r=>missed(r)&&!r.cost.some(v=>v<r.cost[r.action])],
     ["win","New rule beat comparison",r=>r.cost[r.action]<r.cost[r.base[i]]],
     ["loss","Comparison beat new rule",r=>r.cost[r.action]>r.cost[r.base[i]]],
     ["fallback","Used the linear fallback",r=>r.fallback],
     ["all","All dates",()=>true]
   ];
   filter.replaceChildren();date.replaceChildren();
   for(const [key,text,test] of filters){
     const matches=g.rows.filter(test);
     filter.add(new Option(text+" ("+matches.length+")",key));
     if(key===keep)for(const r of matches)date.add(new Option(r.date,r.date))
   }
   filter.value=keep;display()
 }
 rival.onchange=filter.onchange=refresh;date.onchange=display;refresh();
 put("Standard","The 28-day rule chooses the cleaner slot over the past four weeks. It won among conventional methods in 2024. The new rule beat it by "+pct(prior)+" in 2025, but won only two quarters. We required three.");
 for(const [i,q] of g.quarters.entries()){
   const line=add(by("Quarters"),"div","","gcLine"),delta=(q.base-q.sum)/(6*q.n);
   add(line,"span",["Jan – Mar","Apr – Jun","Jul – Sep","Oct – Dec"][i]);
   add(line,"b",Math.abs(delta).toFixed(2)+" gCO₂/kWh "+(delta>0?"lower":"higher"),delta>0?"gcPlus":"gcDelta")
 }
 put("Interval","The 95% interval for the improvement over the 28-day rule spans "+g.ci[0].toFixed(2)+" to +"+g.ci[1].toFixed(2)+" gCO₂/kWh. It includes zero. We resampled weeks 4,000 times to check how much the result depended on the particular days tested.");
 put("Similar","The new rule and linear forecast chose the same time on "+best.ties+" days. Their daily errors moved together. The largest absolute error correlation was "+g.diversity.max.toFixed(3)+", above our 0.20 limit for counting a different behavior.");
 put("Search","The faster verifier fitted "+g.selection.n+" candidates on "+g.train+" days in 2023. All "+g.selection.distinct+" produced different schedules in 2024. We locked the best candidate ("+g.winner+") and the best conventional method before scoring 2025. Only that candidate advanced.");
 put("Fallback","Each of 12 groups of training days gave a vote or abstained. The rule needed at least three votes and two-thirds agreement. Otherwise it used the linear forecast. This happened on "+g.fallback+" days.");
 put("Omit","Days with incomplete outcomes or insufficient history were excluded. We used "+g.train+"/365 in 2023, "+g.selection.scored+"/366 in 2024 and "+g.scored+"/365 in 2025.");
 by("Export").onclick=()=>{
   const units={source:"NESO Carbon Intensity API, GB, CC BY 4.0",slotUTC:["02:00","12:00"],
     cost:"Each entry sums six half hours. Divide by 6 for gCO2/kWh.",action:"0 overnight, 1 noon. Base actions follow baselines in order."};
   const url=URL.createObjectURL(new Blob([JSON.stringify({units,...g},null,2)],{type:"application/json"}));
   const a=add(document.body,"a","");a.href=url;a.download="grid-decisions-2025.json";a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(url),30000)
 };
})();
