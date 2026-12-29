// Replay the entire plan. Every branch must be legal for every hidden quantity
// consistent with its history. Branches are permitted only at a paid read.
;(()=>{
 "use strict";
 const K=typeof module==="object"&&module.exports?require("./flow-kernel"):window.FlowKernel;
 const check=b=>{if(!b)throw Error("Invalid instrument or plan. Check every branch.")};
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 function instrument(c,s){
   if(s==="full"||s==="none"||s==="adaptive")return;
   check(Array.isArray(s)&&s.length===4);
   const [i,j,sign,t]=s;
   check(Number.isInteger(i)&&i>=0&&i<c.length&&Number.isInteger(t));
   if(sign===null)check(j===null&&c[i]<=8&&t>0&&t%2===0&&t<2**(c[i]+1));
   else if(sign===0)check(j===null&&t>=1&&t<=c[i]);
   else check((sign===1||sign===-1)&&Number.isInteger(j)&&j>i&&j<c.length&&
     t>Math.min(0,sign*c[j])&&t<=c[i]+Math.max(0,sign*c[j]))
 }
 function answer([i,j,sign,t],q){
   if(sign===null)return Math.floor(t/(2**q[i]))%2;
   if(sign===1)return +(q[i]>=t-q[j]);
   if(sign===-1)return +(q[i]>=t+q[j]);
   return +(q[i]>=t)
 }
 function sorted(rows){
   const unique=Array.from(new Map(rows.map(x=>[x.join(","),x])).values());
   return unique.sort((a,b)=>{
     const k=a.findIndex((v,i)=>v!==b[i]);return k===-1?0:a[k]-b[k]
   })
 }
 function verify(d,price,sensor,plan,allowed=d.cap.map((_,i)=>i)){
   K.cheap(d,[]);instrument(d.cap,sensor);
   if(Array.isArray(sensor))check(allowed.includes(sensor[0])&&(sensor[1]===null||allowed.includes(sensor[1])));
   check(Number.isInteger(price)&&price>=0&&price<=60);
   check(Array.isArray(plan.steps)&&plan.steps.length&&plan.steps.length<=95000);
   const seen=new Map();
   function visit(id,belief,depth){
     check(Number.isInteger(id)&&id>=0&&id<plan.steps.length&&depth<=161);
     const item=plan.steps[id],{op,next,worlds}=item;
     if(sensor!=="adaptive"||op!==-2)check(item.query===undefined);
     check(Array.isArray(next)&&belief.length&&same(worlds,belief));
     if(seen.has(id)){check(seen.get(id));return seen.get(id)}
     seen.set(id,null);
     let charge=0,reads=0,kids=[];
     if(op===-1){
       check(worlds.every(q=>q.every((x,i)=>x>=d.base.min[i])))
     }else if(op===-2){
       check(sensor!=="none"&&worlds.length>1);
       charge=price;reads=1;
       const rule=sensor==="adaptive"?item.query:sensor;
       if(sensor==="adaptive"){
         instrument(d.cap,rule);check(rule[2]===0&&allowed.includes(rule[0]))
       }
       kids=sensor==="full"?worlds.map(q=>[q]):[0,1].map(bit=>worlds.filter(q=>answer(rule,q)===bit))
     }else{
       check(Number.isInteger(op)&&op>=0&&op<d.moves.length);
       const a=d.moves[op],results=[];
       charge=a.cost;
       for(const q of worlds)for(const after of a.give){
         const out=[];
         for(let i=0;i<q.length;i++){
           check(q[i]>=a.take[i]);
           const x=q[i]+after[i]-a.take[i];
           check(x<=d.cap[i]);out.push(x)
         }
         results.push(out)
       }
       kids=[sorted(results)]
     }
     check(next.length===kids.length);
     const scores=kids.map((rows,i)=>visit(next[i],rows,depth+1));
     const result={cost:charge+Math.max(0,...scores.map(x=>x.cost)),reads:reads+Math.max(0,...scores.map(x=>x.reads))};
     seen.set(id,result);return result
   }
   const value=visit(0,[d.base.start],0);
   check(seen.size===plan.steps.length&&value.cost===plan.cost&&value.reads===plan.reads&&value.cost<=d.base.limit);
   return value
 }
 const api=Object.freeze({verify,answer});
 if(typeof module==="object"&&module.exports)module.exports=api;else window.IndicatorVerify=api
})();
