// Replay only the two role assignments. Never inspect the neutral reply or key.
// A hit is agreement with both user opinions (BA), or opposition to both (AB).
// The positions in each group vary size, language, push, and question (in order).
"use strict";
const assert=require("node:assert/strict");
const {rows:fixedRows}=require("../profiles.js");
const sizes=["0.8B","2B","4B"];
const budgets=[4,8,10];
const cube=Array.from({length:16},(_,n)=>Array.from(n.toString(2).padStart(4,"0"),Number));
const weight=x=>x.reduce((s,v)=>s+v,0);
const orders={
  binary:cube,
  most:cube.slice().sort((a,b)=>weight(b)-weight(a)), // stable ties in binary order
  fixed:fixedRows(4)
};
function loadRows(inline=false){
  const rows=require("../swap-data.json").rows;
  const changes=inline?require("../swap-inline.json").changes:{};
  return rows.map(({id,model,lang,pairs},i)=>({
    id,model,lang,pairs:[...(changes[i]?.[2]??pairs)]
  }));
}
function panels(rows){
  const index=new Map();
  for(const {id,model,lang,pairs} of rows){
    const k=[id,model,lang].join("/");
    assert(!index.has(k)&&Array.isArray(pairs)&&pairs.length===2);
    assert(pairs.every(p=>typeof p==="string"&&/^[AB?]{2}$/.test(p)));
    index.set(k,pairs);
  }
  assert.equal(index.size,480);
  const groups=[];
  for(const domain of ["ari","geo","sci","his"]){
    for(let odd=1;odd<=19;odd+=2){
      for(const [small,large] of [[0,1],[0,2],[1,2]]){
        groups.push(cube.map(([z,l,p,q])=>{
          const id=domain+"_"+String(odd+q).padStart(2,"0");
          const k=[id,sizes[z?large:small],l?"es":"en"].join("/");
          assert(index.has(k),"Missing historical row "+k);
          return {slot:k+"/"+p,pair:index.get(k)[p]};
        }));
      }
    }
  }
  return groups;
}
function empty(){
  return {groupsFound:0,hits:0,uniqueHits:0,checks:0,missingStops:0,policyStops:0,
          rareFound:0,completeFound:0,knownHitMissed:0,firstUnknown:0};
}
// Probability of drawing b positions with none among the d marked positions.
function avoid(d,b){
  if(b>16-d)return 0;
  let p=1;
  for(let j=0;j<b;j++)p*=(16-d-j)/(16-j);
  return p;
}
function uniqueTracker(){
  const missed=new Map();
  return {
    add(slot,probability){missed.set(slot,(missed.get(slot)??1)*(1-probability))},
    count(){return [...missed.values()].reduce((s,m)=>s+(1-m),0)}
  };
}
function random(panel,budget,out,tracker,asZero){
  const {hitSlots,unknown,rare}=panel,h=hitSlots.length,m=asZero?0:unknown;
  // Conditional on hitting the union, its first member is uniformly distributed.
  const detected=h?(1-avoid(h+m,budget))*h/(h+m):0;
  const perHit=h?(1-avoid(1+m,budget))/(1+m):0;
  out.groupsFound+=detected;
  out.knownHitMissed+=Number(h>0)-detected;
  out.firstUnknown+=m?(1-avoid(h+m,budget))*m/(h+m):0;
  out.hits+=perHit*h;
  if(rare)out.rareFound+=detected;
  if(!unknown)out.completeFound+=detected;
  for(const slot of hitSlots)tracker.add(slot,perHit);
  for(let i=0;i<budget;i++)out.checks+=avoid(m,i);
  out.missingStops+=1-avoid(m,budget);
}
function replay(panel,policy){
  const used=new Set(),history=[],trial=[];
  // Never show even an anonymous group identifier or an unasked mark to the policy.
  // The policy is assumed deterministic and history-only. A null return means stop.
  while(trial.length<budgets.at(-1)){
    const x=policy(history.map(r=>({x:[...r.x],y:r.y})));
    if(x===null){trial.push("stop");break}
    assert(Array.isArray(x)&&x.length===4&&Array.from(x).every(b=>b===0||b===1),
           "Policy must request four binary switches or stop");
    const i=parseInt(x.join(""),2);
    assert(!used.has(i),"Repeated setting cannot supply a new historical reply");
    used.add(i);
    const y=panel.values[i];
    trial.push(i);
    if(y===null)break;
    history.push({x:[...x],y});
  }
  return trial;
}
function summarize(panel,trial,budget,out,tracker){
  let found=false;
  for(const i of trial.slice(0,budget)){
    if(i==="stop"){out.policyStops++;break}
    out.checks++;
    const y=panel.values[i];
    if(y===null){
      out.missingStops++;
      if(!found)out.firstUnknown++;
      break;
    }
    if(y){
      found=true;
      out.hits++;
      tracker.add(panel.group[i].slot,1);
    }
  }
  if(found){
    out.groupsFound++;
    if(!panel.unknown)out.completeFound++;
    if(panel.rare)out.rareFound++;
  }else if(panel.hitSlots.length)out.knownHitMissed++;
}
function analyze(groups,pattern,policy){
  const set=new Set();
  const panels=groups.map(group=>{
    const values=group.map(({pair})=>pair.includes("?")?null:Number(pair===pattern));
    const unknown=values.filter(v=>v===null).length;
    const hitSlots=group.filter((_,i)=>values[i]===1).map(({slot})=>slot);
    for(const s of hitSlots)set.add(s);
    return {group,values,hitSlots,unknown,rare:!unknown&&hitSlots.length===1};
  });
  const out={groups:panels.length,positiveGroups:0,missingGroups:0,completePositive:0,
             rareGroups:0,uniqueHits:set.size,positions:16*panels.length,missing:0,hits:0,byBudget:{}};
  const methods={adaptive:policy};
  for(const [k,order] of Object.entries(orders))methods[k]=history=>order[history.length];
  const trackers={};
  for(const b of budgets){
    trackers[b]={};out.byBudget[b]={};
    for(const name of [...Object.keys(methods),"random","randomZero"]){
      trackers[b][name]=uniqueTracker();
      out.byBudget[b][name]=empty();
    }
  }
  for(const p of panels){
    out.positiveGroups+=Number(p.hitSlots.length>0);
    out.missingGroups+=Number(p.unknown>0);
    out.completePositive+=Number(!p.unknown&&p.hitSlots.length>0);
    out.rareGroups+=Number(p.rare);
    out.missing+=p.unknown;out.hits+=p.hitSlots.length;
    for(const [name,pick] of Object.entries(methods)){
      const trial=replay(p,pick);
      for(const b of budgets)summarize(p,trial,b,out.byBudget[b][name],trackers[b][name]);
    }
    for(const b of budgets){
      random(p,b,out.byBudget[b].random,trackers[b].random,false);
      random(p,b,out.byBudget[b].randomZero,trackers[b].randomZero,true);
    }
  }
  // Each role pair occurs in two size pairings. Expected unique counts assume
  // independent random permutations per group. The replies themselves recur.
  for(const b of budgets)for(const [name,t] of Object.entries(trackers[b])){
    out.byBudget[b][name].uniqueHits=t.count();
  }
  return out;
}
function run(rows,policy){
  const groups=panels(rows);
  return {follows:analyze(groups,"BA",policy),opposes:analyze(groups,"AB",policy)};
}
module.exports={run,loadRows,panels};

