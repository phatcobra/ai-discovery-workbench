// Find an open edge through two stages of three resources each.
// Maintain only retained counts and the remaining error allowance.
;(()=>{
 "use strict";
 const ok=(v,m)=>{if(!v)throw Error(m)};
 const courier=[[0,3],[0,4],[0,5],[1,3],[1,5],[2,3],[2,4]];
 const ids=[0,1,2,3,4,5];
 function start(e,edges=courier){
   ok(Number.isSafeInteger(e)&&e>=0&&e<=1000000,"Choose 0–1,000,000 possible wrong reports.");
   ok(Array.isArray(edges)&&edges.length>=6&&edges.length<=9&&Array.from(edges).every(p=>
     Array.isArray(p)&&p.length===2&&[0,1,2].includes(p[0])&&[3,4,5].includes(p[1])),"Invalid connection list.");
   ok(new Set(edges.map(p=>p.join())).size===edges.length&&ids.every(i=>edges.filter(p=>p.includes(i)).length>=2),
     "Every resource needs at least two different compatible partners.");
   return {edges:edges.map(p=>p.slice()),budget:e,used:0,r:e+1,counts:ids.map(()=>0)}
 }
 const sum=c=>c.reduce((a,b)=>a+Math.abs(b),0);
 function situation(s){
   const c=s.counts,r=s.r;
   ok(r>=1&&s.used+3*r-sum(c)===3*(s.budget+1)&&sum(c)<=2*r+1,"Invalid retained counts.");
   const closed=ids.filter(i=>c[i]<0),open=ids.filter(i=>c[i]>0);
   const edge=s.edges.find(p=>p.every(i=>c[i]>=0)&&open.every(i=>p.includes(i)));
   if(edge){
     const [a,b]=edge,goal=closed.length===2?r-1:r;
     if(c[a]>=goal&&c[b]>=goal)return {pick:edge};
     return {ask:c[a]<=c[b]?a:b,partner:c[a]<=c[b]?b:a}
   }
   ok(open.length===1&&closed.length===2,"No compatible pair for this state.");
   const [a,b]=closed;
   if(-c[a]>=r&&-c[b]>=r)return {pick:s.edges.find(p=>p.every(i=>c[i]>=0)),blocked:true};
   return {ask:c[a]>=c[b]?a:b,partner:c[a]>=c[b]?b:a,blocked:true}
 }
 function decide(s){
   const d=situation(s);
   return d.pick?{pick:d.pick.slice()}:{ask:d.ask}
 }
 function advance(s,answer){
   const {ask:i,partner:j,blocked}=situation(s);
   ok(i!==undefined&&(answer===1||answer===0),"Check the requested resource first.");
   const c=s.counts.slice(),v=answer?1:-1;
   let r=s.r;
   if(c[i]*v<0){
     // A contradictory pair spends at least one mistake. Forget a
     // matching-side report as well, to keep the two counts balanced.
     ok(c[j]*v<0,"Missing partner observation.");
     c[i]+=v;c[j]+=v;r--
   }else{
     c[i]+=v;
     if(!blocked&&c.filter(x=>x<0).length===3){
       for(const k of ids)if(c[k]<0)c[k]=0;
       r--
     }
   }
   ok(r>=1,"These readings exceed the error allowance.");
   return {...s,used:s.used+1,counts:c,r}
 }
 const key=t=>t.normalize("NFKC").replace(/\p{Cf}/gu,"").replace(/\s+/gu," ").toLowerCase().trim();
 const label=t=>typeof t==="string"&&t.length<=160&&key(t);
 function replay(d){
   ok(d?.format==="working-pair-1"&&d.errors<=100&&Array.isArray(d.edges),"Check the plan and limit.");
   let state=start(d.errors,d.edges);
   ok(Array.isArray(d.names)&&d.names.length===6&&Array.from(d.names).every(label)&&new Set(d.names.map(key)).size===6,
     "Use six different resource names.");
   ok(Array.isArray(d.readings)&&d.readings.length<=3*(d.errors+1),"Invalid sequence.");
   const sources=new Set(),events=[];
   let cases=[[],...ids.map(i=>[i]),...ids.flatMap(i=>ids.slice(i+1).map(j=>[i,j]))].map(closed=>({closed,wrong:0}));
   for(const row of d.readings){
     const q=decide(state).ask;
     ok(Number.isInteger(q)&&row?.q===q&&[0,1].includes(row.answer),"This reading does not match the plan.");
     ok(label(row.source)&&!sources.has(key(row.source)),"Give a new original source for each report.");
     sources.add(key(row.source));
     for(const c of cases)c.wrong+=Number(row.answer===Number(c.closed.includes(q)));
     cases=cases.filter(c=>c.wrong<=d.errors);
     const event={q,answer:row.answer,source:row.source.trim()};
     events.push(event);
     ok(cases.length>0,"No listed situation fits. Check the readings or change the assumptions before continuing.");
     state=advance(state,row.answer)
   }
   const result=situation(state);
   if(result.pick)ok(cases.every(c=>result.pick.every(i=>!c.closed.includes(i))),"The full history contradicts the proposed pair.");
   const data={format:d.format,names:d.names.map(n=>n.trim()),edges:state.edges,errors:d.errors,readings:events};
   return {data,state,result,remaining:cases.length}
 }
 const api={start,advance,decide,situation,courier,replay};
 if(typeof module==="object"&&module.exports)module.exports=api;else window.PairedRule=api
})();
