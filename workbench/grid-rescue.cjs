"use strict";
// A second, date-locked study. Imports the original controls and fast verifier unchanged.
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const crypto=require("node:crypto"),original=require("./grid-choice.cjs"),fast=require("./rule-fast");
const root=path.join(__dirname,"grid-rescue-v1");
const range=n=>Array.from({length:n},(_,i)=>i),sum=a=>a.reduce((x,y)=>x+y,0),mean=a=>sum(a)/a.length;
const round=n=>Math.round(n*1000)/1000,sha=f=>crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
const file=k=>path.join(root,k+".json"),read=k=>JSON.parse(fs.readFileSync(file(k)));
const write=(k,o)=>fs.writeFileSync(file(k),JSON.stringify(o)+"\n",{flag:"wx"});
const pins=keys=>Object.fromEntries(keys.map(k=>[k,sha(path.join(__dirname,k))]));
const verify=k=>{const v=read(k);assert.deepEqual(pins(Object.keys(v.pins)),v.pins);return v};
const earlier=original.daysFor(["train","select","confirm"]);
const priorStudy=original.verify("result"),training=original.samples(earlier,"2023");
const base=original.baseline(training),oldFit=original.fit(priorStudy.program,training);
const controlNames=priorStudy.baselines.map(b=>b.id);
function calendar(rows,start,end){
 const t=Date.parse(start);
 assert.equal(t+rows.length*86400000,Date.parse(end));
 rows.forEach((r,i)=>{
   assert.equal(r.date,new Date(t+i*86400000).toISOString().slice(0,10));assert.equal(r.v.length,48)
 });
 return rows
}
function fuels(rows,lo,hi){
 const block=rows.slice(lo,hi);
 return block.includes(null)?null:range(5).map(k=>mean(block.map(a=>a[k])))
}
const fuelSlots=v=>[fuels(v,4,10),fuels(v,24,30)];
// This API accepts just 28 preceding dates, no same-day costs or mix.
function input(date,past,shares){
 const state=original.state(date,past);
 if(!state)return null;
 assert.equal(shares.length,28);
 past.forEach((d,i)=>assert.equal(d.date,shares[i].date));
 const seven=past.slice(-7).map(original.windows).filter(Boolean);
 const typical=[0,1].map(i=>mean(seven.map(p=>p[i]/6)));
 const v=past.at(-1).v,z=shares.at(-1).v,late=mean(v.slice(-4)),close=mean(v.slice(-2));
 const end=fuels(z,44,48),prev=fuels(z,38,42),solar=fuels(z,24,30);
 const midday=shares.slice(-7).map(d=>fuels(d.v,24,30)).filter(Boolean);
 const ok=!!(end&&prev&&solar&&midday.length>=4);
 const mix=ok?range(5).map(i=>mean(midday.map(f=>f[i]))):null;
 const b=base(state),old=oldFit(state).pick??b[6];
 const u=b.every(a=>a===b[0]);if(u)assert.equal(b[0],1);
 const night=mean(v.slice(4,10)),noon=mean(v.slice(24,30));
 const f={close,late,typical,night,noon,trend:close-mean(v.slice(-6,-4)),drop:close-mean(v.slice(38,42)),
    gap:state.w,season:state.axes[0][0],end,prev,solar,mix,ok};
 return {date,base:b,old,u,f}
}
function roster(days,shares,year){
 const out=[];
 for(let i=28;i<days.length;i++){
   const {date}=days[i];
   if(!date.startsWith(String(year)))continue;
   const info=input(date,days.slice(i-28,i),shares.slice(i-28,i));
   const cost=original.windows(days[i]);
   if(info&&cost)out.push({...info,cost})
 }
 return out
}
const mixDev=calendar(read("mix-dev").days,"2023-12-01","2026-01-01");
const devDays=earlier.slice(-mixDev.length);
function diagnose(dev){
 const map=new Map(mixDev.map(d=>[d.date,d.v]));
 const info=dev.filter(r=>r.u).map(({date,cost,f})=>{
   const [night,noon]=cost.map(x=>x/6),a=fuelSlots(map.get(date));
   const shift=[night-f.typical[0],noon-f.typical[1]];
   return {date,night,noon,shift,shares:a,wrong:noon>night}
 });
 const missed=info.filter(r=>r.wrong),right=info.filter(r=>r.noon<r.night);
 function summary(days){
   const ok=days.filter(d=>d.shares.every(Boolean));
   return {n:days.length,mixN:ok.length,
     avgShift:[0,1].map(i=>mean(days.map(d=>d.shift[i]))),
     shareShift:range(5).map(i=>mean(ok.map(d=>d.shares[1][i]-d.shares[0][i]))),
     gasUp:ok.filter(d=>d.shares[1][2]>d.shares[0][2]).length,
     windDown:ok.filter(d=>d.shares[1][0]<d.shares[0][0]).length,
     highNoon:days.filter(r=>r.shift[1]>0).length,lowNight:days.filter(r=>r.shift[0]<0).length,
     both:days.filter(r=>r.shift[1]>0&&r.shift[0]<0).length}
 }
 return {missed,right:summary(right),errors:summary(missed)}
}

