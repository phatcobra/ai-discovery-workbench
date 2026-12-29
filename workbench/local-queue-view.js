;(()=>{
"use strict";
const Q=window.LocalQueue,$=id=>document.getElementById("lq"+id);
const set=(id,value)=>$(id).textContent=value;
const clear=id=>{const x=$(id);x.replaceChildren();return x};
const add=(p,tag,t="",c="")=>{const node=document.createElement(tag);node.textContent=t;node.className=c;p.append(node);return node};
const menu=document.getElementById("localQueue");
const yes=v=>v?"Yes":"No", spread=s=>[...s].join(" ");
const nlong=a=>a.split("L").length-1;
let result=null,ready=false;
const team=x=>x==="A"?"1":"2";
function trade(){
 if(!result)return;
 const box=clear("Choice"),raw=$("Budget").value.trim();
 try{
   const choice=Q.limit(result,/^\d+$/.test(raw)?Number(raw):NaN);
   result.choice=choice;
   add(box,"strong",({shortest:"Keep shortest first",team:"Use the team order",other:"Use another order"})[choice.use]+" · "+choice.last+"s last start");
   add(box,"p",choice.total+"s combined wait. Limit "+choice.ceiling+"s.");
   add(box,"div",spread(choice.code),"lqOrder");
   if(result.proposed)add(box,"p",choice.tied?"Your suggestion also meets both best times.":result.proposed.total>choice.ceiling?"Your order exceeds this limit.":"Your order fits, but another does better on the chosen measures.")
 }catch(e){delete result.choice;add(box,"p",e.message)}
}
function draw(record){
 const {c,plan:p,selected:r,fifo,shortest,reserved,proposed,earlier,optimum,all}=record;
 const n=c.world.length,m=n/2,t=window.LocalQueueTable[p.band];
 set("Given",n+" jobs · "+(n-nlong(c.world))+" short at "+c.short+"s and "+nlong(c.world)+" long at "+c.long+"s.");
 set("Last",optimum+"s");set("Sort",shortest.last+"s");
 set("Cost","Combined wait · "+r.total+"s with the team plan and "+shortest.total+"s with shortest first.");
 const options=clear("Options");
 add(options,"p","Checked "+record.choices.tested+" service patterns. These choices give the best trade-offs.");
 for(const v of record.choices.options){
   const line=add(options,"div","","lqRow");
   add(line,"b",v.last+"s last start · "+v.total+"s combined");
   add(line,"small",spread(v.code))
 }
 trade();
 set("Best",(shortest.last===optimum?"Shortest first also reaches the minimum.":"The last person starts "+(shortest.last-optimum)+"s earlier than with shortest first.")+
   " "+all.optimalPatterns+" of "+all.matching+" service patterns with these counts reach the minimum.");
 set("Code",spread(r.code));
 const chart=clear("Chart");
 const duration=Math.max(...r.rows.map(v=>v.end));
 for(const k of [1,2]){
   const rows=r.rows.filter(x=>x.counter===k);
   add(chart,"small","Counter "+k+" · "+rows.map(x=>x.id+" at "+x.start+"s").join(", "));
   const line=add(chart,"div","","lqLine");
   for(const x of rows){
     const v=add(line,"span",x.id,x.kind==="L"?"long":"");
     v.style.width=100*(x.end-x.start)/duration+"%";v.title=x.id+" · "+x.start+" to "+x.end+" seconds"
   }
 }
 add(chart,"small","Green · short. Blue · long. Each bar shows the time in service.");
 set("Mine",proposed?("Your order "+proposed.code+" starts the last job at "+proposed.last+"s. "+
    (proposed.last===optimum?"It reaches the same minimum.": "That is "+(proposed.last-optimum)+"s later.")):
   "One line takes "+fifo.last+"s to start everyone. Best of the seven earlier rules takes "+earlier.last+"s. Saving the two longest for last and starting the rest longest first takes "+reserved.last+"s.");
 const explain=clear("Explain");
 add(explain,"small","Both teams answer at once and share the answers. Each uses only its own labels and the public replies. The order is fixed before the first job begins.");
 for(const side of ["A","B"]){
   const first=side==="A";
   const rule={"0001111":"at least three","0011110":"two to five"}[t[side]]||"at least two";
   const jobs=first?c.world.slice(0,m):c.world.slice(m);
   add(explain,"p","Team "+team(side)+" · "+jobs+". Are there "+rule+" long jobs? "+yes(first?p.left:p.right)+".")
 }
 if(p.ask)add(explain,"p","Both said no. Ask Team "+team(p.ask)+" one more question. Is there exactly one long job? "+yes(p.extra)+".");
 else add(explain,"p","No further question needed.");
 add(explain,"b","Prepare these local orders");
 add(explain,"p","Team 1 · "+spread(p.a.code)+" ("+p.a.classes+")");
 add(explain,"p","Team 2 · "+spread(p.b.code)+" ("+p.b.classes+")");
 add(explain,"p","Call the next person from these teams in order. "+[...p.path].map(team).join(" "));
 const look=add(explain,"details");add(look,"summary","Show the rule for every possible reply");
 for(const [key,branch] of Object.entries(t.plans)){
   for(const k of branch.ask?["0","1"]:["main"]){
     const d=branch[k],row=add(look,"div","","lqRow");
     add(row,"b",yes(+key[0])+" / "+yes(+key[1])+(branch.ask?" / exactly one in Team 1? "+yes(+k):""));
     add(row,"small","Call "+[...d.path].map(team).join(""));
     for(const q of ["A","B"])add(row,"small","Team "+team(q)+" by long count · "+Object.entries(d[q]).map(([k,s])=>k+" → "+s).join(", "))
   }
 }
 const who=clear("Who");
 add(who,"p","Total wait across everyone · "+r.total+"s for this plan and "+fifo.total+"s for one line.");
 for(const v of fifo.rows){
   const x=r.rows.find(z=>z.id===v.id);
   add(who,"small",v.id+" · "+v.start+"s → "+x.start+"s · "+(v.start===x.start?"unchanged":Math.abs(v.start-x.start)+"s "+(v.start>x.start?"earlier":"later")))
 }
 const box=clear("All");
 add(box,"p","How often did each method reach the lowest possible last start? Each S/L arrangement counts once. Actual frequencies are unknown.");
 for(const [key,title] of Object.entries({plan:"Team plan",localSorted:"Shortest first within each team",reserved:"Longest first with two held back",shortest:"Shortest first overall",longest:"Longest first overall",fifo:"One line"})){
   add(box,"small",title+" · "+all.wins[key]+" / "+all.worlds);
   add(add(box,"div","","lqBar"),"div").style.width=100*all.wins[key]/all.worlds+"%"
 }
 add(box,"small","The local shortest-first comparison gets the same reports and its best fixed calling order per reply pattern at these times. Overall sorting requires all job classes.");
 add(box,"p",all.extra+" of "+all.worlds+" arrangements use a third answer.");
 if(n===12)add(box,"p","At 3s and 7s, Team 2 groups six long jobs with zero and one. This reduces extra questions from 3,249 to 56 if each arrangement occurs once.");
 if(t.stats.common.length)add(box,"small",t.stats.common.length+" of "+t.stats.commonTested+" shared yes/no rules based on the number of long jobs always reach the minimum for this timing range. Reversing the two answers counts as the same rule.");
 add(box,"small","These counts cannot tell us whether anyone has previously thought of a rule or how often an AI would propose it.");
 $("Result").hidden=false
}
function reset(){
 $("Error").hidden=$("Result").hidden=true;result=null
}
function run(){
 reset();
 const value=k=>$(k).value.replace(/\s+/g,"").toUpperCase();
 const sec=k=>/^\d{1,4}$/.test($(k).value.trim())?Number($(k).value):NaN;
 try{
   const r=Q.analyze({world:value("World"),short:sec("S"),long:sec("L"),proposed:value("Idea")});
   result={version:1,...r,all:Q.sweep(r.c)};draw(result);
   $("Edit").open=false
 }catch(e){$("Error").hidden=false;set("Error",e.message);$("Edit").open=true}
}
function load(extra=false){
 ready=true;$("World").value=extra?"SSSSSL LLLLLL":"SSSSSS SLLLLL";
 $("S").value="3";$("L").value="7";$("Idea").value="";$("Budget").value="3";$("Trade").open=false;
 $("Reports").open=extra;run()
}
$("Run").onclick=()=>{run();if(result)$("Result").scrollIntoView({block:"start"})};
$("Budget").oninput=trade;
$("Demo").onclick=()=>load(false);$("Extra").onclick=()=>{load(true);$("Reports").scrollIntoView({block:"center"})};
$("Save").onclick=()=>{
 if(!result)return;
 const a=document.createElement("a");
 a.href=URL.createObjectURL(new Blob([JSON.stringify(result)],{type:"application/json"}));
 a.download="two-team-queue.json";document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
};
for(const key of ["World","S","L","Idea"])$(key).oninput=reset;
menu.ontoggle=()=>{if(menu.open&&!ready)load()};
})();
