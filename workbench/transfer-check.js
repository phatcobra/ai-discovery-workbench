// Independent browser replay from integer inputs, simulator parameters and frozen models.
;(()=>{
 const same=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error("Mismatched transfer evidence")};
 function simulate(t,x){
   const q=t.parameters,[u,v,w]=x;
   return t.actions.map((act,i)=>{
     const a=q[act];
     switch(t.family){
       case "Workshop":return [u<=q.seats&&v<=q.helper_shifts,v>=q.min_stations&&u<=v*q.station_seats&&v<=q.helper_shifts,u<=2*q.seats&&2*v<=q.helper_shifts][i];
       case "Relief logistics":{
         const trips=Math.ceil(u/a.capacity);
         return (2*trips-1)*v*60+trips*a.loading_minutes*a.kph<=w*a.kph
       }
       case "Meal production":return x.every((available,j)=>available>=q.trays*q.per_tray[act][j]);
       case "Ferry timetables":{
         const depart=a.first+Math.max(0,Math.ceil((u-a.first)/a.period))*a.period;
         return depart+a.ride<=u+v
       }
       case "Wetland care":{
         for(let d=1;d<=q.days;d++){
           const level=u+(q.irrigation[act]-w)*d+(d>=q.rain_day?v:0);
           if(level<q.minimum||level>q.maximum)return false
         }return true
       }
       case "Vessel trim":return u+v+w<=q.capacity&&Math.abs(u*q.port_arm+v*q.starboard_arm+w*q.crate_arms[act])<=q.limit;
       case "Search flights":return w>=a.preparation&&(u-a.east)**2+(v-a.north)**2<=((w-a.preparation)*a.speed)**2;
       default:throw Error("Unknown family")
     }
   })
 }
 function apply(p,x){
   const m=p.models;
   const tree=(b,mult)=>{while(Array.isArray(b))b=b[mult*x[b[0]]<=Number(b[1])?2:3];return b??-1};
   let best=Infinity,votes=[];
   const near=m.nearest;
   near.x.forEach((train,i)=>{
     const score=x.reduce((s,v,j)=>s+near.weights[j]*(v-train[j])**2,0);
     if(!Number.isSafeInteger(score))throw Error("Inexact distance");
     if(score<best){best=score;votes=[0,0,0]}
     if(score===best)near.y[i].forEach((y,k)=>votes[k]+=Number(y))
   });
   const j=[0,1,2].sort((a,b)=>votes[b]-votes[a]||near.totals[b]-near.totals[a]||a-b)[0];
   return [tree(m.search.tree,1),tree(m.greedy,2),j,tree(m.stump,2),m.fixed]
 }
 function replay(d){
   const s=d.remote.summary,ps=d.remote.results,count=[0,0,0,0,0];
   same(ps.length,121);same(ps[0].id,"Workshop");
   let total=0,only=0,reverse=0,diff=0,passed=0,possible=0;
   for(const [index,p] of ps.entries()){
     const seen=new Set(p.x.map(v=>JSON.stringify(v))),actual=count.map(()=>0);
     same(seen.size,index?24:4);same(p.rows.length,96);
     for(const [x,y,decisions] of p.rows){
       const key=JSON.stringify(x);
       same(seen.has(key),false);seen.add(key);
       same(simulate(p.task,x),y);same(apply(p,x),decisions);
       const marks=decisions.map(i=>i>=0&&y[i]);
       marks.forEach((won,i)=>actual[i]+=Number(won));total++;
       if(!index)continue;
       const [win,...others]=marks;
       only+=Number(win&&!others.some(Boolean));reverse+=Number(!win&&others.every(Boolean));
       const rare=decisions[0]>=0&&!decisions.slice(1).includes(decisions[0]);
       diff+=Number(rare);passed+=Number(rare&&win);possible+=Number(y.some(Boolean))
     }
     same(actual,p.scores);
     if(index)actual.forEach((v,i)=>count[i]+=v)
   }
   same(count,s.counts);same(total-96,s.total);
   same([only,reverse,diff,passed,possible],[s.rare.exclusive,s.rare.reverse,s.rare.different,s.rare.differentPass,s.possible]);
   return total
 }
 if(typeof module==="object"&&module.exports)module.exports=replay;else window.replayTransfer=replay
})();