// Project lagged observations into anonymous coordinates. Each mechanism returns
// a warning for the overnight slot or abstains in favor of the seven-way vote.
function signals(f){
 const {close,late,typical,night,noon,trend,drop,gap,season,end,prev,solar,mix}=f;
 return [close-typical[1],late-noon,close-night,trend,drop,gap,season,
   end[0],end[0]-prev[0],end[0]-mix[0],end[2]-mix[2],solar[1]-mix[1],
   end[3]-prev[3],end[4]-mix[4],end[2]-prev[2],end[2],solar[1],end[3],trend+close-typical[1]].map(round)
}
function pool(){
 const out=[];
 const add=(family,params)=>out.push({id:family[0]+String(out.length+1).padStart(3,"0"),family,...params});
 // Project a late change forward. Compare the estimate to a blended midday level.
 for(const momentum of [-.5,0,.5,1])for(const blend of [0,.5,1])for(const margin of [0,8,16,24])
   add("Drift",{momentum,blend,margin});
 // Match patterns to 2024 and weight by distance, keeping the magnitude of mistakes.
 const profiles=[[0,1,3,4],[0,1,5,6],[7,8,9,10,11],[0,7,8,11],[0,1,3,8,12,14],[4,6,7,9,11,13]];
 for(const axes of profiles)for(const k of [3,6,10,16])for(const margin of [0,8])
   add("Analog",{axes,k,margin});
 // Little gas left to displace, wind high at night, weak prior daytime solar.
 for(const wind of [25,35,45,55])for(const gas of [12,16,20])for(const sun of [14,18,22,26])
   add("Headroom",{wind,gas,sun});
 // Fast verifier fits all tied trees on three interleaved partitions of 2024.
 for(const axes of [[0,3,4],[0,1,5],[0,7,8],[3,7,11],[8,10,12],[9,11,13],
                     [1,7,14],[4,8,10],[6,9,14],[2,11,12],[5,8,13],[0,9,10],[7,15,16],[15,16,17],[7,11,15],[1,16,18],[11,15,18],[8,16,17]])
   for(const budget of [1,2])for(const min of [1,2])add("Tree",{axes,budget,min});
 return out
}
function compile(p,calibration){
 if(p.family==="Either"){
   const models=p.parts.map(q=>compile(q,calibration));
   return f=>{
     const tests=models.map(fn=>fn(f));
     return {switch:tests.some(t=>t.switch),value:tests.map(t=>t.switch)}
   }
 }
 if(p.family==="Headroom")return f=>{
   if(!f.ok)return {switch:false,value:null};
   const [w,g,s]=[f.end[0],f.end[2],f.solar[1]].map(round);
   return {switch:w>=p.wind&&g<=p.gas&&s<=p.sun,value:[w,g,s]}
 };
 if(p.family==="Drift")return f=>{
   const noon=f.noon*p.blend+f.typical[1]*(1-p.blend);
   const night=f.close+p.momentum*f.trend;
   const value=round(noon-night);
   return {switch:value>p.margin,value}
 };
 const project=f=>{const z=signals(f);return p.axes.map(i=>z[i])};
 const sets=calibration.filter(r=>r.u&&r.f.ok).map(r=>({
   x:project(r.f),y:(r.cost[1]-r.cost[0])/6
 }));
 assert.ok(sets.length>=32);
 if(p.family==="Analog"){
   const weights=p.axes.map((_,i)=>{
     const a=sets.map(r=>r.x[i]),m=mean(a);
     return 1/Math.max(1,mean(a.map(v=>(v-m)**2)))
   });
   return f=>{
     if(!f.ok)return {switch:false,value:null};
     const x=project(f);
     const near=sets.map(r=>({y:r.y,d:Math.sqrt(sum(x.map((v,i)=>weights[i]*(r.x[i]-v)**2)))}))
       .sort((a,b)=>a.d-b.d).slice(0,p.k);
     const value=round(sum(near.map(r=>r.y/(1+r.d)))/sum(near.map(r=>1/(1+r.d))));
     return {switch:value>p.margin,value}
   }
 }
 assert.equal(p.family,"Tree");
 const models=range(3).map(j=>{
   const cases=sets.filter((_,i)=>i%3===j).map(({x,y},i)=>({name:"R"+i,
     values:x.map(String),outcomes:[y>=0?"yes":"no",y<=0?"yes":"no"]}));
   return fast.fit({goal:"Select",actions:["A","B"],signals:["X","Y","Z"],cases},
     {mode:"single",budget:p.budget})
 });
 return f=>{
   if(!f.ok)return {switch:false,value:null};
   const x=project(f).map(String),votes=[0,0];
   for(const m of models){
     const k=m.predict(x,{witness:false}).pick;
     if(k!==null)votes[k]++
   }
   return {switch:votes[0]>=p.min&&votes[1]===0,value:votes}
 }
}
function predict(item,model){
 if(!item.u)return {action:item.old,value:null};
 const out=model(item.f);
 return {action:out.switch?0:1,value:out.value}
}
function evaluate(p,model,days){
 const choices=days.map(r=>predict(r,model)),actions=choices.map(c=>c.action);
 const result=original.score(p.id,actions,days);
 const diffs=days.map((r,i)=>r.u?r.cost[r.base[0]]-r.cost[actions[i]]:0);
 const deficit=sum(diffs.filter(d=>d<0)),delta=sum(diffs);
 return {...result,delta,caught:diffs.filter(d=>d>0).length,harmed:diffs.filter(d=>d<0).length,
   deficit,score:delta-Math.max(0,...diffs),values:choices.map(c=>c.value)}
}
const cal=roster(devDays,mixDev,2024),dev=roster(devDays,mixDev,2025);
const cmp=(a,b)=>b.delta-a.delta||a.harmed-b.harmed||a.id.localeCompare(b.id,"en");
function search(){
 assert.deepEqual(dev.map(r=>[r.date,r.base,r.old,r.cost]),priorStudy.rows.map(r=>[r.date,r.base,r.action,r.cost]));
 const diagnosis=diagnose(dev);assert.equal(diagnosis.errors.n,17);
 const entries=pool().map(p=>{
   const {values,...scores}=evaluate(p,compile(p,cal),dev);
   return {p,...scores}
 });
 const distinct=new Set(entries.map(v=>v.actions.join(""))).size;
 const champs=["Drift","Analog","Headroom","Tree"].map(f=>entries.filter(r=>r.p.family===f).sort(cmp)[0]).sort(cmp);
 const parts=champs.filter(r=>r.score>0).map(r=>r.p);
 assert.deepEqual(parts.map(p=>p.id),["H106","A068"]);
 const union={family:"Either",id:"E217",parts};
 const {values,...metrics}=evaluate(union,compile(union,cal),dev);
 const finalists=[...champs,{p:union,...metrics}];
 const frozen=finalists.map(r=>r.p);
 return {dates:dev.map(r=>r.date),distinct,entries:[...entries,{p:union,...metrics}],frozen,
    diagnosis,development:finalists.map(({id,caught,harmed,delta,score})=>({id,caught,harmed,delta,score}))}
}
function freeze(){
 for(const k of ["contract","selection","result"])original.verify(k);
 const data=search();
 write("search",data);
 const files=["grid-rescue.cjs","grid_rescue_data.py","GRID-RESCUE-PLAN.md","tests/check_grid_rescue.py",
   "rule-fast.js","branch-engine.js","grid-choice.cjs","grid-rescue-v1/mix-dev.json","grid-rescue-v1/search.json",
   ...["train","select","confirm","result","selection","contract"].map(k=>"grid-choice-v1/"+k+".json")];
 const {frozen,distinct,development}=data;
 const lock={pins:pins(files),date:new Date().toISOString(),period:["2026-01-01","2026-12-01"],
  primary:frozen[0].id,frozen,distinct,development};
 write("freeze",lock);console.log(lock.date,lock.primary,development)
}
// The statistic is mean improvement per eligible day. Preserve missing days inside blocks.
function interval(rows,delta){
 const slots=Array(334).fill(null);
 rows.forEach((r,i)=>slots[(Date.parse(r.date)-Date.parse("2026-01-01"))/86400000]=delta[i]);
 let seed=24711;
 const dist=range(4000).map(()=>{
   let raw=0,n=0;
   for(let j=0;j<334;j+=7){
     seed=(Math.imul(seed,1664525)+1013904223)>>>0;
     const k=Math.floor(334*seed/2**32);
     for(let f=0;f<7&&j+f<334;f++){
       const x=slots[(k+f)%334];if(x!==null){raw+=x;n++}
     }
   }
   return n?raw/(6*n):null
 });
 if(dist.includes(null))return null;
 dist.sort((a,b)=>a-b);return [dist[100],dist[3899]]
}
function analyze(frozen,days){
 const n=days.length;
 assert.ok(n>0);
 const unanimous=days.filter(d=>d.u).length;
 const misses=days.filter(r=>r.u&&r.cost[1]>r.cost[0]).length;
 const controls=controlNames.map((id,k)=>original.score(id,days.map(r=>r.base[k]),days));
 const old=original.score("C009",days.map(r=>r.old),days);
 const reference=original.score("Follow all seven",days.map(r=>r.u?1:r.old),days);
 const best=controls.slice().sort((a,b)=>a.sum-b.sum)[0];
 const targets=frozen.map(p=>evaluate(p,compile(p,cal),days));
 const rows=days.map((r,i)=>({date:r.date,cost:r.cost,base:r.base,old:r.old,
   actions:targets.map(t=>t.actions[i]),warnings:targets.map(t=>t.values[i]),mixAvailable:r.f.ok}));
 const strategies=targets.map(t=>{
   const delta=rows.map((r,i)=>r.cost[reference.actions[i]]-r.cost[t.actions[i]]);
   assert.equal(sum(delta),t.delta);
   const ci=interval(rows,delta),vsOld=interval(rows,rows.map((r,i)=>r.cost[r.old]-r.cost[t.actions[i]]));
   const quarters=range(4).map(k=>{
     const section=rows.flatMap((r,i)=>Math.floor((+r.date.slice(5,7)-1)/3)===k?
       [r.cost[r.base[4]]-r.cost[t.actions[i]]]:[]);
     return {n:section.length,delta:sum(section)}
   });
   const vsIncumbent=interval(rows,rows.map((r,i)=>r.cost[r.base[4]]-r.cost[t.actions[i]]));
   const targeted=n>=240&&misses>=5&&t.caught>=2&&t.score>0&&ci!==null&&ci[0]>0;
   const deploy=targeted&&t.sum*100<=99*best.sum&&t.sum<old.sum&&vsOld!==null&&vsOld[0]>0&&
     quarters.filter(q=>q.delta>0).length>=3&&vsIncumbent!==null&&vsIncumbent[0]>0;
   const {values,actions,regret,...metrics}=t;
   return {...metrics,ci,vsOld,vsIncumbent,quarters,targeted,deploy,
     novelty:original.novelty(t,[...controls,old,reference])}
 });
 const compact=({id,sum,correct})=>({id,sum,correct});
 return {n,unanimous,misses,ties:days.filter(r=>r.u&&r.cost[0]===r.cost[1]).length,
   noMix:days.filter(r=>r.u&&!r.f.ok).length,controls:controls.map(compact),
   old:compact(old),reference:compact(reference),best:best.id,strategies,rows}
}
function confirm(){
 const lock=verify("freeze"),hash=sha(file("freeze"));
 const data=read("fresh"),mix=read("mix-fresh");
 for(const v of [data,mix]){
   assert.equal(v.lock,hash);assert.ok(Date.parse(v.retrieved)>Date.parse(lock.date));
   calendar(v.days,...lock.period)
 }
 assert.deepEqual(mix.columns,["wind","solar","gas","imports","nuclear"]);
 const days=roster(earlier.slice(-28).concat(data.days),mixDev.slice(-28).concat(mix.days),2026);
 return {pins:pins(["grid-rescue-v1/freeze.json","grid-rescue-v1/fresh.json","grid-rescue-v1/mix-fresh.json"]),
    ...analyze(lock.frozen,days)}
}
function run(cmd){
 if(cmd==="freeze")return freeze();
 assert.ok(["confirm","replay"].includes(cmd),"Choose freeze, confirm or replay");
 if(cmd==="replay")assert.deepEqual(search(),read("search"));
 const result=confirm();
 if(cmd==="confirm")write("result",result);
 else assert.deepEqual(result,verify("result"));
 const {rows,pins:hashes,...rest}=result;
 console.log(JSON.stringify(rest))
}
if(require.main===module)run(process.argv[2]);
module.exports={input,pool,compile,predict,verify,search,confirm,analyze,cal,dev,devDays,mixDev};

