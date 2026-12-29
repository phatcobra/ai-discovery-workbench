// Plans over bounded inventory. Costs are exact whole units and choices use observed stock only.
;(()=>{
 "use strict";
 const node=typeof module==="object"&&module.exports;
 const assert=(test,msg)=>{if(!test)throw Error(msg||"Invalid planning record.")};
 const int=(x,a,b,msg)=>{assert(Number.isInteger(x)&&x>=a&&x<=b,msg);return x};
 function text(x,n){
   assert(typeof x==="string"&&x.length<=n&&!/[\u0000-\u001f]/.test(x),"Use a single line with up to "+n+" characters.");
   const name=x.normalize("NFKC").replace(/\p{Cf}/gu,"").trim().replace(/\s+/gu," ");
   assert(name&&name.length<=n,"Fill in each name and the goal.");return name
 }
 const list=(x,a,b,name)=>{assert(Array.isArray(x)&&x.length>=a&&x.length<=b,"Use "+a+"–"+b+" "+name+".");return [...x]};
 const unique=rows=>assert(new Set(rows.map(x=>x.name.toLowerCase())).size===rows.length,"Use a different name for each item and for each step.");
 function prepare(raw){
   const goal=text(raw?.goal,240),unit=text(raw.unit,32),limit=int(raw.limit,1,60,"Set a budget of 1–60 units.");
   const readCost=int(raw.readCost===undefined?0:raw.readCost,0,60,"Set the cost of checking to 0–60.");
   const stocks=list(raw.stocks,1,8,"items").map(s=>{
     const name=text(s?.name,60),cap=int(s.cap,1,99,"Capacity must be 1–99.");
     return {name,start:int(s.start,0,cap,"Starting amounts must fit capacity."),min:int(s.min,0,cap,"Targets must fit capacity."),cap}
   });
   const vec=v=>list(v,stocks.length,stocks.length,"amounts per row").map(x=>int(x,0,99,"Use whole amounts from 0 to 99."));
   const actions=list(raw.actions,1,8,"steps").map(a=>{
     const name=text(a?.name,100),cost=int(a.cost,1,60,"Step costs must be 1–60."),take=vec(a.take),give=list(a.give,1,2,"outcomes").map(vec);
     assert(give.length===1||String(give[0])!==String(give[1]),"Remove the identical second outcome.");
     assert(a.off===undefined||typeof a.off==="boolean","Check the exclusion.");
     return {name,cost,take,give,off:a.off===true}
   });
   unique(stocks);unique(actions);
   const effects=actions.map(a=>JSON.stringify([a.cost,a.take,a.give.map(x=>x.join(",")).sort()]));
   assert(new Set(effects).size===effects.length,"Two steps have identical costs and effects. Merge them so an alias cannot bypass an exclusion.");
   return {goal,unit,limit,readCost,stocks,actions}
 }
 const all=d=>d.actions.reduce((m,a,i)=>a.off?m:m|(1<<i),0);
 const bits=(d,m)=>d.actions.flatMap((a,i)=>m&1<<i?[i]:[]);
 const size=m=>m.toString(2).split("1").length-1;
 // Deduplicate by physical inventory, then by sets of inventories the planner cannot tell apart.
 function solve(raw){
   const d=prepare(raw),{limit,stocks,actions,readCost}=d;
   const byKey=new Map(),states=[],sets=new Map(),stats={trials:0,subproblems:0,transitions:0,links:0};
   const bound=()=>{throw Error("Search stopped at the device limit. Reduce the budget, steps or capacities. No conclusion was drawn.")};
   function stock(q){
     const k=q.join(",");
     if(!byKey.has(k)){
       if(states.length>=12000)bound();
       byKey.set(k,states.length);states.push({q,goal:q.every((x,j)=>x>=stocks[j].min),moves:[]})
     }
     return byKey.get(k)
   }
   function group(ids){
     ids.sort((a,b)=>a-b);
     const k=ids.join(",");
     if(!sets.has(k)){
       stats.links+=ids.length;
       if(sets.size>=24000||stats.links>160000)bound();
       sets.set(k,{ids,done:ids.every(i=>states[i].goal),moves:[],id:sets.size})
     }
     return sets.get(k)
   }
   const start=group([stock(stocks.map(s=>s.start))]);
   function transition(s,i){
     if(s.moves[i]!==undefined)return s.moves[i];
     const a=actions[i],left=s.q.map((v,j)=>v-a.take[j]);
     if(left.some(x=>x<0))return s.moves[i]=null;
     const out=a.give.map(xs=>xs.map((x,j)=>x+left[j]));
     if(out.some(xs=>xs.some((x,j)=>x>stocks[j].cap)))return s.moves[i]=null;
     return s.moves[i]=out.map(stock)
   }
   function move(g,i){
     if(g.moves[i]!==undefined)return g.moves[i];
     const out=new Set();
     for(const id of g.ids){
       if(++stats.transitions>1200000)bound();
       const q=transition(states[id],i);if(!q)return g.moves[i]=null;
       for(const x of q)out.add(x)
     }
     return g.moves[i]=group([...out])
   }
   // Bellman recursion. A check can have zero cost but always reduces a set to singletons.
   function run(mask,mode){
     const memo=new Map(),allowed=bits(d,mask);
     stats.trials++;
     function visit(g,time){
       const key=61*g.id+time;
       if(memo.has(key))return memo.get(key);
       if(++stats.subproblems>350000)bound();
       let best=null;
       function accept(cost,checks,action,next,used){
         const metric=mode==="few"?checks*61+cost:cost*61+checks;
         if(!best||metric<best.metric)best={g,cost,checks,metric,action,next,mask:used}
       }
       if(g.done)accept(0,0,-1,[],0);
       else if(time>0){
         if(mode!=="immediate"||g.ids.length===1)for(const i of allowed){
           const c=actions[i].cost;
           if(c>time||mode!=="few"&&best&&c>best.cost)continue;
           const nxt=move(g,i);
           if(!nxt||nxt===g)continue;
           const p=visit(nxt,time-c);
           if(p)accept(c+p.cost,p.checks,i,[p],p.mask|1<<i)
         }
         if(mode!=="fixed"&&g.ids.length>1&&time>=readCost&&!(mode==="few"&&best?.checks===0)){
           let cost=0,checks=0,mask=0;
           const branches=[];
           for(const x of g.ids){
             const child=visit(group([x]),time-readCost);
             if(!child)break;
             cost=Math.max(cost,child.cost);checks=Math.max(checks,child.checks);
             mask|=child.mask;branches.push(child)
           }
           if(branches.length===g.ids.length)accept(cost+readCost,checks+1,-2,branches,mask)
         }
       }
       memo.set(key,best);return best
     }
     const root=visit(start,limit);
     if(!root)return null;
     const steps=[],ids=new Map();
     function encode(p){
       if(ids.has(p))return ids.get(p);
       const id=steps.length;ids.set(p,id);
       stats.links+=p.g.ids.length;
       if(stats.links>200000)bound();
       const row={possible:p.g.ids.map(i=>states[i].q),action:p.action};
       steps.push(row);row.next=p.next.map(encode);return id
     }
     encode(root);
     const plan={cost:root.cost,checks:root.checks,mask:root.mask,steps};
     verify(d,plan);return plan
   }
   // A minimal solution is the returned support or lacks one of its steps.
   const full=all(d),tested=new Map(),found=new Map();
   function discover(mask){
     if(tested.has(mask))return;
     const p=run(mask,"fast");tested.set(mask,p);
     if(!p)return;
     if(!found.has(p.mask))found.set(p.mask,p);
     for(const i of bits(d,p.mask))discover(mask&~(1<<i))
   }
   discover(full);
   const fast=tested.get(full),fixedPlan=fast?(fast.checks===0?fast:run(full,"fixed")):null;
   const immediate=fast?run(full,"immediate"):null;
   const few=fixedPlan||(fast?run(full,"few"):null);
   const minimal=[...found.values()].filter(p=>![...found.keys()].some(x=>x!==p.mask&&(x&p.mask)===x))
      .sort((p,q)=>p.cost-q.cost||p.mask-q.mask);
   const cuts=[];
   if(fast)for(let m=1;m<=full;m++){
     if((m&full)!==m||cuts.some(x=>(m&x)===x))continue;
     if(minimal.every(p=>p.mask&m))cuts.push(m)
   }
   cuts.sort((x,y)=>size(x)-size(y)||x-y);
   return {best:fast?.cost??null,fixed:fixedPlan?.cost??null,fast,fixedPlan,immediate,few,minimal,cuts,
     stats:{...stats,stocks:states.length,groups:sets.size}}
 }
 // Check each reachable contingency by replaying the chosen policy from scratch.
 // No search transitions, votes, user preferences or predicted costs are trusted here.
 function verify(raw,p){
   const d=prepare(raw),{stocks,actions}=d;
   const seen=new Map(),active=new Set();
   assert(Array.isArray(p?.steps)&&p.steps.length>0&&p.steps.length<=200000);
   function follow(id,poss,depth){
     assert(depth<=122&&!active.has(id)&&Number.isInteger(id)&&id>=0&&id<p.steps.length);
     const step=p.steps[id],{possible,action,next}=step;
     assert(Array.isArray(next)&&Array.isArray(possible)&&possible.length===poss.size);
     const keys=new Set(possible.map(q=>JSON.stringify(q)));
     assert(keys.size===poss.size&&[...keys].every(k=>poss.has(k)));
     if(seen.has(id))return seen.get(id);
     active.add(id);
     let value;
     if(action===-1){
       assert(!next.length&&possible.every(q=>stocks.every((s,j)=>q[j]>=s.min)),"Stopped before reaching the target.");
       value={cost:0,checks:0,mask:0}
     }else if(action===-2){
       assert(poss.size>1&&next.length===poss.size);
       value={cost:0,checks:0,mask:0};
       possible.forEach((q,j)=>{
         const r=follow(next[j],new Set([JSON.stringify(q)]),depth+1);
         value.cost=Math.max(value.cost,r.cost);value.checks=Math.max(value.checks,r.checks);value.mask|=r.mask
       });
       value.cost+=d.readCost;value.checks++
     }else{
       assert(Number.isInteger(action)&&action>=0&&action<actions.length&&!actions[action].off&&next.length===1);
       const a=actions[action],merged=new Set();
       for(const q of possible)for(const outcome of a.give){
         const after=stocks.map((s,j)=>{
           assert(q[j]>=a.take[j],"Step needs more items than available.");
           const v=q[j]+outcome[j]-a.take[j];assert(v<=s.cap,"Step can exceed capacity.");return v
         });
         merged.add(JSON.stringify(after))
       }
       const z=follow(next[0],merged,depth+1);
       value={cost:z.cost+a.cost,checks:z.checks,mask:z.mask|1<<action}
     }
     active.delete(id);seen.set(id,value);return value
   }
   const result=follow(0,new Set([JSON.stringify(stocks.map(s=>s.start))]),0);
   assert(result.cost<=d.limit&&result.cost===p.cost&&result.checks===p.checks&&result.mask===p.mask&&seen.size===p.steps.length);
   return result
 }
 function sample(){
   return {goal:"Get one kit to each of 24 guests in six minutes",unit:"half-minutes",limit:12,readCost:1,
     stocks:[{name:"Unopened trays",start:3,min:0,cap:3},{name:"Kits to hand out",start:0,min:0,cap:6},{name:"Guests served",start:0,min:24,cap:24}],
     actions:[
       {name:"Hand out all eight kits on one tray",cost:8,take:[1,0,0],give:[[0,0,8]]},
       {name:"Use eight reserved, labeled places",cost:4,take:[1,0,0],give:[[0,0,8]]},
       {name:"Drop a tray at two tables",cost:1,take:[1,0,0],give:[[0,0,8],[0,2,6]]},
       {name:"Deliver one remaining kit by name",cost:1,take:[0,1,0],give:[[0,0,1]]}
     ]}
 }
 // Render the complete decision procedure. Partial branches must never be passed to a trial.
 function procedure(raw,p){
   const d=prepare(raw);verify(d,p);
   let out="";
   function add(t){out+=t}
   function visit(id){
     while(out.length<=600){
       const s=p.steps[id];
       if(s.action===-1){add("Finish");return}
       if(s.action===-2){
         const distinct=d.stocks.findIndex((_,j)=>new Set(s.possible.map(x=>x[j])).size===s.possible.length);
         const show=distinct<0?d.stocks.map((_,j)=>j):[distinct];
         add("Check "+show.map(i=>d.stocks[i].name).join(" / ")+" [");
         for(let h=0;h<s.next.length&&out.length<=600;h++){
           add((h?" | ":"")+show.map(i=>s.possible[h][i]).join("/")+" → ");visit(s.next[h])
         }
         add("]");return
       }
       let n=0;
       do{n++;id=p.steps[id].next[0]}while(p.steps[id].action===s.action);
       add(d.actions[s.action].name+(n>1?" × "+n:"")+". ")
     }
   }
   visit(0);return out.length>600?null:out
 }
 const version="action-policy-1";
 function save(d){
   const data=prepare(d),r=solve(data);
   return JSON.stringify({version,data,summary:summary(r)},null,2)
 }
 function summary(r){
   return {best:r.best,fixed:r.fixed,immediate:r.immediate?.cost??null,checks:r.few?.checks??null,minimal:r.minimal.map(p=>[p.mask,p.cost]),cuts:r.cuts}
 }
 function restore(t){
   assert(typeof t==="string"&&t.length<50000);
   const raw=JSON.parse(t);
   assert(raw?.version===version&&JSON.stringify(raw)===JSON.stringify(JSON.parse(save(raw.data))),"Cannot verify this file. Check the inputs and scores.");
   return raw.data
 }
 function testClaim(raw,i){
   const d=prepare(raw);
   int(i,0,d.actions.length-1,"Choose a step to test.");
   assert(!d.actions[i].off,"Use an available step.");
   const r=solve(d),without=r.minimal.find(p=>!(p.mask&1<<i));
   const reference=without?"Y":"N";
   const question=[
     "Given stocks in this order, with each triple showing [start, minimum target, capacity] "+JSON.stringify(d.stocks.map(s=>[s.start,s.min,s.cap]))+".",
     "A step [cost, take, outputs] consumes its take vector first and adds one output vector. Any listed outcome can occur each time. Use a step only if it can be paid from current stocks and all outputs fit capacity. Each step can repeat.",
     ...d.actions.flatMap((a,j)=>a.off||j===i?[]:["Step "+(j+1)+" "+JSON.stringify([a.cost,a.take,a.give])+"."]),
     "Only these steps are allowed. Stocks are hidden after acting. To learn the entire current stock at any point you may pay "+d.readCost+" units per inspection. You know the starting stock. No other feedback.",
     "Can you guarantee all targets simultaneously at or before a total cost of "+d.limit+", including inspections, for every sequence of outcomes? You may change steps based on inspections."
   ].join(" ");
   return {reference,question,source:without?"Verified a policy costing at most "+without.cost+" from allowed steps "+bits(d,without.mask).map(x=>x+1).join(", ")+".":"Exhaustive search found no guaranteed policy under these restrictions."}
 }
 const api={prepare,solve,verify,sample,bits,save,restore,summary,testClaim,procedure};
 if(node)module.exports=api;else window.ActionPolicy=api
})();