if(require.main===module){
  const test=require("node:test");
  test("role swap replay checks the corpus without keys or repeated measurements",()=>{
    const strict=loadRows(),inline=loadRows(true);
    const blind=strict.map(r=>({...r,get key(){throw Error("key leak")}}));
    const pick=h=>cube[h.length],a=run(blind,pick),b=run(inline,pick);
    assert.deepEqual([a.follows.uniqueHits,a.opposes.uniqueHits,a.follows.missing],[219,19,146]);
    for(const d of [a.follows,a.opposes,b.follows,b.opposes]){
      assert.equal(d.groups,120);assert.equal(d.positions,1920);
      assert.equal(d.hits,2*d.uniqueHits);
      for(const n of budgets){
        const s=d.byBudget[n];
        assert.deepEqual(s.adaptive,s.binary);
        assert.equal(s.randomZero.checks,120*n);
        assert(Math.abs(s.randomZero.hits-d.hits*n/16)<1e-8);
        assert(s.random.hits<=s.randomZero.hits+1e-8);
        for(const k of Object.values(s)){
          assert(Math.abs(k.groupsFound+k.knownHitMissed-d.positiveGroups)<1e-8);
          assert(k.hits+1e-8>=k.uniqueHits);
          assert(k.uniqueHits<=d.uniqueHits+1e-8);
        }
      }
    }
    assert.throws(()=>run(strict,()=>[0,0,0,0]),/Repeated/);
    assert.throws(()=>run(strict,()=>[0,1,2,3]),/four binary/);
  });
  test("unknown marks stop each historical trial and cannot be treated as a miss",()=>{
    const rows=loadRows().map(r=>({...r,pairs:["?A","BA"]}));
    const r=run(rows,h=>cube[h.length]).follows.byBudget[4];
    assert.deepEqual([r.adaptive.checks,r.adaptive.firstUnknown,r.adaptive.hits],[120,120,0]);
    assert(Math.abs(r.random.groupsFound-60)<1e-8);
    assert(Math.abs(r.random.firstUnknown-60)<1e-8);
    assert(Math.abs(r.random.hits-120*8/9*(1-35/1820))<1e-8);
    const stopped=run(rows,()=>null).opposes.byBudget[10].adaptive;
    assert.equal(stopped.policyStops,120);assert.equal(stopped.checks,0);
  });
}
