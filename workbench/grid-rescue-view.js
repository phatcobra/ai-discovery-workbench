// Only previously recorded decisions enter the view. Observations explain outcomes after scoring.
;(()=>{
 "use strict";
 const data=window.GridRescue,{result:r,diagnosis:d,observed}=data,primary=r.strategies[0];
 const by=id=>document.getElementById("gx"+id),put=(id,t)=>by(id).textContent=t;
 const add=(parent,tag,txt,cls="")=>{
   const el=document.createElement(tag);el.textContent=txt;el.className=cls;parent.append(el);return el
 };
 const pair=(id,key,value,cls="")=>{
   const row=add(by(id),"div","","gxLine "+cls);add(row,"span",key);add(row,"b",value)
 };
 const signed=(n,k=3)=>(n>0?"+":"")+n.toFixed(k),mean=n=>n/(6*r.n);
 const unanimous=r.rows.filter(q=>q.base.every(v=>v===1));
 const wrong=q=>q.cost[0]<q.cost[1],right=q=>q.cost[0]>q.cost[1];
 const names=["Fuel mix","Similar days","Decision trees","Evening trend","Combined"];
 const how=[
   "Switch if wind supplied at least 25% and gas at most 20% from 10 pm to midnight, and solar supplied at most 18% at the previous noon slot.",
   "Find six similar days in 2024 using past wind, solar and gas shares. Switch when the weighted overnight advantage exceeds 8 gCO₂/kWh.",
   "Three groups of 2024 examples vote using prior solar, gas and the evening trend. Switch if at least one votes for 2 am and none votes for noon.",
   "Compare a projected overnight value with a blend of the last noon and the last week of noons. Switch above an 8 gCO₂/kWh advantage.",
   "Switch if either the fuel mix or similar days rule warns. This can catch more misses and create more false alarms."
 ];
 put("Good",primary.caught+" / "+r.misses);put("Bad",primary.harmed);
 put("Headline","The seven agreed on "+r.unanimous+" of "+r.n+" days. The fuel rule raised average intensity by "+
   Math.abs(mean(primary.delta)).toFixed(3)+" gCO₂/kWh. No rule passed the reliability test.");
 put("Past","Compared with the previous week, noon was dirtier on "+d.errors.highNoon+" days and overnight was cleaner on "+
   d.errors.lowNight+". Both happened on "+d.errors.both+".");
 for(const [name,v] of [["Misses",d.errors],["Correct",d.right]])
   pair("Wind",name+" ("+v.mixN+" days)",signed(v.shareShift[0],1)+" pts");
 put("Gas","On those misses, gas rose by "+d.errors.shareShift[2].toFixed(1)+" points on average. On correct days it fell by "+
    Math.abs(d.right.shareShift[2]).toFixed(1)+". One miss lacked complete generation data.");
 const windFalls=f=>unanimous.filter(q=>f(q)&&observed[q.date]?.[0]<0).length;
 put("Repeat","In 2026 wind’s share fell on "+windFalls(wrong)+" of "+r.misses+" misses, and also on "+
    windFalls(right)+" of "+unanimous.filter(right).length+" correct days. A decline alone is a poor warning.");
 const rule=by("Rule"),filter=by("Filter"),date=by("Date");
 const max=Math.max(...r.strategies.map(v=>v.caught+v.harmed));
 r.strategies.forEach((s,i)=>{
   rule.add(new Option(names[i],String(i)));
   pair("Chart",names[i]+(i===0?" · primary":""),s.caught+" / "+s.harmed);
   const bar=add(by("Chart"),"div","","gxBar");
   for(const n of [s.caught,s.harmed])add(bar,"span","").style.width=(100*n/max)+"%"
 });
 const sched=[...r.controls,r.old,r.reference,...r.strategies].sort((a,b)=>a.sum-b.sum);
 const labels=new Map(r.strategies.map((s,i)=>[s.id,names[i]]));
 labels.set(r.old.id,"Original C009");labels.set(r.reference.id,"Warnings off");
 for(const m of sched)pair("Schedules",labels.get(m.id)||m.id,mean(m.sum).toFixed(3),m.id===primary.id?"gxMark":"");
 function showDay(){
   const i=+rule.value,historical=filter.value==="dev",isEmpty=!date.value;
   by("Example").hidden=isEmpty;by("None").hidden=!isEmpty;date.disabled=isEmpty;
   if(isEmpty)return;
   const q=(historical?d.missed:unanimous).find(v=>v.date===date.value);
   const [night,noon]=historical?[q.night,q.noon]:q.cost.map(v=>v/6);
   const change=q.actions[i]===0;
   put("AM",night.toFixed(2));put("PM",noon.toFixed(2));
   const label=night===noon?"Equal":change?(night<noon?"Caught":"False alarm"):(night<noon?"Missed":"Correct");
   put("Outcome",label+" · "+names[i]+" chose "+(change?"2 am":"noon"));
   by("Outcome").className=["Missed","False alarm"].includes(label)?"gxLoss":"gxInk";
   let reason="All seven chose noon. ";
   if(historical)reason+="This example helped design the warnings.";
   else{
     const w=q.warnings[i];
     if(w===null)reason+="Missing inputs. No switch.";
     else if(i===0)reason+="Earlier readings showed "+w[0].toFixed(1)+"% wind, "+w[1].toFixed(1)+"% gas and "+w[2].toFixed(1)+"% solar.";
     else if(i===2)reason+=w[0]+" groups voted for 2 am and "+w[1]+" for noon. The rest abstained.";
     else if(i===4)reason+="Fuel warning "+(w[0]?"on":"off")+" · Similar days warning "+(w[1]?"on":"off")+".";
     else reason+="Estimated overnight advantage of "+signed(w,2)+" gCO₂/kWh."
   }
   put("Why",reason);
   const shift=historical?(q.shares.includes(null)?null:q.shares[1].map((v,k)=>v-q.shares[0][k])):observed[q.date];
   put("Observed",shift?"After the decision, wind changed by "+signed(shift[0],1)+" points, solar by "+
     signed(shift[1],1)+" and gas by "+signed(shift[2],1)+" from overnight to noon.":"Incomplete fuel readings for these slots.")
 }
 function populate(){
   const i=+rule.value,s=r.strategies[i],dev=data.development[i];
   put("Status",s.id+" · "+(s.id===data.primary?"Primary rule":"Exploratory comparison"));
   put("How",how[i]);by("Stats").replaceChildren();
   pair("Stats","2025 · development",dev.caught+" caught, "+dev.harmed+" harmed");
   pair("Stats","2026 · fresh test",s.caught+" caught, "+s.harmed+" harmed");
   pair("Stats","Mean benefit",signed(mean(s.delta))+" gCO₂/kWh");
   pair("Stats","Without best catch",signed(mean(s.score))+" gCO₂/kWh");
   put("CI","Positive means cleaner than warnings off. The 95% interval for the mean benefit was "+signed(s.ci[0])+" to "+
     signed(s.ci[1])+" gCO₂/kWh. It includes zero.");
   put("Which",names[i]+" · All seven picked noon on these dates.");
   const key=filter.value||"miss";
   const groups=[
     ["miss","All seven missed",unanimous.filter(wrong)],
     ["catch","Caught by this rule",unanimous.filter(q=>wrong(q)&&!q.actions[i])],
     ["harm","False alarms",unanimous.filter(q=>right(q)&&!q.actions[i])],
     ["left","Still missed",unanimous.filter(q=>wrong(q)&&q.actions[i])],
     ["all","All unanimous votes",unanimous],
     ["dev","2025 · Original misses",d.missed]
   ];
   filter.replaceChildren();date.replaceChildren();
   for(const [id,text,rows] of groups){
     filter.add(new Option(text+" ("+rows.length+")",id));
     if(key===id)for(const row of rows)date.add(new Option(row.date,row.date))
   }
   filter.value=key;showDay()
 }
 rule.onchange=filter.onchange=populate;date.onchange=showDay;populate();
 put("Gate","We required at least 240 dates, five shared misses and two catches. Gains had to survive removing the biggest catch and have a positive lower bound when resampling seven-day blocks 4,000 times. No warning cleared those checks. None beat the best conventional schedule.");
 put("Lock","Frozen study · SHA-256 "+data.lock);
 by("Export").onclick=()=>{
   const units={source:"NESO Carbon Intensity API, CC BY 4.0, Great Britain",slotUTC:["02:00","12:00"],
    cost:"Divide each sum by 6 for gCO2/kWh. New actions follow frozen order, 0 for 02:00, 1 for noon.",
    observed:"Changes in wind, solar and gas shares in percentage points. Explanatory only."};
   const url=URL.createObjectURL(new Blob([JSON.stringify({units,...data},null,2)],{type:"application/json"}));
   const node=add(document.body,"a","");node.href=url;node.download="grid-warnings.json";node.click();node.remove();
   setTimeout(()=>URL.revokeObjectURL(url),30000)
 };
})();
