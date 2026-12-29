// Bounded integer flows. Only the numeric contract crosses this boundary.
// No proposal, code string, source label or score is part of the generator.
;(()=>{
 "use strict";
 const check=(condition,why="Invalid numeric flow contract.")=>{if(!condition)throw Error(why)};
 const integer=(x,lo,hi)=>Number.isInteger(x)&&lo<=x&&x<=hi;
 const array=(a,lo,hi)=>Array.isArray(a)&&integer(a.length,lo,hi);
 const record=(v,n)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===n;
 function vector(x,cap){
   check(array(x,cap.length,cap.length));
   for(let i=0;i<x.length;i++)check(integer(x[i],0,cap[i]))
 }
 function scenario(d,s){
   check(record(s,3)&&integer(s.limit,0,60));
   vector(s.start,d.cap);vector(s.min,d.cap)
 }
 function contract(d){
   check(record(d,3)&&array(d.cap,1,8)&&array(d.moves,0,8));
   for(const c of d.cap)check(integer(c,1,99));
   scenario(d,d.base);
   for(const a of d.moves){
     check(record(a,3)&&integer(a.cost,1,60)&&array(a.give,1,2));
     for(const v of [a.take,...a.give]){
       check(array(v,d.cap.length,d.cap.length));
       for(const q of v)check(integer(q,0,99))
     }
   }
 }
 function syntax(d,w){
   if(!array(w,0,6))return false;
   for(const id of w)if(!integer(id,0,d.moves.length-1))return false;
   return true
 }
 // For a target box B, PRE(B) = [take,cap] intersected with
 // (B + take - give) for EVERY allowed outcome. This is a box again.
 // Used only for reverse construction. Forward verification has its own interpreter.
 const target=d=>({lo:d.base.min.slice(),hi:d.cap.slice(),cost:0});
 function prepend(d,i,box){
   if(!box)return null;
   const a=d.moves[i],lo=a.take.slice(),hi=d.cap.slice();
   for(const v of a.give)for(let j=0;j<lo.length;j++){
     const offset=a.take[j]-v[j];
     lo[j]=Math.max(lo[j],box.lo[j]+offset);
     hi[j]=Math.min(hi[j],box.hi[j]+offset);
     if(lo[j]>hi[j])return null
   }
   return {lo,hi,cost:a.cost+box.cost}
 }
 function preimage(d,w){
   contract(d);check(syntax(d,w),"Invalid move sequence.");
   let box=target(d);
   for(let i=w.length-1;i>=0&&box;i--)box=prepend(d,w[i],box);
   return box
 }
 function fits(s,b){
   return !!b&&b.cost<=s.limit&&s.start.every((x,j)=>x>=b.lo[j]&&x<=b.hi[j])
 }
 // Adversarial controls. A greedy planner credits only a favorable branch.
 // It can be right by accident. Score it and its mutations like every other word.
 function controls(d,n){
   const plan=[];
   let q=d.base.start,budget=d.base.limit;
   const loss=v=>v.reduce((s,x,j)=>s+Math.max(0,d.base.min[j]-x),0);
   for(let t=0;t<n&&loss(q)>0;t++){
     let best=null;
     for(const [id,a] of d.moves.entries()){
       if(a.cost>budget||a.take.some((x,j)=>x>q[j]))continue;
       for(const v of a.give){
         const next=q.map((x,j)=>x-a.take[j]+v[j]);
         if(next.some((x,j)=>x>d.cap[j]))continue;
         const gap=loss(next);
         if(!best||gap<best.gap||gap===best.gap&&a.cost<best.cost)best={id,gap,next,cost:a.cost}
       }
     }
     if(!best)break;
     plan.push(best.id);q=best.next;budget-=best.cost
   }
   if(!plan.length)return d.moves.length?[[],[0],[d.moves.length-1]]:[[]];
   return [plan,plan.slice(0,-1),plan.slice().reverse(),[...plan,plan.at(-1)]]
 }
 function generate(d,depth){
   contract(d);check(integer(depth,1,4),"Use a depth from one to four.");
   const ordinary=[],reverse=[],stats={depth,branches:0,exactWords:0,exactFeasible:0,
     extensionWords:0,extensionFeasible:0,reverseFeasible:0};
   function forward(prefix){
     ordinary.push(prefix);
     if(prefix.length+1<depth)for(let i=0;i<d.moves.length;i++)forward([...prefix,i])
   }
   function backward(suffix,box){
     if(suffix.length===depth){
       stats.exactWords++;
       if(fits(d.base,box))stats.exactFeasible++;
       reverse.push(suffix)
     }
     if(suffix.length===depth+1){
       // At most 8**5 leaves. These are generator states. Only proved
       // extensions are emitted in addition to the complete bounded pool.
       stats.extensionWords++;
       if(fits(d.base,box)){stats.extensionFeasible++;reverse.push(suffix)}
       return
     }
     for(let i=0;i<d.moves.length;i++){
       stats.branches++;
       backward([i,...suffix],prepend(d,i,box))
     }
   }
   forward([]);backward([],target(d));
   stats.reverseFeasible=stats.exactFeasible+stats.extensionFeasible;
   return {ordinary,reverse,decoy:controls(d,depth+1),stats}
 }
 function cheap(d,w){
   contract(d);
   if(!syntax(d,w))return "syntax";
   // Necessary conditions only. Different coordinates may get their optimistic
   // maxima from mutually exclusive outcomes. Never infer success from this.
   let cost=0;
   const q=d.base.start.slice();
   for(const i of w){
     const a=d.moves[i];cost+=a.cost;
     if(cost>d.base.limit)return "budget";
     for(let j=0;j<q.length;j++)q[j]+=Math.max(a.give[0][j],(a.give[1]||a.give[0])[j])-a.take[j]
   }
   return q.some((x,j)=>x<d.base.min[j])?"supply":""
 }
 // Bytecode is data. APPLY,i references move i in the locked contract and
 // cannot provide altered amounts, costs or alternate outcomes. HALT is final.
 const APPLY=1,HALT=0;
 function compile(d,w){
   contract(d);check(syntax(d,w),"Invalid move sequence.");
   const code=[];
   for(const i of w)code.push(APPLY,i);
   code.push(HALT);return code
 }
 function verify(d,program,s){
   contract(d);scenario(d,s);
   const invalid="Invalid flow bytecode.";
   check(array(program,1,13)&&program.length%2===1&&program.at(-1)===HALT,invalid);
   let cost=0,paths=1;
   const ops=[];
   for(let pc=0;pc<program.length-1;pc+=2){
     check(program[pc]===APPLY&&integer(program[pc+1],0,d.moves.length-1),invalid);
     const move=d.moves[program[pc+1]];
     ops.push(move);cost+=move.cost;paths*=move.give.length
   }
   // Replay every reachable prefix, retaining multiplicity. Paths stopped
   // by a physical violation count as failed, even if another outcome works.
   let reachable=[s.start],short=false,overflow=false;
   for(const a of ops){
     const next=[];
     for(const v of reachable){
       if(a.take.some((x,j)=>v[j]<x)){short=true;continue}
       for(const give of a.give){
         const q=v.map((x,j)=>x-a.take[j]+give[j]);
         if(q.some((x,j)=>x>d.cap[j])){overflow=true;continue}
         next.push(q)
       }
     }
     reachable=next
   }
   const completed=reachable.length,low=completed?reachable[0].slice():null,high=completed?low.slice():null;
   for(const q of reachable)for(let j=0;j<q.length;j++){
     low[j]=Math.min(low[j],q[j]);high[j]=Math.max(high[j],q[j])
   }
   const reason=cost>s.limit?"budget":short?"stock":overflow?"capacity":
     low.some((x,j)=>x<s.min[j])?"target":"";
   return {pass:!reason,reason,cost,paths,completed,low,high}
 }
 const api=Object.freeze({generate,preimage,cheap,compile,verify});
 if(typeof module==="object"&&module.exports)module.exports=api;else window.FlowKernel=api
})();
