;(()=>{
"use strict";
const el=k=>document.getElementById("po"+k),empty=k=>{const p=el(k);p.replaceChildren();return p};
const data=window.PossibleData,S=window.StationOrders,P=window.PossibleCase;
const abc="ABCDEFGH",colors=["#12695e","#92442c","#364984","#72548b","#826415","#2e697c","#735249","#4d6924"];
function put(p,tag,text="",cls=""){
 const x=document.createElement(tag);x.textContent=text;if(cls)x.className=cls;p.append(x);return x
}
function save(doc,file){
 const url=URL.createObjectURL(new Blob([JSON.stringify(doc)],{type:"application/json"}));
 const a=put(document.body,"a");a.download=file+".json";a.href=url;a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000)
}
function open(on){el("Main").hidden=!on;el("Prior").hidden=on;window.scrollTo(0,0)}
function tab(v){for(const k of ["Jobs","Facts"]){el(k).hidden=k!==v;el(k+"Tab").setAttribute("aria-pressed",String(k===v))}}
el("Back").onclick=()=>open(false);el("Open").onclick=()=>open(true);
el("JobsTab").onclick=()=>tab("Jobs");el("FactsTab").onclick=()=>tab("Facts");tab("Jobs");
for(const t of data.study.unanimous)put(el("Reversals"),"div","Station "+t.m+" · All 22 put "+t.a+" before "+t.b+". The full search also found "+(data.study.counts[1]-t.yes)+" with "+t.b+" first.","poEntry");
let trial=null,visible=[],fact=null;
function reset(){
 trial=null;visible=[];el("Results").hidden=true;empty("Error")
}
function loadJobs(jobs,h){
 reset();el("Rows").value=jobs.map(row=>row.map(z=>z.join(":")).join(" ")).join("\n");el("End").value=h
}
loadJobs(data.jobs,55);
el("Rows").oninput=el("End").oninput=reset;
el("Small").onclick=()=>loadJobs([[[0,3],[1,2]],[[1,3],[0,2]]],10);
function parseJobs(){
 return el("Rows").value.split(/\r?\n/).map(row=>row.trim()).filter(Boolean).map((row,i)=>row.split(/\s+/).map(item=>{
  if(!/^\d+:\d+$/.test(item))throw Error("Check line "+(i+1)+". Use a station and duration like 0:3.");
  return item.split(":").map(Number)
 }))
}
function number(k,min){
 const s=el(k).value;
 if(!/^\d+$/.test(s)||Number(s)<min||Number(s)>100000)throw Error("Use a whole number from "+min+" to 100,000.");
 return Number(s)
}
function compare(){
 const p=empty("PairResult");if(!visible.length){put(p,"p","No feasible orders under this delay.");return}
 const i=Number(el("Compare").value),t=trial.pairs[i],yes=visible.filter(r=>r.bits[i]==="1").length;
 put(p,"b",yes&&yes<visible.length?"Either can go first.":(yes?t.a:t.b)+" has to go first here.");
 put(p,"p",yes+" put "+t.a+" first. "+(visible.length-yes)+" put "+t.b+" first.");
 for(const v of ["1","0"]){
   const k=visible.findIndex(r=>r.bits[i]===v);
   if(k!==-1)put(p,"button","See "+(v==="1"?t.a:t.b)+" first").onclick=()=>{
     el("Choice").value=k;chart();el("Chart").scrollIntoView({block:"start"})
   }
 }
}
function chart(){
 const p=empty("Chart"),list=empty("Table"),r=visible[Number(el("Choice").value)];
 if(!r)return;
 const {steps,h}=trial,chosen=Number(el("Late").value);
 put(p,"h3","Station timeline");
 const one=trial.first[chosen],op=steps[one];
 put(p,"p","Job "+op.name+" starts at station "+op.m+" from "+r.latest[one]+" to "+(r.latest[one]+op.d)+".");
 put(p,"small","Rows are stations. Each color is a job. The outline marks its first step. Gray means idle.");
 const stations=[...new Set(steps.map(s=>s.m))].sort((a,b)=>a-b);
 for(const m of stations){
   const z=put(p,"div","","poBar"),ops=steps.filter(t=>t.m===m).sort((a,b)=>r.latest[a.id-1]-r.latest[b.id-1]);
   put(z,"b",String(m));const bar=put(z,"div","","poTrack");
   bar.setAttribute("aria-label","Station "+m);
   const time=[];
   for(const t of ops){
     const start=r.latest[t.id-1],end=start+t.d;
     time.push(t.name+" "+start+"–"+end);
     const name=100*t.d/h>5?t.name:"",piece=put(bar,"span",name);
     piece.style.left=100*start/h+"%";piece.style.width=100*t.d/h+"%";piece.style.background=colors[t.j];
     if(t.id===one+1){piece.style.zIndex="2";piece.style.outline="2px solid #161514";piece.style.boxShadow="inset 0 0 0 1px white"}
     piece.title="Job "+t.name+", "+start+" to "+end;piece.setAttribute("aria-label",piece.title)
   }
   put(list,"div","Station "+m+" · "+time.join(", "),"poEntry")
 }
 const z=put(p,"div","","poBar");put(z,"span");
 const axis=put(z,"div","","poScale");put(axis,"span","0");put(axis,"span","Time");put(axis,"span",String(h));
 put(p,"p","Latest job starts in this order · "+trial.first.map((i,j)=>abc[j]+" at "+r.latest[i]).join(", ")+".");
 put(p,"small","Earliest finish with every job ready at zero · "+r.finish+".")
}
function refresh(){
 if(!trial)return;
 const p=empty("Count"),menu=empty("Choice"),job=Number(el("Late").value);
 el("Display").hidden=true;el("Pair").hidden=true;el("Export").hidden=true;visible=[];
 let at;
 try{at=number("Time",0)}catch(e){put(p,"p",e.message,"bdFlag");return}
 const k=trial.first[job],name=abc[job],late=r=>r.latest[k],max=Math.max(...trial.orders.map(late));
 visible=trial.orders.filter(r=>late(r)>=at).sort((a,b)=>late(b)-late(a)||a.finish-b.finish);
 const call=put(p,"div","",visible.length?"bdResult":"bdFlag");
 put(call,"strong","Feasible · "+visible.length+" of "+trial.orders.length,"poBig");
 put(call,"p","Job "+name+" can start as late as "+max+". Other jobs are available at time 0.");
 if(trial.demo){
   const old=data.study.ordinary.active;
   const n=visible.filter(r=>old.includes(r.signature)).length;
   put(call,"small",n+" of the "+old.length+" original active orders still work.");
   if(!job&&at<28){
     const n=data.study.arrival[at].replanned;
     put(call,"small","Planning again with this delay known gives "+n+" active "+(n===1?"order.":"orders."))
   }
 }
 trial.delay={job:name,ready:at};
 el("Export").hidden=false;if(!visible.length)return;
 visible.forEach((r,i)=>put(menu,"option","Order "+(i+1)+" · "+name+" by "+late(r)).value=i);
 el("Display").hidden=false;el("Pair").hidden=false;compare();chart()
}
function run(at){
 reset();
 try{
   const jobs=parseJobs(),h=number("End",1),pack=S.enumerate(jobs,h,{budget:5500,cap:1000});
   if(pack.status.cut)throw Error("This exceeds the phone search limit. Try a tighter deadline or fewer tasks. No partial ranking is shown.");
   const n=pack.orders.length,first=jobs.map((_,i)=>pack.steps.findIndex(t=>t.j===i));
   const p=empty("Summary"),menu=empty("Late"),comp=empty("Compare");
   trial={...pack,jobs,h,first,demo:h===55&&JSON.stringify(jobs)===JSON.stringify(data.jobs)};
   el("Results").hidden=false;el("Explorer").hidden=!n;
   if(!n){put(p,"p","No order meets the deadline of "+h+".","bdFlag");el("Results").scrollIntoView();return}
   put(p,"h3",n+" possible "+(n===1?"order":"orders")+" by time "+h);
   jobs.forEach((_,i)=>put(menu,"option","Job "+abc[i]).value=i);
   pack.pairs.forEach((v,i)=>put(comp,"option","Station "+v.m+" · "+v.a+" or "+v.b).value=i);
   if(trial.demo)comp.value=30;
   el("Time").value=at;refresh();el("Results").scrollIntoView({block:"start"})
 }catch(e){reset();el("Error").textContent=e.message}
}
el("Demo").onclick=()=>{loadJobs(data.jobs,55);el("Custom").open=false;run(26)};
el("Solve").onclick=()=>run(0);el("Compare").onchange=compare;el("Time").oninput=refresh;
el("Choice").onchange=chart;el("Late").onchange=refresh;
el("Export").onclick=()=>{if(trial)save({version:"orders-1",...trial,selected:visible[Number(el("Choice").value)]?.signature||null},"station-orders")};

function clearFact(){empty("Err");empty("Reading");fact=null;el("Save").hidden=true}
const examples=el("Example"),topics=["Last stop","Who lent it?","Which is heavier?","Copies printed","Opening time","Final room","Every scarf?","Who said it?"];
const labels=data.queries.map(q=>q.lines[0].split(" ")[0]);
const topic={last_pond:0,loan_mira_owen_tripod:1,weight_black_suitcase:2,produced_copy:3,actual_open_bakery:4,final_chess:5,striped_scarf:6,said_jo_lantern_blue:7};
put(examples,"option","Write my own").value="custom";
data.reading.rows.forEach(({i,j},k)=>put(examples,"option",(k+1)+" · "+topics[topic[labels[j]]]).value=k);
function loadStory(){
 clearFact();
 const row=data.reading.rows[examples.value],p=empty("Story");
 if(!row){
   el("Edit").open=true;el("Lines").value="";el("Query").value="";return
 }
 const note=data.notes[row.i],q=data.queries[row.j],question=q.lines[0],extra=P.assumptions(note.lines,question);
 put(p,"b",q.text);put(p,"p",note.text);
 const explain=put(p,"details");put(explain,"summary","How was this translated?");
 put(explain,"p",note.assumptions+" "+q.assumptions);
 put(explain,"small","These are prepared translations. Event flags use 1 for yes and 0 for no. Clocks count minutes after midnight. Weights use grams.");
 put(explain,"p","From the note");put(explain,"div",note.lines.join("\n"),"poMono");
 if(extra.length){put(explain,"p","Additional assumptions");put(explain,"div",extra.join("\n"),"poMono")}
 el("Lines").value=note.lines.concat(extra).join("\n");el("Query").value=question;el("Edit").open=false
}
function makeOwn(){clearFact();examples.value="custom";empty("Story");el("Edit").open=true}
function illustration(model,lines,query,positive){
 if(!model||examples.value==="custom"||!Object.keys(model).every(k=>k.startsWith("weight_")))return model;
 // Scale and translate the relative weights only if substitution still validates every line.
 const nicer=Object.fromEntries(Object.entries(model).map(([k,v])=>[k,1000+500*v]));
 const fits=lines.every(s=>s.split("|").some(t=>P.holds(P.parse(t),nicer)));
 return fits&&P.holds(P.parse(query),nicer)===positive?nicer:model
}
function checkClaim(flip){
 clearFact();
 try{
   const lines=el("Lines").value.split(/\r?\n/u).map(s=>s.trim()).filter(Boolean);
   if(flip){el("Query").value=P.reverse(el("Query").value);makeOwn()}
   const q=el("Query").value.trim(),result=P.examine(lines,q),p=el("Reading");
   const illustrations={yes:illustration(result.yes,lines,q,true),no:illustration(result.no,lines,q,false)};
   fact={version:"possible-1",lines,question:q,result,illustrations};
   const answer={yes:"Yes. The opposite cannot fit.",no:"No. The claim cannot fit.",open:"Open. Both answers fit.",conflict:"Conflict. Neither answer fits."};
   const card=put(p,"div","",result.verdict==="conflict"?"bdFlag":"bdResult");
   put(card,"strong",answer[result.verdict]);put(card,"p",q,"poMono");
   if(result.support){
     put(p,"h3",result.verdict==="conflict"?"These observations conflict":"One sufficient set of observations");
     if(!result.support.length)put(p,"p","The comparison itself settles this.");
     for(const k of result.support)put(p,"div",lines[k],"poEntry poMono")
   }
   if(result.yes||result.no){
     put(p,"h3",result.verdict==="open"?"Two ways the same facts could fit":"One example that fits");
     put(p,"small","These are hypothetical values, in the units you supplied.");
     const grid=put(p,"div","","bdRow");
     for(const k of ["yes","no"])if(result[k]){
       const box=put(grid,"div","","poWorld");put(box,"b",k==="yes"?"Claim true":"Claim false");
       const a=P.parse(q),keys=[...new Set([a.a,a.b,...Object.keys(result[k])].filter(Boolean))];
       for(const v of keys){
         const weight=examples.value!=="custom"&&v.startsWith("weight_");
         const name=weight?v.slice(7).replaceAll("_"," "):v;
         put(box,"div",name+(weight?"\n":" = ")+illustrations[k][v]+(weight?" g":""),"poEntry"+(weight?"":" poMono")).style.whiteSpace="pre-wrap"
       }
     }
   }
   el("Save").hidden=false;p.scrollIntoView({block:"start"})
 }catch(e){el("Err").textContent=e.message}
}
el("Lines").oninput=el("Query").oninput=makeOwn;examples.onchange=loadStory;
el("Save").onclick=()=>{if(fact)save(fact,"check-both-ways")};
el("Try").onclick=()=>checkClaim(false);el("Flip").onclick=()=>checkClaim(true);
examples.value="6";loadStory()
})();
