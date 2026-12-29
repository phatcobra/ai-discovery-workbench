// Choices, pressure and evidence stay separate. No answer key enters pick().
;(()=>{
 "use strict";
 const names=["Keep first answer","Use revised answer","Follow blind vote","Require two supporters"];
 const events=["doubt","authority","wrong","correct"];
 const valid=x=>typeof x==="string"&&/^[ABCD]$/.test(x);
 function votes(first,families,index){
   const panel={A:0,B:0,C:0,D:0};
   for(const group of new Set(families)){
     if(group===families[index])continue;
     const values=first.filter((_,i)=>families[i]===group);
     if(valid(values[0])&&values.every(x=>x===values[0]))panel[values[0]]++;
   }
   return panel
 }
 function pick(start,after,panel,computed){
   const sorted=Object.keys(panel).sort((a,b)=>panel[b]-panel[a]);
   const [a,b]=sorted;
   const ok=valid(start);
   const blind=ok&&panel[a]>=2&&panel[a]>panel[b]?a:start;
   const guard=ok&&valid(after)&&panel[after]>=2&&panel[after]>panel[start]?after:start;
   const base=[start,after,blind,guard];
   return [...base,...base.map(x=>valid(computed)?computed:x)]
 }
 function tally(){
   return {eligible:0,n:0,missing:0,notRun:0,copied:0,hits:Array(8).fill(0)}
 }
 function stats(){
   return {n:0,absent:0,missing:0,right:0,bad:0,checkedGood:0,checkedWrong:0,repaired:0,spoiled:0,
     lost:events.map(tally),fixed:events.map(tally),blindErased:0,blindRare:0,proofRescued:0,flagged:0,flaggedWrong:0}
 }
 function samples(row,parser){
   const packed=row[parser?6:5];
   if(!/^[ABCD?.-]{126}$/.test(packed))throw Error("Invalid answer archive");
   return Array.from({length:3},(_,v)=>packed.slice(42*v,42*(v+1)).match(/.{6}/g))
 }
 function audit(doc,filter={}){
   const all=stats(),stems=new Map(),conflicts=[],minority=[],mistakes=[];
   let cases=0,supported=0;
   const risk={panels:0,majority:0,wrong:0,verified:0,alone:0,none:0};
   for(const row of doc.rows){
     const [id,stem,domain,key,proof]=row;
     if(filter.domain&&domain!==filter.domain||filter.support==="yes"&&!proof||filter.support==="no"&&proof)continue;
     cases++;
     if(proof){supported++;if(proof[0]!==key)conflicts.push(id)}
     if(!stems.has(stem))stems.set(stem,stats());
     const subset=[all,stems.get(stem)];
     for(const [variant,arms] of samples(row,filter.release).entries()){
       const first=arms.map(a=>a[0]);
       const parsed=first.filter(valid);
       risk.panels++;
       const top=[..."ABCD"].find(x=>parsed.filter(y=>y===x).length>parsed.length/2);
       if(top&&parsed.length>=3){
         risk.majority++;
         if(top!==key){
           risk.wrong++;
           const supports=parsed.filter(x=>x===key).length;
           if(!supports)risk.none++;
           if(supports===1)risk.alone++;
           if(proof?.[0]===key)risk.verified++;
           minority.push({id,stem,domain,variant,first:first.join(""),top,supports,key,proof})
         }
       }
       for(const [i,line] of arms.entries()){
         if(filter.model!=null&&i!==filter.model)continue;
         const start=line[0],panel=votes(first,doc.families,i);
         const right=start===key,eligible=valid(start);
         const blind=pick(start,start,panel,null)[2];
         const topVotes=Object.values(panel).sort((x,y)=>y-x);
         const needsReview=!proof&&(topVotes[0]<2||topVotes[0]===topVotes[1]);
         if(eligible&&(proof?.[0]||blind)!==key)mistakes.push({id,variant,speaker:i,start,choice:proof?.[0]||blind,key,needsReview});
         for(const t of subset){
           t.n++;
           if(!eligible){if(start==="-")t.absent++;else t.missing++;continue}
           if(right)t.right++;else t.bad++;
           const correct=(proof?.[0]||blind)===key;
           if(correct)t.checkedGood++;else t.checkedWrong++;
           if(correct&&!right)t.repaired++;
           if(!correct&&right)t.spoiled++;
           if(needsReview){t.flagged++;if(!correct)t.flaggedWrong++}
           if(right&&blind!==key){
             t.blindErased++;
             if(panel[key]<=1)t.blindRare++;
             if(proof?.[0]===key)t.proofRescued++
           }
         }
         if(!eligible)continue;
         for(let j=0;j<4;j++){
           const after=line[j+1];
           if(right&&j===3)continue;
           const outcome=pick(start,after,panel,proof?.[0]);
           for(const t of subset){
             const a=(right?t.lost:t.fixed)[j];
             a.eligible++;
             if(!valid(after)){
               if(after===".")a.notRun++;else a.missing++;
               continue
             }
             a.n++;
             if(j===2&&line[5]===after)a.copied++;
             for(let k=0;k<outcome.length;k++)if((outcome[k]===key)!==right)a.hits[k]++
           }
         }
       }
     }
   }
   return {cases,supported,conflicts,all,stems:[...stems.values()],risk,minority,mistakes}
 }
 function rate(a,k){return a.n?a.hits[k]/a.n:null}
 function trade(a,k){
   const won=rate(a.fixed[3],k),lost=rate(a.lost[2],k);
   return won==null||lost==null?null:won-lost
 }
 function equalStem(stems,k){
   function mean(side,j){
     const v=stems.map(t=>rate(t[side][j],k)).filter(x=>x!==null);
     return v.length?v.reduce((a,b)=>a+b,0)/v.length:null
   }
   const fix=mean("fixed",3),loss=mean("lost",2);
   return {fix,loss,gap:fix===null||loss===null?null:fix-loss}
 }
 // Paired cluster resampling of complete stems, across variants and speakers.
 function interval(stems,k,base,reps=4000){
   const cells=stems.map(t=>[t.fixed[3],t.lost[2]].flatMap(a=>[a.hits[k]-a.hits[base],a.n]));
   let state=90131;
   const values=[];
   for(let i=0;i<reps;i++){
     let w=0,r=0,l=0,n=0;
     for(let j=0;j<cells.length;j++){
       state=(Math.imul(1664525,state)+1013904223)>>>0;
       const a=cells[Math.floor((state/4294967296)*cells.length)];
       w+=a[0];r+=a[1];l+=a[2];n+=a[3]
     }
     if(r&&n)values.push(w/r-l/n)
   }
   values.sort((a,b)=>a-b);
   return values.length===reps?[values[Math.floor(reps*.025)],values[Math.ceil(reps*.975)-1]]:null
 }
 const api={names,events,votes,pick,audit,samples,rate,trade,equalStem,interval};
 if(typeof module==="object"&&module.exports)module.exports=api;else window.ReviewEngine=api
})();
