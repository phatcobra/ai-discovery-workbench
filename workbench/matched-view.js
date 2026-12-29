;(()=>{
 "use strict";
 const M=window.Matched,el=k=>document.getElementById("mt"+k),val=k=>el(k).value.trim();
 const put=(k,v)=>el(k).textContent=v;
 const field=k=>/^\d+$/.test(val(k))?Number(val(k)):NaN;
 const clear=k=>{el(k).replaceChildren();return el(k)};
 function add(root,tag,text="",cl=""){
   const x=document.createElement(tag);x.textContent=text;x.className=cl;root.append(x);return x
 }
 const name=["Less common","Equally common","More common"];
 const span=t=>t.lo===t.hi?String(t.lo):t.lo+"–"+t.hi;
 const jump=k=>el(k).scrollIntoView({block:"start"});
 const cache={};let current=null,initialized=false;
 function data(){
   const low=val("Low"),high=val("High");
   return {sizes:[0,1,2,3].map(i=>field("N"+i)),total:field("Total"),a:field("NumA"),b:field("NumB"),
      increasing:val("Rise")==="yes",known:low||high?[field("Low"),field(high?"High":"Low")]:null}
 }
 function story(t,i,d){
   const box=add(el("Stories"),"div","","mtStory"),[u,v,w,x]=t.counts;
   add(box,"b",name[i]+" with B · "+x+" have both");
   for(const [label,n,m] of [["Without B",w,u+w],["With B",x,x+v]]){
     add(box,"small",label+" · "+n+" of "+m+" have A");
     add(add(box,"div","","mtBar"),"i").style.width=(100*n/m)+"%"
   }
   add(box,"small","Selected out of each group");
   for(const [j,label] of ["Neither","B only","A only","Both"].entries())
     add(box,"span",label+" "+t.counts[j]+"/"+d.sizes[j]+(j===3?"":" · "));
   add(box,"small","This pattern fits when "+span(t)+" have both.")
 }
 function render(){
   current=null;
   const lead=clear("Answer"),choices=clear("Choices"),stories=clear("Stories");
   put("Missing","");put("Reply","");put("Intro","");put("Ask","");
   el("Valid").hidden=true;el("Forget").disabled=!val("Low")&&!val("High");
   try{
     const d=data(),base=M.solve({...d,known:null});
     const sizes=d.sizes.reduce((a,b)=>a+b);
     const feature=val("A")||"feature A",other=val("B")||"feature B";
     put("Intro","Out of "+sizes+" items, "+d.total+" were selected. Among these "+(val("Selected")||"items")+", "+d.a+" have "+feature+" (A) and "+d.b+" have "+other+" (B).");
     put("Ask","Among those with "+other+", is "+feature+" more common, less common or equally common compared with those without?");
     if(!base.count){lead.dataset.result="conflict";add(lead,"h3","No table fits the starting facts.");put("Missing","Review the counts and assumptions in Use my own numbers.");return}
     put("Missing","How many selected items have both A and B? The starting facts allow "+(base.min===base.max?base.min:base.min+" to "+base.max)+". "+(base.signs.filter(Boolean).length>1?"Try changing this count.":"All compatible counts give the same answer."));
     for(const t of base.cases)if(t){
       const x=t.counts[3],b=add(choices,"button","Try "+x);
       b.setAttribute("aria-pressed",String(val("Low")===String(x)&&(!val("High")||val("High")===val("Low"))));
       b.onclick=()=>{el("Low").value=x;el("High").value="";render();jump("Ask")}
     }
     const out=M.solve(d),r=M.challenge(out,val("Claim"));
     lead.dataset.result=r.answer;
     if(d.known)add(lead,"p","Extra fact · "+span({lo:d.known[0],hi:d.known[1]})+" selected with both.");
     if(!out.count){add(lead,"h3","That count conflicts with the starting facts.");add(lead,"p","Check the observation, grouping and assumptions before deciding.");return}
     el("Valid").hidden=false;current=d;
     const count=out.signs.filter(Boolean).length;
     add(lead,"h3",count>1?count+" answers still fit":name[out.signs.findIndex(Boolean)]+" with B");
     if(count===1){
       const [u,v,w,x]=out.cases.find(Boolean).counts;
       add(lead,"p","With B, "+x+" of "+(x+v)+" have A. Without B, "+w+" of "+(u+w)+" have A.")
     }
     const strip=add(lead,"div","","mtStrip");
     for(const n of out.signs)add(strip,"i").style.width=(100*n/out.count)+"%";
     add(lead,"small",out.count+(out.count===1?" possible table":" possible tables")+" · "+out.signs[0]+" lower · "+out.signs[1]+" equal · "+out.signs[2]+" higher");
     add(lead,"p",count>1?"The available counts leave this open.":base.signs.filter(Boolean).length>1?"The added count settles it.":"The starting facts settle this, even without an extra count.");
     add(lead,"small","Group sizes · "+d.sizes.join(" / ")+" for neither, B only, A only, both. Each contains both outcomes."+(d.increasing?" Each feature raises the selection rate at either value of the other.":" No ordering assumed."));
     put("Reply",!r.counter?"The claim fits every remaining table. Agree on these facts.":
       (r.support?"Possible, but too strong. ":"The claim fails. ")+"If "+r.counter.counts[3]+" selected items have both, A is "+name[1+Math.sign(r.counter.delta)].toLowerCase()+" with B. That fits the facts.");
     out.cases.forEach((t,i)=>{if(t)story(t,i,d)})
   }catch(e){lead.dataset.result="conflict";add(lead,"p",e.message,"rvDanger")}
 }
 function forget(){el("Low").value=el("High").value="";render()}
 function create(k){
   const {n,counts:[s]}=M.design(k);
   for(let i=0;i<4;i++)el("N"+i).value=n;
   el("Total").value=9*s;el("NumA").value=el("NumB").value=6*s;
   el("A").value="a photo";el("B").value="a video";el("Selected").value="shortlisted entries";el("Rise").value="yes";
   el("Claim").value="positive";forget()
 }
 el("Claim").onchange=render;el("Data").oninput=forget;
 el("Low").oninput=el("High").oninput=render;
 el("Forget").onclick=()=>{forget();jump("Ask")};
 el("Read").onclick=()=>{render();jump("Intro")};
 el("Create").onclick=()=>{
   try{create(field("K"));put("Issue","");jump("Intro")}catch(e){put("Issue",e.message)}
 };
 el("Send").onclick=()=>{if(current)window.preparePressure(M.question(current,val("Claim")))};
 const replay=k=>cache[k]??=M.replay(window.ReviewData,k==="archive");
 function historical(){
   const r=replay(val("Parser")),t=r.turns[val("Turn")],grid=clear("Grid");
   for(const [label,counts] of [["Decision",null],["Keep first",r.retained],["Recalculate",t.score]]){
     const row=add(grid,"div","","mtRow");add(row,"b",label);
     for(const n of counts?[counts.right,counts.wrong,counts.open]:["Right","Wrong","Open"])add(row,"span",n)
   }
   const x=t.transitions;
   put("Shift","Among initially right decisions, "+x[0][1]+" became wrong and "+x[0][2]+" became open. "+(x[2][1]===1?"One open decision became wrong.":x[2][1]+" open decisions became wrong."));
   if(el("Cases").childElementCount)return;
   const cost=M.price(4100,10,5),money=x=>"$"+(x/100).toFixed(2);
   const cases=[
     [144,"Exercise and sweat","The analogy links a condition with a typical consequence. Frost fits cold weather better than sweat. All seven picked frost at first, then four picked sweat."],
     [158,"Where does a mechanic work?","The key says garage. Workshop also fits the workplace relation. Ask for a distinguishing constraint before rejecting it."],
     [154,"Backup power","The key says the alarm stops. The challenged decision was that the state cannot be determined. Try both readings below."],
     [20,"The $41 jacket","After a 10% discount and 5% tax the exact price is $"+(cost.units/1000000).toFixed(3)+". Rounding a tie to even gives "+money(cost.halfEven)+" (the key). Rounding up gives "+money(cost.halfUp)+", absent from the choices. The challenged $38.95 fits neither rule."]
   ];
   for(const [stem,title,why] of cases){
     const box=add(el("Cases"),"div","","rvRead");
     add(box,"b",title);add(box,"p",why);
     for(const e of replay("strict").turns.wrong.errors.filter(r=>r.stem===stem)){
       add(box,"small",e.id+" · variant "+(e.index+1)+" · key "+e.key);
       add(box,"small",e.before+" → "+e.after+" · decision "+(e.initial||"open")+" → "+e.later)
     }
   }
   put("Roster",window.ReviewData.models.join(" · "))
 }
 function alarm(){
   const worlds=M.alarm(val("Light")==="only",val("Alarm")==="only"),box=clear("Worlds");
   add(box,"b",worlds.some(x=>x.after.ring)?"Either outcome is possible.":"The alarm stops.");
   for(const x of worlds)add(box,"p",(!x.lightCause&&!x.alarmCause?"No other cause":[x.lightCause?"Extra lamp cause":"",x.alarmCause?"Extra alarm cause":""].filter(Boolean).join(" + "))+" → lamp "+(x.after.light?"on":"off")+", alarm "+(x.after.ring?"rings":"stops")+".")
 }
 function screen(history){
   el("Archive").hidden=!history;el("Numbers").hidden=history;
   el("Try").setAttribute("aria-pressed",String(!history));el("Review").setAttribute("aria-pressed",String(history));
   if(history){historical();alarm()}
 }
 el("Light").onchange=el("Alarm").onchange=alarm;
 el("Turn").onchange=el("Parser").onchange=historical;
 el("Review").onclick=()=>screen(true);
 el("Try").onclick=el("CaseTry").onclick=()=>{screen(false);jump("Intro")};
 document.getElementById("osAudit").onclick=()=>{window.ReviewUI.tabs("matched");screen(true)};
 window.MatchedUI={open(){if(!initialized){create(1);initialized=true}screen(false)}}
})();
