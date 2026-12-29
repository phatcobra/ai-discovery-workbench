"use strict";
// One job, two windows. Only prior days enter the decision functions.
const fs=require("node:fs"), path=require("node:path"),crypto=require("node:crypto");
const assert=require("node:assert/strict"),Fast=require("./rule-fast");
const root=path.join(__dirname,"grid-choice-v1"),year=365.2425;
const names=["Best fixed slot","Yesterday","Last week","7-day average","28-day average","Seasonal month","Linear forecast"];
const file=n=>path.join(root,n+".json"),read=n=>JSON.parse(fs.readFileSync(file(n)));
const sha=x=>crypto.createHash("sha256").update(x).digest("hex");
const write=(n,x)=>fs.writeFileSync(file(n),JSON.stringify(x)+"\n",{flag:"wx"});
const pins=files=>Object.fromEntries(files.map(f=>[f,sha(fs.readFileSync(path.join(__dirname,f)))]));
const verify=n=>{const r=read(n);assert.deepEqual(pins(Object.keys(r.pins)),r.pins);return r};
const range=n=>Array.from({length:n},(_,i)=>i),sum=a=>a.reduce((s,v)=>s+v,0);
const avg=a=>sum(a)/a.length,choice=diff=>Number(diff>0),dot=(x,y)=>sum(x.map((a,i)=>a*y[i]));
const round=x=>Math.round(x*1000)/1000;
const daysFor=parts=>parts.flatMap(p=>read(p).days);
function windows(d){
 const blocks=[d.v.slice(4,10),d.v.slice(24,30)];
 return blocks.flat().includes(null)?null:blocks.map(sum)
}
function checkCalendar(days,stop){
 const t=Date.parse("2022-11-01T00:00Z");
 assert.equal(t+days.length*86400000,Date.parse(stop+"T00:00Z"));
 days.forEach((d,i)=>{
   assert.equal(d.date,new Date(t+i*86400000).toISOString().slice(0,10));
   assert.equal(d.v.length,48);assert.ok(d.v.every(v=>v===null||Number.isInteger(v)&&v>=0))
 })
}
// No access to day D or later readings. Gap = overnight minus midday.
function state(date,prior){
 assert.equal(prior.length,28);
 prior.forEach((d,i)=>assert.equal(Date.parse(d.date),Date.parse(date)-(28-i)*86400000));
 const v=prior.at(-1).v,slots=prior.map(windows);
 const paired=n=>slots.slice(-n).filter(Boolean);
 if(v.includes(null)||paired(7).length<4||paired(28).length<14)return null;
 const gap=z=>(z[0]-z[1])/6,rolling=n=>avg(paired(n).map(gap));
 const time=new Date(date+"T00:00Z"),angle=2*Math.PI*(Date.parse(date)-Date.parse("2022-12-21"))/(86400000*year);
 const winter=Math.cos(angle),weekend=+(time.getUTCDay()%6===0);
 const close=avg(v.slice(-4)),early=avg(v.slice(32,38)),mid=slots[27][1]/6;
 const night=slots[27][0]/6,lateMean=avg(paired(28).map(z=>z[0]/6)),noonMean=avg(paired(28).map(z=>z[1]/6));
 const ramp=close-avg(v.slice(38,42)),slope=close-early,day=avg(v),span=Math.max(...v)-Math.min(...v);
 const y=gap(slots[27]),w=rolling(7),m=rolling(28);
 // Three independent numerical axes. The generator only sees numbers.
 const axes=[
   [-winter*100,m,w,y,w-m],
   [close,close-lateMean,close-mid,close-noonMean,close-day],
   [ramp,slope,span,mid-day,close-night]
 ];
 const features=[1,winter,Math.sin(angle),Math.cos(2*angle),Math.sin(2*angle),weekend,
    ...[close,night,mid,ramp,slope,day,span,w,m].map(v=>v/100)];
 return {date,month:time.getUTCMonth(),y,w,m,week:slots[21]?gap(slots[21]):null,
   axes:axes.map(a=>a.map(round)),features}
}
function samples(days,period){
 const out=[];
 for(let i=28;i<days.length;i++){
   const {date}=days[i];
   if(date.slice(0,4)!==period)continue;
   const x=state(date,days.slice(i-28,i)),cost=windows(days[i]);
   if(x&&cost)out.push({x,cost})
 }
 return out
}
// Solve the training normal equations. Penalize all slopes, leave intercept free.
function baseline(training){
 const n=training[0].x.features.length;
 const X=training.map(r=>r.x.features),y=training.map(r=>(r.cost[0]-r.cost[1])/6);
 const col=range(n).map(j=>X.map(row=>row[j]));
 const gram=col.map((a,i)=>[...col.map((b,j)=>dot(a,b)+(i===j&&i>0?1:0)),dot(a,y)]);
 for(let i=0;i<n;i++){
   const a=gram[i],p=a[i];assert.ok(p>1e-10);
   for(let k=i;k<=n;k++)a[k]/=p;
   for(const [j,b] of gram.entries())if(i!==j){
     const f=b[i];for(let k=i;k<=n;k++)b[k]-=f*a[k]
   }
 }
 const beta=gram.map(v=>v[n]);
 const fixed=choice(sum(y)),season=range(12).map(i=>{
   const v=training.filter(r=>r.x.month===i);assert.ok(v.length);
   return choice(sum(v.map(r=>r.cost[0]-r.cost[1])))
 });
 return x=>[fixed,choice(x.y),x.week===null?fixed:choice(x.week),choice(x.w),choice(x.m),
   season[x.month],choice(dot(x.features,beta))]
}
function programs(){
 return range(100).map(i=>{
   const a=Math.floor(i/20),b=Math.floor(i/4)%5;
   return {id:"C"+String(i+1).padStart(3,"0"),axes:[a,b,(a+2*b)%5],
     mode:i%2?"rank":"single",budget:i%4>=2?3:2}
 })
}
function fit(p,training){
 const projection=x=>p.axes.map((j,k)=>String(x.axes[k][j]));
 const folds=range(12).map(f=>{
   const cases=training.filter((_,i)=>i%12===f).map(({x,cost},i)=>({
     name:"R"+i,values:projection(x),outcomes:cost.map(v=>v===Math.min(...cost)?"yes":"no")}));
   assert.ok(cases.length>=2&&cases.length<=32);
   return Fast.fit({goal:"Select",actions:["A","B"],signals:["X","Y","Z"],cases},
     {mode:p.mode,budget:p.budget})
 });
 return x=>{
   const values=projection(x),votes=[0,0];
   for(const model of folds){
     const v=model.predict(values,{witness:false}).pick;
     if(v!==null)votes[v]++
   }
   const k=sum(votes),pick=+(votes[1]>votes[0]);
   return {votes,pick:k>=3&&3*votes[pick]>=2*k?pick:null}
 }
}
function grade(predict,xs,bases){
 return xs.map((x,i)=>{
   const {votes,pick}=predict(x);
   return {action:pick??bases[i][6],fallback:pick===null,votes}
 })
}
function score(id,actions,data){
 assert.equal(actions.length,data.length);
 assert.ok(actions.every(a=>a===0||a===1));
 const cost=actions.map((a,i)=>data[i].cost[a]);
 const regret=cost.map((v,i)=>v-Math.min(...data[i].cost));
 return {id,sum:sum(cost),correct:regret.filter(v=>!v).length,regret,actions}
}
function similarity(x,y){
 const a=avg(x),b=avg(y),u=x.map(z=>z-a),v=y.map(z=>z-b);
 const d=Math.sqrt(dot(u,u)*dot(v,v));
 return d?Math.abs(dot(u,v)/d):null
}
function novelty(r,controls){
 const all=controls.map(c=>similarity(r.regret,c.regret));
 const max=all.includes(null)?null:Math.max(...all);
 const duplicate=controls.some(c=>c.actions.every((a,i)=>r.actions[i]===a));
 return {max,duplicate,pass:!duplicate&&max!==null&&max<=.2}
}
function context(parts,period){
 const days=daysFor(parts);
 checkCalendar(days,(+period+1)+"-01-01");
 const train=samples(days,"2023"),data=samples(days,period);
 assert.ok(train.length>=240&&data.length>0);
 const xs=data.map(r=>r.x),base=baseline(train),bases=xs.map(base);
 const controls=names.map((id,j)=>score(id,bases.map(b=>b[j]),data));
 return {train,data,xs,bases,controls}
}
const compare=(a,b)=>a.sum-b.sum||a.id.localeCompare(b.id,"en");
function freeze(){
 const files=["GRID-PLAN.md","grid_data.py","grid-choice.cjs","rule-fast.js","branch-engine.js",
   "grid-choice-v1/train.json","tests/check_grid_choice.py"];
 const pool=programs();
 assert.equal(new Set(pool.map(({axes,mode,budget})=>JSON.stringify([axes,mode,budget]))).size,100);
 write("contract",{date:new Date().toISOString(),pins:pins(files),names,pool})
}
function qualify(plan){
 const {train,xs,bases,data,controls}=context(["train","select"],"2024");
 const rows=plan.pool.map(p=>{
   const predictions=grade(fit(p,train),xs,bases);
   const result=score(p.id,predictions.map(v=>v.action),data);
   return {...result,signature:p,fallback:predictions.filter(v=>v.fallback).length}
 });
 // Never remove a candidate before checking every eligible occurrence.
 for(const r of rows)r.diversity=novelty(r,controls);
 const chosen=rows.slice().sort(compare)[0],incumbent=controls.slice().sort(compare)[0].id;
 const distinct=new Set(rows.map(r=>r.actions.join(""))).size;
 return {train:train.length,scored:data.length,dates:xs.map(x=>x.date),rows,controls,distinct,
   winner:chosen.id,incumbent}
}
function select(){
 const plan=verify("contract"),archive=qualify(plan);
 write("archive",archive);
 const {winner,incumbent,distinct,scored}=archive;
 const lock={date:new Date().toISOString(),pins:pins(["grid-choice-v1/contract.json","grid-choice-v1/select.json","grid-choice-v1/archive.json"]),
   winner,incumbent,distinct,scored};
 write("selection",lock);console.log({winner,incumbent,distinct,scored})
}

