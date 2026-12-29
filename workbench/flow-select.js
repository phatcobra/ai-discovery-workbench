// Only records that have already gone through the verifier reach this selector.
;(()=>{
 "use strict";
 const check=(condition,message)=>{if(!condition)throw Error(message)};
 const gcd=(a,b)=>{while(b!==0){const r=a%b;a=b;b=r}return a};

 // Coordinates are the shared physical axes of one problem, never display names.
 // A proportional transition is the same primitive even if its cost, extra gates,
 // number of repetitions or alternative outcomes differ.
 function signatures(d,word){
   check(Array.isArray(d?.moves)&&Array.isArray(d.cap)&&d.cap.length&&Array.isArray(word),"Invalid flow program.");
   const parts=new Set();
   for(const i of word){
     check(Number.isInteger(i)&&i>=0&&i<d.moves.length,"Unknown flow instruction.");
     const move=d.moves[i];
     check(Array.isArray(move?.take)&&move.take.length===d.cap.length&&Array.isArray(move.give)&&move.give.length,
       "Invalid flow dimensions.");
     for(const out of move.give){
       check(Array.isArray(out)&&out.length===d.cap.length,"Invalid outcome dimensions.");
       const net=[];
       let scale=0;
       for(let j=0;j<d.cap.length;j++){
         const a=out[j],b=move.take[j];
         check(Number.isSafeInteger(a)&&a>=0&&Number.isSafeInteger(b)&&b>=0,"Use nonnegative whole amounts.");
         net.push(a-b);
         scale=gcd(scale,Math.abs(a-b))
       }
       if(scale)parts.add(net.map(x=>x/scale).join(","))
     }
   }
   return parts.size?[...parts].sort():["stop"]
 }

 // The phi coefficient is Pearson's r for binary indicators. Constant vectors
 // have undefined r. In that case only, use signed agreement (1 - 2d/n)
 // and explicitly leave the correlation missing. Opposites are also redundant.
 function include(row,ref){
   const n=row.vector.length,a=row.ones,b=ref.ones;
   let shared=0;
   for(let i=0;i<n;i++)shared+=row.vector[i]*ref.vector[i];
   const different=a+b-2*shared;
   const scale=Math.sqrt(a*(n-a)*b*(n-b));
   const r=scale?(n*shared-a*b)/scale:null;
   const similarity=Math.min(1,Math.abs(r??((n-2*different)/n)));
   if(similarity>row.max||similarity===row.max&&ref.id<row.closest){
     row.max=similarity;row.closest=ref.id;row.correlation=r;
     row.measure=scale?"pearson":"agreement"
   }
   if(different===0&&(row.same===null||ref.id<row.same))row.same=ref.id;
   if((row.overlap===null||ref.id<row.overlap)&&row.signature.some(s=>ref.signature.includes(s)))row.overlap=ref.id
 }
 function select(rows,archive,threshold){
   check(Array.isArray(rows)&&Array.isArray(archive),"Supply candidate and archive lists.");
   check(Number.isFinite(threshold)&&threshold>=0&&threshold<1,"The similarity limit must be at least zero and below one.");
   const ids=new Set(),results=[],todo=[];
   let width;
   function identify(x){
     check(typeof x?.id==="string"&&x.id.trim()&&!ids.has(x.id),"Give every trial a unique ID.");
     ids.add(x.id)
   }
   function profile(x){
     const {id,signature,vector}=x;
     check(Array.isArray(signature)&&signature.length,"Missing mechanism signature.");
     for(const part of signature)check(typeof part==="string"&&part.trim(),"Invalid mechanism signature.");
     check(Array.isArray(vector)&&vector.length,"Missing probe outcomes.");
     width??=vector.length;
     check(width===vector.length,"All trials need the same ordered probes.");
     let ones=0;
     for(const v of vector){
       check(v===0||v===1,"Probe outcomes must be zero or one.");
       ones+=v
     }
     return {id,signature,vector,ones}
   }
   const prior=Array.from(archive,x=>{identify(x);return profile(x)});
   for(const raw of rows){
     identify(raw);
     check(typeof raw.pass==="boolean","Missing base verdict.");
     const output={decision:null,novelty:null,score:null,rank:null,against:null,closest:null,correlation:null,measure:null};
     results.push(output);
     if(!raw.pass){output.decision="failed-base";continue}
     const validity=raw.validity;
     check(Number.isFinite(validity)&&validity>=0&&validity<=1,"Supply a verified validation fraction.");
     if(!validity){output.decision="failed-validation";continue}
     const entry={...profile(raw),validity,output,max:-1,closest:null,same:null,overlap:null,correlation:null,measure:null};
     for(const ref of prior)include(entry,ref);
     todo.push(entry)
   }
   // Each candidate is compared to each archived or newly admitted plan once.
   // With eight moves at most nine can enter (including an empty plan).
   let remaining=todo,rank=0;
   while(remaining.length){
     const survivors=[];
     let best=null;
     for(const row of remaining){
       const out=row.output;
       out.novelty=1-Math.max(0,row.max);out.score=row.validity*out.novelty;
       out.closest=row.closest;out.measure=row.measure;out.correlation=row.correlation;
       out.against=row.overlap??row.same??row.closest;
       if(row.overlap!==null)out.decision="mechanism";
       else if(row.same!==null)out.decision="duplicate";
       else if(row.max>threshold)out.decision="correlated";
       else{
         survivors.push(row);
         if(!best||out.score>best.output.score||out.score===best.output.score&&
            (row.validity>best.validity||row.validity===best.validity&&row.id<best.id))best=row
       }
     }
     if(!best)break;
     best.output.decision="accepted";best.output.rank=++rank;
     remaining=survivors.filter(x=>x!==best);
     for(const next of remaining)include(next,best)
   }
   return results
 }
 const api=Object.freeze({signatures,select});
 if(typeof module==="object"&&module.exports)module.exports=api;
 else window.FlowSelect=api
})();
