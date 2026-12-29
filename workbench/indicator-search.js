// Numeric inputs only. A single binary instrument is fixed before any action.
;(()=>{
 "use strict";
 const node=typeof module==="object"&&module.exports;
 const K=node?require("./flow-kernel"):window.FlowKernel;
 const V=node?require("./indicator-verify"):window.IndicatorVerify;
 const int=(x,n)=>Number.isInteger(x)&&x>=0&&x<=n;
 const compare=(a,b)=>{for(let j=0;j<a.length;j++)if(a[j]!==b[j])return a[j]-b[j];return 0};
 function list(cap,allowed,patterns){
   const out=[];
   for(const i of allowed)for(let t=1;t<=cap[i];t++)out.push([i,null,0,t]);
   for(const i of allowed)for(const j of allowed)if(i<j){
     for(const sign of [-1,1]){
       const lo=sign===1?1:1-cap[j],hi=cap[i]+(sign===1?cap[j]:0);
       for(let t=lo;t<=hi;t++)out.push([i,j,sign,t])
     }
   }
   if(patterns)for(const i of allowed)for(let m=2;m<2**(cap[i]+1);m+=2)out.push([i,null,null,m]);
   return out
 }
 function solve(d,price,permitted=d.cap.map((_,i)=>i),patterns=true){
   K.cheap(d,[]);
   if(!int(price,60)||!Array.isArray(permitted)||new Set(permitted).size!==permitted.length||
      !Array.from(permitted).every(i=>int(i,d.cap.length-1)))throw Error("Check the available measurements and their cost.");
   const allowed=permitted.slice().sort((a,b)=>a-b),budget=d.base.limit;
   patterns=patterns&&allowed.every(i=>d.cap[i]<=8);
   const sensors=list(d.cap,allowed,patterns);
   const boundary=Error("Device limit reached. Try fewer actions, smaller capacities or a shorter budget. No conclusion was drawn.");
   let cells=0,links=0,ops=0,printed=0;
   const states=[],seen=new Map(),groups=new Map();
   function group(items){
     const ids=Array.from(items).sort((a,b)=>a-b);
     const id=ids.join(".");
     if(!groups.has(id)){
       links+=ids.length;
       if(groups.size>=24000||links>140000)throw boundary;
       groups.set(id,{id:groups.size,ids,moves:[],done:ids.every(i=>states[i].done)})
     }
     return groups.get(id)
   }
   function index(q){
     const name=q.join(",");
     if(!seen.has(name)){
       if(states.length>=9000)throw boundary;
       seen.set(name,states.length);states.push({q,moves:[],done:q.every((x,i)=>x>=d.base.min[i])})
     }
     return seen.get(name)
   }
   function next(id,k){
     const s=states[id],a=d.moves[k];
     if(s.moves[k]===undefined){
       const left=s.q.map((x,i)=>x-a.take[i]);
       s.moves[k]=null;
       if(left.every(x=>x>=0)){
         const after=a.give.map(v=>left.map((x,i)=>x+v[i]));
         if(after.every(q=>q.every((x,i)=>x<=d.cap[i])))s.moves[k]=after.map(index)
       }
     }
     return s.moves[k]
   }
   function advance(g,k){
     if(g.moves[k]===undefined){
       const out=new Set();
       for(const id of g.ids){
         const n=next(id,k);
         if(!n)return g.moves[k]=null;
         for(const child of n)out.add(child)
       }
       g.moves[k]=group(out)
     }
     return g.moves[k]
   }
   // Reachable by some legal path with perfect information and free observations.
   // This superset describes responses. The solver cannot see a hidden state.
   function statesByTime(){
     const layers=Array.from({length:budget+1},()=>new Set()),found=new Set();
     layers[0].add(index(d.base.start));
     for(let t=0;t<=budget;t++)for(const id of layers[t]){
       if(found.has(id))continue;
       found.add(id);
       for(const [k,m] of d.moves.entries())if(t+m.cost<=budget)
         for(const child of next(id,k)||[])layers[t+m.cost].add(child)
     }
   }
   function signal([i,j,sign,t]){
     return states.map(({q})=>sign===null?(t>>q[i])&1:+(q[i]+(sign===0?0:sign*q[j])>=t))
   }
   function run(sensor,answers){
     const cache=new Map(),splits=new Map();
     function split(g){
       if(!splits.has(g.id)){
         let branches;
         if(sensor==="full"){
           branches=g.ids.slice().sort((a,b)=>compare(states[a].q,states[b].q)).map(id=>group([id]))
         }else{
           const parts=[[],[]];
           for(const id of g.ids)parts[answers[id]].push(id);
           branches=parts.every(p=>p.length)?parts.map(group):[]
         }
         splits.set(g.id,branches)
       }
       return splits.get(g.id)
     }
     function choices(g){
       if(sensor!=="adaptive")return [{branches:split(g)}];
       if(!splits.has(g.id)){
         const tests=[];
         for(const i of allowed){
           const values=[...new Set(g.ids.map(id=>states[id].q[i]))].sort((a,b)=>a-b);
           for(const t of values.slice(1)){
             if((ops+=g.ids.length)>4000000)throw boundary;
             const parts=[[],[]];
             for(const id of g.ids)parts[+(states[id].q[i]>=t)].push(id);
             tests.push({branches:parts.map(group),query:[i,null,0,t]})
           }
         }
         splits.set(g.id,tests)
       }
       return splits.get(g.id)
     }
     // Sorted by increasing worst reads, strictly decreasing worst cost.
     function visit(g,time,depth){
       const key=g.id*61+time;
       if(cache.has(key))return cache.get(key);
       if(++cells>900000||depth>160)throw boundary;
       const best=new Map();
       function propose(cost,reads,op,children,query){
         if(++ops>4000000)throw boundary;
         const old=best.get(reads);
         if(!old||cost<old.cost)best.set(reads,{g,cost,reads,op,children,query})
       }
       if(g.done)propose(0,0,-1,[]);
       else if(time>0){
         for(const [k,m] of d.moves.entries()){
           if(m.cost>time)continue;
           const a=advance(g,k);
           if(!a||a===g)continue;
           for(const sub of visit(a,time-m.cost,depth+1))
             propose(sub.cost+m.cost,sub.reads,k,[sub])
         }
         if(sensor!=="none"&&g.ids.length>1&&price<=time)for(const {branches,query} of choices(g)){
           const parts=[];
           for(const b of branches){
             const front=visit(b,time-price,depth+1);
             if(!front.length)break;
             parts.push(front)
           }
           if(parts.length&&parts.length===branches.length){
             // With r reads left each child may independently use up to r.
             const counts=[...new Set(parts.flatMap(front=>front.map(p=>p.reads)))].sort((a,b)=>a-b);
             const pos=parts.map(()=>0);
             for(const r of counts){
               if(parts.some(f=>f[0].reads>r))continue;
               if((ops+=parts.length)>4000000)throw boundary;
               const kids=parts.map((f,i)=>{
                 while(f[pos[i]+1]?.reads<=r)pos[i]++;
                 return f[pos[i]]
               });
               propose(price+Math.max(...kids.map(p=>p.cost)),r+1,-2,kids,query)
             }
           }
         }
       }
       const front=[];
       for(const p of [...best.values()].sort((a,b)=>a.reads-b.reads))
         if(!front.length||p.cost<front.at(-1).cost)front.push(p);
       cache.set(key,front);return front
     }
     function encode(p){
       const ids=new Map(),steps=[];
       function save(x){
         if(ids.has(x))return ids.get(x);
         if((printed+=1+x.g.ids.length)>95000)throw boundary;
         const k=steps.length;ids.set(x,k);
         const step={worlds:x.g.ids.map(i=>states[i].q).sort(compare),op:x.op,next:[]};
         if(x.query)step.query=x.query;
         steps.push(step);step.next=x.children.map(save);return k
       }
       save(p);
       const plan={cost:p.cost,reads:p.reads,steps};
       V.verify(d,price,sensor,plan,allowed);return plan
     }
     return visit(group([0]),budget,0).map(encode)
   }
   try{
     statesByTime();
     if(states.length*sensors.length>2000000)throw boundary;
     const rows=[];
     for(const sensor of ["none","full","adaptive",...sensors]){
       const answers=Array.isArray(sensor)?signal(sensor):null;
       const front=run(sensor,answers);
       rows.push({sensor,front,answers:answers?answers.join(""):null})
     }
     return {status:"complete",d,price,allowed,patterns,states:states.map(x=>x.q),rows}
   }catch(e){
     if(e!==boundary)throw e;
     return {status:"unknown",reason:e.message}
   }
 }
 const family=x=>typeof x==="string"?x:x[2]===null?"pattern":x[2]===0?"axis":"pair";
 const responseKey=bits=>bits.startsWith("0")?bits:Array.from(bits,b=>b==="1"?"0":"1").join("");
 // Compare actual action and observation trees on this problem. Swapping the
 // names of yes and no, even at only one read, changes no physical decision.
 function classes(plans){
   const nodes=new Map();
   return plans.map(plan=>{
     const seen=new Map();
     function visit(k){
       if(seen.has(k))return seen.get(k);
       const {op,next,worlds}=plan.steps[k],kids=next.map(visit).sort((x,y)=>x-y);
       const key=JSON.stringify([worlds,op,kids]);
       if(!nodes.has(key))nodes.set(key,nodes.size);
       seen.set(k,nodes.get(key));return seen.get(k)
     }
     return visit(0)
   })
 }
 function stats(run,kind,cap=Infinity){
   if(run.status!=="complete")throw Error("Search incomplete.");
   const rows=run.rows.filter(r=>family(r.sensor)===kind||kind==="pair"&&family(r.sensor)==="axis");
   const available=rows.flatMap(row=>row.front.filter(p=>p.reads<=cap).map(plan=>({row,plan})));
   available.sort((a,b)=>a.plan.cost-b.plan.cost||a.plan.reads-b.plan.reads);
   const cost=available[0]?.plan.cost??null;
   const wins=available.filter(x=>x.plan.cost===cost);
   const distinct=xs=>new Set(xs.map(r=>r.answers===null?"":responseKey(r.answers))).size;
   const ids=classes(wins.map(x=>x.plan)),representatives=[...new Set(ids)].map(id=>wins[ids.indexOf(id)]);
   return {cost,all:rows.length,distinct:distinct(rows),won:wins.length,distinctWon:distinct(wins.map(x=>x.row)),representatives,
     wins,available}
 }
 const api=Object.freeze({solve,stats,family,classes});
 if(node)module.exports=api;else window.IndicatorSearch=api
})();
