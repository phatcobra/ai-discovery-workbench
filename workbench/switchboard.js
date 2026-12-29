// Synthesize a decision from a finite table before observing any reports.
;(()=>{
 "use strict";
 const node=typeof module==="object"&&module.exports;
 const N=node?require("./next-check"):window.NextCheck;
 const R=node?require("./probe-routes"):window.RouteTrial;
 const guard=(ok,msg="Inconsistent question plan.")=>{if(!ok)throw Error(msg)};
 const ids=(n,f)=>Array.from({length:n},(_,i)=>i).filter(f||(()=>true));
 const hubs=[..."BCDEFG"],pairs=hubs.flatMap((x,i)=>hubs.slice(i+1).map(y=>x+y));
 const edges=[..."BCD"].flatMap(a=>[..."EFG"].map(b=>a+b));
 const key=x=>x.normalize("NFKC").replace(/\p{Cf}/gu,"").replace(/\s+/g," ").trim().toLowerCase();
 function labels(xs,max){
   guard(Array.isArray(xs)&&xs.length<=max&&Array.from(xs).every(x=>typeof x==="string"&&x.length<=700&&key(x))&&
     new Set(xs.map(key)).size===xs.length,"Use distinct, visible names within each list.")
 }
 const bits=x=>{let n=0;for(;x;x&=x-1)n++;return n};
 const one=x=>31-Math.clz32(x&-x);
 function network(routes,kind,errors,all){
   guard(["single","any","xor","route"].includes(kind)&&[0,1].includes(errors));
   const qs=kind==="single"?hubs:kind==="route"?routes:pairs;
   const cases=all?["",...hubs,...pairs]:pairs;
   return {options:routes.map(p=>"S"+p+"T"),errors,questions:qs.map(p=>p.length===1?"Is "+p+" closed?":
     (kind==="xor"?"Is exactly one of ":"Is at least one of ")+p[0]+" and "+p[1]+" closed?"),
     situations:cases.map(c=>({name:c?c+" closed":"All open",
       answers:qs.map(p=>{const n=[...p].filter(h=>c.includes(h)).length;return +(kind==="xor"?n===1:n>0)}).join(""),
       scores:routes.map(p=>[...p].some(h=>c.includes(h))?"-":"+").join("")}))}
 }
 function road(kind="route",errors=1,all=false){
   return network(edges.filter(p=>R.check("S"+p+"T").ok),kind,errors,all)
 }
 function graph(mask){
   guard(Number.isInteger(mask)&&mask>=0&&mask<512);
   return network(edges.filter((p,i)=>mask&(1<<i)),"route",1,true)
 }
 // Use the existing table validator. Remove informational copies before
 // defining the measurement library. Two aliases cannot buy extra votes.
 function compose(input,op){
   const d=N.prepare(input),t=d.tests;
   guard(d.errors<=1,"Choose zero or one error for a one-use plan.");
   guard(t.length>0,"Add a yes/no check first.");
   guard(["single","any","xor","both"].includes(op),"Choose how to combine the checks.");
   guard(op==="single"||t.length>=2&&t.length<=6,"Combine 2–6 basic checks. Use individual readings for seven.");
   const columns=[],seen=new Set();
   function add(name,values){
     const code=values.join("");
     if(seen.has(code))return;
     seen.add(code);seen.add(values.map(v=>1-v).join(""));
     columns.push({name,values})
   }
   for(const [i,a] of t.entries()){
     if(op==="single")add(a.name,a.truth);
     else for(const b of t.slice(i+1)){
       const prefix=op==="xor"?"Exactly one yes":op==="both"?"Both yes":"At least one yes";
       add(prefix+"? ① "+a.name+" ② "+b.name,a.truth.map((v,j)=>
         +(op==="xor"?v!==b.truth[j]:op==="both"?v&&b.truth[j]:v||b.truth[j])))
     }
   }
   return {errors:d.errors,questions:columns.map(c=>c.name),options:d.options,
     situations:d.rows.map((r,i)=>({name:r.name,answers:columns.map(c=>c.values[i]).join(""),scores:r.scores.join("")}))}
 }
 // Opinions, names, popularity and previous answers never reach the optimizer.
 function project(input){
   const {options,questions,situations,errors}=input;
   labels(options,10);labels(questions,15);
   guard(Array.isArray(situations)&&situations.length>=1&&situations.length<=24&&[0,1].includes(errors));
   labels(Array.from(situations,r=>r?.name),24);
   const yes=questions.map(()=>0),pass=options.map(()=>0);
   for(const [j,{answers,scores}] of situations.entries()){
     guard(typeof answers==="string"&&answers.length===yes.length&&!/[^01]/.test(answers),"Enter every expected yes/no answer.");
     guard(typeof scores==="string"&&scores.length===pass.length&&!/[^+?!-]/.test(scores),"Check the outcome table.");
     yes.forEach((_,i)=>{if(answers[i]==="1")yes[i]|=1<<j});
     pass.forEach((_,i)=>{if(scores[i]==="+")pass[i]|=1<<j})
   }
   const all=(1<<situations.length)-1;
   guard(new Set(yes.map(y=>Math.min(y,all^y))).size===yes.length,"A check or its inverse is repeated.");
   return {all,yes,pass,errors}
 }
 // a and b are viable cases with zero and one mismatches respectively.
 function plan({all,yes,pass,errors}){
   const supported=m=>!m||pass.some(p=>!(m&~p));
   const choices=m=>m?ids(pass.length,i=>!(m&~pass[i])):[];
   const full=(1<<yes.length)-1;
   let work=0;
   function tick(){
     guard(++work<=3200000,"Search limit reached. Try fewer checks. No optimum reported.")
   }
   function after(a,b,y){
     return [a&y,(b&y)|(errors?a&~y:0)]
   }
   function fails(a,b,mask,out=0){
     tick();
     if(supported(a|b))return null;
     if(!mask)return {answers:ids(yes.length).map(i=>out>>i&1).join(""),
       rows:ids(24,i=>(a|b)&1<<i)};
     const i=one(mask),y=yes[i],rest=mask^(1<<i);
     return fails(...after(a,b,~y),rest,out)||fails(...after(a,b,y),rest,out|1<<i)
   }
   // Even all readings together can leave a set without a common choice.
   const witness=fails(all,0,full);
   if(witness)return {depth:null,tree:null,fixed:{size:null,count:0},witness};
   const fixed={size:null,count:0,examined:0,first:[]};
   for(let k=0;k<=yes.length;k++){
     fixed.atSize=0;
     for(let mask=0;mask<=full;mask++){
       if(bits(mask)!==k)continue;
       tick();fixed.examined++;fixed.atSize++;
       if(fails(all,0,mask))continue;
       if(!fixed.count)fixed.first=ids(yes.length,i=>mask&1<<i);
       fixed.count++
     }
     if(fixed.count){fixed.size=k;break}
   }
   // Full trees allow arbitrary labels below unreachable or settled nodes.
   // Each root-to-leaf path draws without replacement. The padded questions
   // affect the comparison count only and are never charged in replay.
   const totals=new Map();
   function every(n,d){
     if(!d)return 1n;
     const id=32*n+d;
     if(!totals.has(id))totals.set(id,BigInt(n)*every(n-1,d-1)**2n);
     return totals.get(id)
   }
   const zero={ways:0n},memo=new Map();
   function count(a,b,mask,d){
     tick();
     if(supported(a|b))return {ways:every(bits(mask),d)};
     if(!d)return zero;
     const id=[a,b,mask,d].join("/");
     if(memo.has(id))return memo.get(id);
     let ways=0n,ask,roots=[];
     for(let flags=mask;flags;flags&=flags-1){
       const i=one(flags),y=yes[i],rest=mask^(1<<i);
       const left=count(...after(a,b,~y),rest,d-1);
       if(!left.ways)continue;
       const right=count(...after(a,b,y),rest,d-1);
       if(!right.ways)continue;
       ways+=left.ways*right.ways;
       if(mask===full)roots.push(i);
       if(ask===undefined||yes[i]<yes[ask])ask=i
     }
     const result=ways?{ways,ask,roots}:zero;
     memo.set(id,result);
     return result
   }
   function build(a,b,mask,d){
     if(supported(a|b))return {picks:choices(a|b)};
     const {ask:i}=count(a,b,mask,d);
     guard(i!==undefined);
     const y=yes[i],rest=mask^(1<<i);
     return {ask:i,no:build(...after(a,b,~y),rest,d-1),yes:build(...after(a,b,y),rest,d-1)}
   }
   // Can all but the last measurement be collected in parallel? For each
   // candidate opening, test every feasible reply and synthesize a final check.
   function parallel(depth){
     const result={count:0,tried:0,first:[],tree:null};
     if(depth<2)return result;
     function batch(a,b,mask,rest){
       tick();
       if(!mask){
         if(!count(a,b,rest,1).ways)return null;
         return build(a,b,rest,1)
       }
       const i=one(mask),y=yes[i],tail=mask^(1<<i);
       const no=batch(...after(a,b,~y),tail,rest);
       if(!no)return null;
       const yesNode=batch(...after(a,b,y),tail,rest);
       return yesNode?{ask:i,no,yes:yesNode}:null
     }
     for(let mask=0;mask<=full;mask++){
       if(bits(mask)!==depth-1)continue;
       result.tried++;
       const tree=batch(all,0,mask,full^mask);
       if(!tree)continue;
       if(!result.count){result.first=ids(yes.length,i=>mask&1<<i);result.tree=tree}
       result.count++
     }
     return result
   }
   for(let depth=0;depth<=fixed.size;depth++){
     const c=count(all,0,full,depth);
     if(!c.ways)continue;
     return {depth,tree:build(all,0,full,depth),fixed,roots:c.roots||[],batch:parallel(depth),
       rarity:{working:String(c.ways),trees:String(every(yes.length,depth))}}
   }
   throw Error("Adaptive search disagrees with the fixed list.")
 }
 // Replay raw truth strings without the optimizer's bit masks or states.
 function examine(data,tree){
   const {errors,situations,questions}=data;
   const histories=[],byMistakes=[0,0,0];
   let distance=0,over=0,harm=0,abstained=0,example=null;
   for(const [row,s] of situations.entries()){
     function walk(node,log,wrong){
       if("picks" in node){
         const safe=node.picks.length>0&&node.picks.every(i=>s.scores[i]==="+");
         const entry={row,log,picks:node.picks};
         if(wrong<=errors){
           guard(safe,"An allowed report sequence has an unsupported recommendation.");
           histories.push(entry);byMistakes[wrong]++;distance=Math.max(distance,log.length)
         }else{
           over++;
           if(!node.picks.length)abstained++;
           else if(!safe){harm++;example??=entry}
         }
         return
       }
       const i=node.ask;
       guard(Number.isInteger(i)&&i>=0&&i<questions.length&&!log.some(x=>x.ask===i));
       const actual=Number(s.answers[i]);
       for(const flip of [0,1])if(wrong+flip<=errors+1)
         walk((actual^flip)?node.yes:node.no,[...log,{ask:i,actual,answer:actual^flip}],wrong+flip)
     }
     walk(tree,[],0)
   }
   return {histories,byMistakes,distance,over,harm,abstained,example}
 }
 function solve(input){
   const solution=plan(project(input));
   if(solution.tree){
     solution.audit=examine(input,solution.tree);
     guard(solution.audit.distance===solution.depth);
     if(solution.batch.tree){
       solution.batch.audit=examine(input,solution.batch.tree);
       guard(solution.batch.audit.distance===solution.depth)
     }
   }
   return solution
 }
 function replay(input,solution,log){
   guard(solution.tree&&Array.isArray(log),"Build a supported plan first.");
   let tree=solution.tree;
   const seen=new Set();
   for(const x of log){
     guard(tree.ask!==undefined&&x.ask===tree.ask&&[0,1].includes(x.answer),"Check the answer order.");
     guard(typeof x.source==="string"&&x.source.length<=300&&key(x.source)&&!seen.has(key(x.source)),
       "Use a different source for each answer.");
     seen.add(key(x.source));tree=x.answer?tree.yes:tree.no
   }
   const possible=ids(input.situations.length,j=>log.filter(x=>x.answer!==+input.situations[j].answers[x.ask]).length<=input.errors);
   const safe=possible.length?ids(input.options.length,i=>possible.every(j=>input.situations[j].scores[i]==="+")):[];
   if(tree.picks)guard(JSON.stringify(tree.picks)===JSON.stringify(safe));
   return {possible,safe,next:tree.ask??null}
 }
 // Only validated inputs can produce a saved result. Never trust a stored
 // answer, proof or path on load. Recompute it from the table and readings.
 function prepare(config){
   const {kind,op,errors}=config;
   if(kind==="road"){
     guard(typeof config.all==="boolean");
     return {config:{kind,op,errors,all:config.all},data:road(op,errors,config.all)}
   }
   if(kind==="graph")return {config:{kind,mask:config.mask},data:graph(config.mask)};
   guard(kind==="table");
   const table=N.prepare(config.table);
   return {config:{kind,op,table},data:compose(table,op)}
 }
 function run(config,parallel=null,log=[],demo=null){
   const x=prepare(config),result=solve(x.data);
   const batch=parallel===null?!!result.batch?.tree:parallel;
   guard(typeof batch==="boolean"&&(!batch||result.batch?.tree)&&Array.isArray(log)&&log.length<=15);
   const policy=batch?result.batch:result;
   if(policy.tree)replay(x.data,policy,log);
   else guard(!log.length);
   if(demo!==null){
     guard(x.config.kind!=="table"&&["example","failure"].includes(demo));
     const sample=example(policy,demo);
     guard(sample&&log.length===sample.log.length&&log.every((x,i)=>x.ask===sample.log[i].ask&&
       x.answer===sample.log[i].answer&&x.source==="Practice "+(i+1)),"Mismatched practice run.")
   }
   return {format:"single-use-checks-1",...x,result,batch,log:log.map(({ask,answer,source})=>({ask,answer,source})),demo}
 }
 function example(policy,type){
   const {audit}=policy;
   if(type==="failure")return audit.example;
   return audit.histories.find(x=>x.log.length===audit.distance&&x.log.some(y=>y.actual!==y.answer))||audit.histories[0]
 }
 function restore(text){
   guard(typeof text==="string"&&text.length<=3000000,"Choose a smaller plan.");
   const doc=JSON.parse(text);
   guard(doc.format==="single-use-checks-1");
   const fresh=run(doc.config,doc.batch,doc.log,doc.demo);
   guard(JSON.stringify(fresh)===JSON.stringify(doc),"The saved results or inputs have changed.");
   return fresh
 }
 const api=Object.freeze({road,graph,compose,project,solve,replay,examine,run,restore,example});
 if(node)module.exports=api;else window.Switchboard=api
})();
