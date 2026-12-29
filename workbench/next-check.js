// A proposed favorite is visible only to the separate counterexample check.
;(()=>{
 "use strict";
 const node=typeof module==="object"&&module.exports;
 const ok=(v,m)=>{if(!v)throw Error(m)};
 const key=s=>s.normalize("NFKC").replace(/\p{Cf}/gu,"").toLowerCase().replace(/\s+/gu," ").trim();
 const text=(s,n=300)=>typeof s==="string"&&s.length<=n&&key(s);
 const arr=(a,lo,hi)=>Array.isArray(a)&&a.length>=lo&&a.length<=hi;
 function names(a,lo,hi,field){
   ok(arr(a,lo,hi)&&Array.from(a).every(x=>text(x))&&new Set(a.map(key)).size===a.length,
     "Use "+lo+"–"+hi+" different "+field+" names, up to 300 characters each.");
   return a.map(x=>x.trim())
 }
 const bits=(n,f)=>Array.from({length:n},(_,i)=>i).filter(i=>f&(1<<i));
 function prepare(data){
   ok(text(data?.goal,1800),"Enter the goal.");
   const options=names(data.options,1,10,"option"),rows=data.rows;
   ok(arr(rows,1,24),"Use 1–24 situations.");
   names(Array.from(rows,r=>r?.name),1,24,"situation");
   const checked=rows.map(r=>{
     ok(text(r.source,900),"Give a source for each situation.");
     ok(arr(r.scores,options.length,options.length)&&Array.from(r.scores).every(v=>["+","-","?","!"].includes(v)),
         "Use one mark per option in each situation.");
     return {name:r.name.trim(),source:r.source.trim(),scores:r.scores.slice()}
   });
   const tests=data.tests;
   ok(arr(tests,0,7),"Use up to seven yes/no checks.");
   if(tests.length)names(Array.from(tests,t=>t?.name),1,7,"check");
   const clean=tests.map(t=>{
     ok(arr(t.truth,rows.length,rows.length)&&Array.from(t.truth).every(b=>b===1||b===0),
      "Mark yes or no for every check in every situation. Leave out checks you cannot predict.");
     return {name:t.name.trim(),truth:t.truth.slice()}
   });
   ok([0,1,2].includes(data.errors),"Select a valid error allowance.");
   return {goal:data.goal.trim(),options,rows:checked,tests:clean,errors:data.errors}
 }
 function compile(input){
   const data=prepare(input),{rows,tests,options,errors}=data,n=rows.length,k=tests.length;
   const all=(1<<n)-1,full=(1<<k)-1;
   const wins=options.map((_,i)=>rows.reduce((v,r,j)=>v|((r.scores[i]==="+")<<j),0));
   const yes=tests.map(t=>t.truth.reduce((v,b,i)=>v|(b<<i),0));
   // Bit sets by remaining allowance, from two (twice) down to none (spent).
   const start=()=>({twice:errors===2?all:0,fresh:errors===1?all:0,spent:errors?0:all,available:full});
   const viable=s=>s.twice|s.fresh|s.spent;
   const safe=s=>viable(s)?wins.flatMap((v,i)=>viable(s)&~v?[]:[i]):[];
   const optionsLeft=s=>bits(n,viable(s));
   const choices=s=>bits(k,s.available).filter(i=>(yes[i]&viable(s))&&(~yes[i]&viable(s)));
   function step(s,q,answer){
     ok(Number.isInteger(q)&&q>=0&&q<k&&(s.available&(1<<q))&&[0,1,null].includes(answer),"Invalid check.");
     if(answer===null)return {...s,available:s.available&~(1<<q)};
     const agree=answer?yes[q]:~yes[q];
     return {twice:s.twice&agree,fresh:(s.fresh&agree)|(s.twice&~agree),
       spent:(s.spent&agree)|(s.fresh&~agree),available:s.available}
   }
   function obstacle(s){
     const groups=new Map();
     for(const i of optionsLeft(s)){
       const mask=tests.reduce((m,t,q)=>m|((t.truth[i]<<q)&s.available),0);
       groups.set(mask,(groups.get(mask)||0)|(1<<i))
     }
     for(const m of groups.values())if(wins.every(v=>m&~v))return bits(n,m);
     return []
   }
   const memo=new Map();
   function solve(s){
     if(!viable(s))return {depth:null,question:null,reason:"contradiction"};
     if(wins.some(v=>!(viable(s)&~v)))return {depth:0,question:null};
     const id=(s.fresh*2**24+s.spent)+":"+(s.twice*128+s.available);
     if(memo.has(id))return memo.get(id);
     let depth=Infinity,question=null;
     // Every split decreases 3|twice|+2|fresh|+|spent| on both branches.
     // A nonsplit can always leave the state unchanged.
     for(const q of choices(s)){
       const left=solve(step(s,q,0)).depth;
       if(left===null||left+1>=depth)continue;
       const right=solve(step(s,q,1)).depth;
       if(right!==null&&1+Math.max(left,right)<depth){
         depth=1+Math.max(left,right);question=q
       }
     }
     const result=question===null?{depth:null,question:null,reason:"insufficient"}:{depth,question};
     memo.set(id,result);return result
   }

   // Enumerate neighborhoods of transcripts up through the error allowance.
   // Each such neighborhood must have a common successful choice.
   function fixed(){
     if(obstacle(start()).length)return {depth:null};
     const masks=rows.map((_,i)=>tests.reduce((m,t,q)=>m|(t.truth[i]<<q),0));
     const weight=new Uint8Array(1<<k),times=Array(k).fill(0),cap=2*errors+1;
     const diff=masks.map(a=>yes.map((v,q)=>(a>>q)&1?~v:v));
     const supported=m=>wins.some(v=>!(m&~v));
     function works(){
       for(let m=1;m<=full;m++){
         const b=m&-m;
         weight[m]=weight[m^b]+times[31-Math.clz32(b)]
       }
       for(let i=0;i<n;i++){
         const a=masks[i],delta=diff[i];
         let exact=0,near=0,two=0,three=0,four=0;
         for(let j=0;j<n;j++){
           const distance=weight[a^masks[j]];
           if(!distance)exact|=1<<j;
           else if(distance===1)near|=1<<j;
           else if(distance===2)two|=1<<j
           else if(distance===3)three|=1<<j
           else if(distance===4)four|=1<<j
         }
         if(errors===2){
           const pair=near|two;
           if(!supported(exact|pair))return false;
           if(!(three|four))continue;
           // Flipping one answer changes distance by -1 for rows that
           // differ there and +1 for the others. Apply twice for a pair.
           for(let q=0;q<k;q++)if(times[q]){
             const x=delta[q];
             if(!supported(exact|near|((two|three)&x)))return false;
             for(let r=0;r<=q;r++)if(times[r]>(q===r?1:0)){
               const y=delta[r];
               if(!supported(exact|(pair&(x|y))|((three|four)&x&y)))return false
             }
           }
           continue
         }
         if(!supported(exact|(errors?near:0)))return false;
         if(errors&&two)for(let q=0;q<k;q++)if(times[q]){
           const other=(a>>q)&1?~yes[q]:yes[q];
           if(!supported(exact|((near|two)&other)))return false
         }
       }
       return true
     }
     let best=null,ties=0;
     function fill(i,left){
       if(left<0||left>cap*(k-i))return;
       if(i===k){if(works()){best??=times.slice();ties++}return}
       for(let c=0;c<=cap;c++){times[i]=c;fill(i+1,left-c)}
     }
     for(let d=0;d<=cap*k;d++){fill(0,d);if(best)return {depth:d,times:best,ties}}
     throw Error("Failed to reproduce a supported plan.")
   }
   function replay(log){
     ok(arr(log,0,64),"Invalid check record.");
     let state=start();
     const used=new Set(),events=[],origins=new Map();
     for(const e of log){
       const ask=solve(state);
       ok(ask.question!==null&&e?.q===ask.question&&[null,0,1].includes(e.answer),"Check order or answer changed.");
       ok(text(e.source,300),"Note the reading or source before recording it.");
       ok(!used.has(key(e.source)),"Use a fresh observation. This source note was already used.");
       const event={q:e.q,answer:e.answer,source:e.source.trim()};
       used.add(key(e.source));
       if(e.from!==undefined){
         ok(e.answer!==null&&Number.isInteger(e.from)&&origins.has(e.from),"Choose an earlier original source.");
         event.from=e.from
       }
       if(e.answer===null)state=step(state,e.q,null);
       else{
         const index=event.from??events.length;
         // Each origin can be mistaken about any number of checks.
         // Assign the union of all its incompatible worlds ONE strike.
         const mask=e.answer?~yes[e.q]:yes[e.q];
         origins.set(index,(origins.get(index)||0)|(all&mask));
         state={...start(),available:state.available};
         for(const bad of origins.values()){
           const {twice,fresh,spent}=state;
           state.twice=twice&~bad;state.fresh=(fresh&~bad)|(twice&bad);
           state.spent=(spent&~bad)|(fresh&bad)
         }
       }
       events.push(event)
     }
     const next=solve(state);
     const sources=Array.from(origins,([index,bad])=>({index,refuted:bad===all}));
     return {events,sources,state,next,possible:optionsLeft(state),safe:safe(state),obstacle:next.depth===null?obstacle(state):[]}
   }
   function challenge(state,i){
     ok(Number.isInteger(i)&&i>=0&&i<options.length,"Select a proposed option.");
     const possible=optionsLeft(state),groups={};
     for(const mark of ["+","-","?","!"])groups[mark]=possible.filter(j=>rows[j].scores[i]===mark);
     return groups
   }
   return {data,start,step,solve,safe,choices,optionsLeft,obstacle,fixed,replay,challenge}
 }
 function fromComparison(d,team){
   ok(arr(team,1,d.limit)&&new Set(team).size===team.length&&team.every(i=>Number.isInteger(i)&&i>=0&&i<d.options.length),"Invalid available choices.");
   return prepare({goal:d.goal,options:team.map(i=>d.options[i]),errors:1,tests:[],
     rows:d.situations.map(r=>({name:r.name,source:r.source,scores:team.map(i=>r.scores[i])}))})
 }
 function courier(errors=1){
   const R=node?require("./probe-routes"):window.RouteTrial;
   const hubs=[..."BCDEFG"],options=[..."BCD"].flatMap(a=>[..."EFG"].map(b=>"S"+a+b+"T")).filter(c=>R.check(c).ok);
   const closed=["",...hubs,...hubs.flatMap((h,i)=>hubs.slice(i+1).map(j=>h+j))];
   return prepare({goal:"Deliver within 12 minutes without hub A. At most two of B–G are closed. Conditions stay fixed.",errors,options,
     rows:closed.map(c=>({name:c?"Closed · "+[...c].join(" and "):"All open",
       source:"Simulated courier map and stated closures",scores:options.map(route=>[...c].some(h=>route.includes(h))?"-":"+")})),
     tests:hubs.map(h=>({name:"Is hub "+h+" open?",truth:closed.map(c=>Number(!c.includes(h)))}))})
 }
 function kits(errors=1){
   const acts=["Pottery","Paper crafts","Chess","Puzzles","Cooking"];
   const sets=acts.flatMap((a,i)=>acts.slice(i+1).map((b,j)=>[i,i+1+j]));
   return prepare({goal:"Bring two kits to cover the booked activity. Exactly one of five activities is booked.",errors,
     options:sets.map(s=>s.map(i=>acts[i]).join(" + ")),
     rows:acts.map((name,i)=>({name,source:"Practice booking sheet",scores:sets.map(s=>s.includes(i)?"+":"-")})),
     tests:[{name:"Is Room 1 booked?",truth:[1,1,0,0,0]},{name:"Is Room 2 booked?",truth:[0,0,1,1,0]},
       {name:"Is the water cart requested?",truth:[1,0,0,0,1]}]})
 }
 // Select only measured passes. Enumerate short streams to show how a
 // violated error assumption changes the outcome. Pad unused positions.
 function stress(game){
   const {rows,tests}=game.data,length=game.solve(game.start()).depth;
   if(length===null)return null;
   const sets=[[],...Array.from({length},(_,i)=>[i])];
   for(let i=0;i<length;i++)for(let j=0;j<i;j++)sets.push([j,i]);
   if(game.data.errors===2)for(let k=2;k<length;k++)for(let j=1;j<k;j++)for(let i=0;i<j;i++)sets.push([i,j,k]);
   const summary=Array.from({length:game.data.errors===2?4:3},()=>({pass:0,fail:0,unused:0,example:null}));
   for(const [i,row] of rows.entries())for(const flips of sets){
     let s=game.start(),q;const path=[];
     while((q=game.solve(s).question)!==null){
       const truth=tests[q].truth[i],answer=truth^Number(flips.includes(path.length));
       path.push({q,truth,answer});s=game.step(s,q,answer)
     }
     const bucket=summary[flips.length],choice=game.safe(s)[0];
     if(flips.some(t=>t>=path.length)){bucket.unused++;continue}
     if(row.scores[choice]==="+")bucket.pass++;
     else {bucket.fail++;bucket.example??={i,path,choice}}
   }
   return summary
 }
 function roster(doc){
   const family=node?require("./family-engine"):window.FamilyStudy;
   const all=courier(),votes=new Map(all.options.map(o=>[o,0]));
   const teams=Object.keys(doc.plan.models).map(key=>{
     const team=family.entries(doc,key,"routes").map(r=>r.code);
     for(const o of team){ok(votes.has(o),"Unexpected route.");votes.set(o,votes.get(o)+1)}
     const gaps=all.rows.filter(r=>!team.some(o=>r.scores[all.options.indexOf(o)]==="+"));
     let depth=null;
     if(!gaps.length){
       const game=compile({...all,options:team,rows:all.rows.map(r=>({...r,scores:team.map(o=>r.scores[all.options.indexOf(o)])}))});
       depth=game.solve(game.start()).depth
     }
     return {key,name:doc.plan.models[key][0],team,gaps:gaps.map(r=>r.name),depth}
   });
   const order=[...votes].sort((a,b)=>b[1]-a[1]);
   const top=order.slice(0,3).map(([o])=>o);
   const lost=all.rows.filter(r=>!top.some(o=>r.scores[all.options.indexOf(o)]==="+")).map(r=>r.name);
   // Same budget of three routes as the popularity comparison.
   const trios=[];
   for(let mask=1;mask<128;mask++){
     const idx=bits(7,mask);
     if(idx.length!==3||!all.rows.every(r=>idx.some(i=>r.scores[i]==="+")))continue;
     trios.push(idx.map(i=>all.options[i]))
   }
   return {teams,order,lost,trios}
 }
 // Independent random question choice at each history. Success demands
 // a policy that works down BOTH branches, not a single lucky traversal.
 function randomCourier(errors){
   const g=compile(courier(errors)),cache=new Map();
   function chance(s,d){
     if(g.safe(s).length)return 1;
     if(!d||g.solve(s).depth>d)return 0;
     const id=[s.twice,s.fresh,s.spent,d].join();
     if(cache.has(id))return cache.get(id);
     const split=g.choices(s);
     let sum=0;
     for(const q of split)sum+=chance(g.step(s,q,0),d-1)*chance(g.step(s,q,1),d-1);
     cache.set(id,sum/split.length);
     return cache.get(id)
   }
   return chance(g.start(),g.solve(g.start()).depth)
 }
 // Replay the former two-error positions and the same true closures.
 // The adaptive policies may ask different questions or stop earlier.
 function paired(){
   const old=compile(courier(1)),now=compile(courier(2));
   const result={both:0,rescued:0,lost:0,neither:0,bySix:0,bySixWrong:0,oldQueries:0,newQueries:0,early:0};
   function run(g,i,first,second){
     let s=g.start(),q,count=0;
     while((q=g.solve(s).question)!==null){
       const a=g.data.tests[q].truth[i]^Number(count===first||count===second);
       s=g.step(s,q,a);count++
     }
     return {pass:g.data.rows[i].scores[g.safe(s)[0]]==="+",count}
   }
   const limit=old.solve(old.start()).depth;
   old.data.rows.forEach((row,i)=>{
     for(let b=1;b<limit;b++)for(let a=0;a<b;a++){
       const orig=run(old,i,a,b);if(orig.count<=b)continue;
       const next=run(now,i,a,b);
       result[orig.pass?next.pass?"both":"lost":next.pass?"rescued":"neither"]++;
       result.early+=Number(next.count<=b);
       result.oldQueries+=orig.count;result.newQueries+=next.count;
       if(next.count<=limit)result[next.pass?"bySix":"bySixWrong"]++
     }
   });
   return result
 }
 const api={prepare,compile,fromComparison,courier,kits,stress,roster,randomCourier,paired};
 if(node)module.exports=api;else window.NextCheck=api
})();