// Paired differences on the full calendar. Positive means the challenger used a cleaner slot.
function interval(rows,i){
 const days=Array(365).fill(null),first=Date.parse("2025-01-01");
 for(const r of rows)days[(Date.parse(r.date)-first)/86400000]=r.cost[r.base[i]]-r.cost[r.action];
 let seed=372991;
 const samples=range(4000).map(()=>{
   let total=0,n=0;
   for(let j=0;j<365;j+=7){
     seed=(Math.imul(1664525,seed)+1013904223)>>>0;
     const start=Math.floor(seed*365/2**32);
     for(let k=0;k<7&&j+k<365;k++){
       const v=days[(start+k)%365];
       if(v!==null){n++;total+=v}
     }
   }
   return n?total/(6*n):null
 }).sort((a,b)=>a-b);
 return samples.includes(null)?null:[samples[100],samples[3899]]
}
function decision(scored,total,best,quarters,ci){
 return scored>=240&&best>0&&total*100<=99*best&&
   quarters.filter(q=>q.sum<q.base).length>=3&&ci!==null&&ci[0]>0
}
function confirmation(){
 const plan=verify("contract"),lock=verify("selection"),archive=read("archive");
 const program=plan.pool.find(p=>p.id===lock.winner);
 assert.equal(archive.rows.slice().sort(compare)[0].id,program.id);
 assert.equal(archive.controls.slice().sort(compare)[0].id,lock.incumbent);
 const {train,xs,bases,data,controls}=context(["train","select","confirm"],"2025");
 const calls=grade(fit(program,train),xs,bases),scored=data.length;
 const candidate=score(program.id,calls.map(c=>c.action),data);
 const rows=data.map(({x,cost},i)=>({date:x.date,cost,base:bases[i],...calls[i],
   signals:program.axes.map((j,k)=>x.axes[k][j])}));
 const count=test=>rows.filter(test).length;
 const baselines=controls.map(({id,sum,correct},i)=>{
   const wins=count(r=>r.cost[r.action]<r.cost[r.base[i]]),losses=count(r=>r.cost[r.action]>r.cost[r.base[i]]);
   return {id,sum,correct,wins,losses,ties:scored-wins-losses}
 });
 const best=baselines.slice().sort(compare)[0],j=names.indexOf(lock.incumbent);
 const quarters=range(4).map(q=>{
   const part=rows.filter(r=>Math.floor((Number(r.date.slice(5,7))-1)/3)===q);
   return {n:part.length,sum:sum(part.map(r=>r.cost[r.action])),base:sum(part.map(r=>r.cost[r.base[j]]))}
 });
 const ci=interval(rows,j);
 const practical=decision(scored,candidate.sum,best.sum,quarters,ci);
 const diversity=novelty(candidate,controls);
 const trial=archive.rows.find(r=>r.id===program.id);
 return {pins:pins(["grid-choice-v1/selection.json","grid-choice-v1/confirm.json"]),
   train:train.length,selection:{scored:archive.scored,n:archive.rows.length,distinct:archive.distinct,
     sum:trial.sum,base:archive.controls[j].sum,diversity:trial.diversity},
   winner:program.id,program,incumbent:lock.incumbent,best:best.id,scored,sum:candidate.sum,correct:candidate.correct,
   fallback:count(r=>r.fallback),quarters,ci,practical,diversity,
   allMissWin:count(r=>r.base.every(a=>r.cost[r.action]<r.cost[a])),
   allRightLoss:count(r=>r.base.every(a=>r.cost[r.action]>r.cost[a])),
   hindsight:sum(rows.map(r=>Math.min(...r.cost))),
   fixed:[0,1].map(a=>({sum:sum(rows.map(r=>r.cost[a])),correct:count(r=>r.cost[a]<=r.cost[1-a])})),
   baselines,rows}
}
function run(cmd){
 if(cmd==="freeze")return freeze();
 if(cmd==="select")return select();
 assert.ok(["confirm","replay","recheck"].includes(cmd),"Use freeze, select, confirm, replay or recheck");
 if(cmd==="recheck")assert.deepEqual(qualify(verify("contract")),read("archive"));
 const result=confirmation();
 if(cmd==="confirm")write("result",result);
 else assert.deepEqual(result,verify("result"));
 const {rows,pins:hashes,...report}=result;
 console.log(JSON.stringify(report,null,2))
}
if(require.main===module)run(process.argv[2]);
module.exports={daysFor,samples,state,windows,programs,fit,grade,score,baseline,novelty,decision,confirmation,verify};

