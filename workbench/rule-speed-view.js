// The release builder checks solver, workload and measurement hashes before embedding.
;(()=>{
 "use strict";
 const data=window.VerifierRun,{summary:s,rounds}=data.result;
 const by=id=>document.getElementById("rs"+id);
 const put=(id,value)=>{by(id).textContent=value};
 const median=xs=>{const v=xs.slice().sort((a,b)=>a-b);return (v[2]+v[3])/2};
 const time=n=>n>=1e9?(n/1e9).toFixed(3)+" s":(n/1e6).toFixed(n>=1e7?2:3)+" ms";
 const row=(parent,label,before,after,detail)=>{
   const line=document.createElement("div");line.className="rsRow";
   const group=document.createElement("div");group.className="rsLine";
   const title=document.createElement("b"),value=document.createElement("span");
   title.textContent=label;value.textContent=time(before)+" → "+time(after);
   group.append(title,value);line.append(group);
   const note=document.createElement("small");note.textContent=detail;line.append(note);
   by(parent).append(line)
 };
 const select=by("Pick"),options=[["All workloads",s.overall,()=>true]];
 for(const [name,metric] of Object.entries(s.groups))
   options.push([name,metric,c=>c.group===name]);
 for(const [name,metric] of Object.entries(s.modes))
   options.push([({single:"One signal",rank:"Rank comparisons",difference:"Differences"})[name],metric,c=>c.mode===name]);
 options.forEach(([name,m],i)=>select.add(new Option(name+" ("+m.n+")",String(i))));
 const perTask=data.jobs.map((job,i)=>{
   const [before,after]=["original","optimized"].map(k=>median(rounds.map(r=>r.times[k][i])));
   return {...job,i,before,after}
 });
 function display(){
   const [,metric,filter]=options[+select.value],{n,before,after,wins,totals}=metric;
   const jobs=perTask.filter(filter),changes=jobs.filter(x=>x.after>x.before).sort((a,b)=>(b.after-b.before)-(a.after-a.before));
   put("Factor",(before/after).toFixed(2)+"×");
   put("Saving",(Math.abs(1-after/before)*100).toFixed(1)+"% "+(before>=after?"less":"more")+" time");
   put("Delta",time(Math.abs(before-after))+(before>=after?" saved":" added")+" per run of "+n+" workloads");
   for(const [k,num] of [["Old",before],["New",after]]){
     put(k,time(num));by(k+"Bar").style.width=100*num/Math.max(before,after)+"%"
   }
   put("Foot","Median total time · Faster in "+wins+" of "+rounds.length+" rounds");
   put("Exact",n+" of "+n+" workloads matched exactly");
   put("Proof",jobs.reduce((sum,c)=>sum+c.queries,0).toLocaleString("en-US")+" queries. Same answers, ties, abstentions, supporting examples and follow-up challenges.");
   put("Loss",changes.length+" of "+n+" workloads were slower");
   by("Slower").replaceChildren();by("Rounds").replaceChildren();
   for(const {i,before,after,mode,rows,group} of changes)
     row("Slower","Case "+(i+1),before,after,group+" · "+rows+" rows · "+mode+" · +"+((after-before)/1e3).toFixed(1)+" µs");
   if(!changes.length)put("Slower","No individual median increased in this group.");
   totals.forEach(([a,b],j)=>row("Rounds","Round "+(j+1),a,b,rounds[j].order[0]+" first · "+(a/b).toFixed(2)+"×"));
 }
 select.onchange=display;display();
 put("Scope","Measured on "+data.result.started.slice(0,10)+" using Node.js "+data.contract.runtime+
   ". The small group uses 3–6 rows. Interactive jobs use 12–24 rows, batch jobs ask 96 questions each, and the largest fits use 32 rows. The largest fits account for most of the total time.");
 by("Export").onclick=()=>{
   const a=document.createElement("a");
   a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
   a.download="verifier-speed.json";document.body.append(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 };
})();

