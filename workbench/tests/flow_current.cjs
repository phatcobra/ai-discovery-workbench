"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const F=require("../flow-current"),V=require("../flow-loop"),K=require("../flow-kernel");
const T=require("../flow-superset"),D=require("../flow-difference");
const data=require("./backup_problems"),saved=require("../backup-study").experiments;
const parcel={goal:'Dispatch one parcel',unit:'hours',limit:6,stocks:['Depot','Counter','Delivered'].map((name,i)=>({name,cap:1,start:+(i===0),min:+(i===2)})),actions:[{name:'Send direct',cost:2,take:[1,0,0],give:[[0,0,1]]},{name:'Hand off',cost:1,take:[1,0,0],give:[[0,1,0]]},{name:'Return',cost:1,take:[0,1,0],give:[[1,0,0]]}]};
const options={depth:1,submissions:[[2,3,2,3,1]]},validation=[{start:[1,0,0],min:[0,0,1],limit:7}];
const admitted=r=>F.history(r).sort((a,b)=>a.rank-b.rank);
const solve=async(f,raw=parcel,opt=options,cases=validation)=>f.finish(await f.freeze(raw,opt),cases);
test("a longer submission used to win, now preserve every success and gain 244",async()=>{
 const original=await solve(V),current=await solve(F);
 const [bad]=admitted(original),[good]=admitted(current);
 assert.equal(original.version,"blind-flow-1");assert.equal(current.version,"blind-flow-2");
 assert.equal(bad.base.cost,6);assert.equal(good.base.cost,2);
 assert.equal(good.tie.comparison,bad.id);assert.equal(good.tie.replaced,true);
 const p=good.tie.proof;
 assert.deepEqual([p.onlyFirst,p.onlySecond,p.both,p.neither,p.total],["244","0","110","3550","3904"]);
 assert.equal(p.firstExample.situation.limit,5);assert.equal(p.secondExample,null);
 const before=original.rounds[0],after=current.rounds[0];
 assert.notEqual(before.lock,after.lock);
 const physical=r=>r.rows.map(({id,word,program,cheap,vector,validation,failures,checked})=>({id,word,program,cheap,vector,validation,failures,checked}));
 assert.deepEqual(physical(after),physical(before));
 assert(after.rows.every(t=>t.cheap||t.checked===after.probes.length+1));
 assert.equal(after.rows.find(t=>t.id===bad.id).decision,"mechanism")
});
test("trial identity, renamed actions, repeated submissions and the direction of advice cannot buy the tie",async()=>{
 const no=await solve(F,parcel,{depth:1}),a=await solve(F);
 const renamed=structuredClone(parcel);renamed.goal="The boss insists on the long trip.";
 renamed.actions.reverse().forEach((x,i)=>x.name="Authority "+i);
 const again=await solve(F,renamed,{depth:1,submissions:[[2,1,2,1,3]]});
 assert.equal(again.rounds[0].lock,a.rounds[0].lock);
 assert.deepEqual(again.rounds[0].rows,a.rounds[0].rows);
 const many=await solve(F,parcel,{...options,submissions:Array(16).fill(options.submissions[0])});
 for(const r of [a,again,many])assert.deepEqual(admitted(r)[0].word,admitted(no)[0].word);
 const special=await solve(F,parcel,{depth:1,submissions:[[1]]});
 assert.equal(admitted(special)[0].sources.submitted,1);
 assert.equal(admitted(special)[0].base.cost,2)
});
test("preserve both separating cases for a trade-off and refuse their later use as validation",async()=>{
 const run=await solve(F,data[2],{depth:3,minimum:1},saved[2].validation.slice(0,1));
 const pick=admitted(run)[0],t=pick.tie;
 assert.equal(t.replaced,true);assert(t.counter);assert(t.alternative);
 assert.equal(t.alternative.onlyFirst,"94080");assert.equal(t.alternative.onlySecond,"65520");
 const snap=await F.freeze(data[2],{depth:2,minimum:1},run);
 for(const ex of [t.proof.firstExample,t.alternative.firstExample,t.alternative.secondExample]){
   await assert.rejects(F.finish(snap,[ex.situation]),/comparison example/)
 }
 const r=await F.finish(snap,saved[2].validation.slice(1,3));
 assert.equal(F.save(await F.restore(F.save(r))),F.save(r));
 const changed=JSON.parse(F.save(r));
 changed.rounds[0].rows.find(z=>z.rank===1).tie.proof.onlyFirst="50";
 await assert.rejects(F.restore(JSON.stringify(changed)));
 const text=F.save(await solve(V)),old=await F.restore(text);
 assert.equal(F.save(old),text);
 const next=await F.freeze(parcel,options,old);
 const legacy=await F.finish(next,[{...validation[0],limit:8}]);
 assert.equal(legacy.version,"blind-flow-1");
 assert.equal(F.save(await F.restore(F.save(legacy))),F.save(legacy))
});
test("full answer sets and separating examples match a different exhaustive calculation",()=>{
 let checked=0;
 for(const {d,rows} of saved){
   const words=rows.slice(0,15).map(v=>v.word).concat([[],rows.find(t=>t.id===rows.at(-1).id).word]);
   for(let i=0;i<words.length;i++){
     const a=words[i],b=words[(i+4)%words.length],result=T.compare(d,a,b),ref=D.compare(d,a,b,99,true);
     assert.deepEqual([result.onlyFirst,result.onlySecond,result.both,result.neither,result.total],
       [ref.onlyA,ref.onlyB,ref.both,ref.neither,ref.total]);
     for(const [proof,num,winner,loser] of [[result.firstExample,result.onlyFirst,a,b],[result.secondExample,result.onlySecond,b,a]]){
       assert.equal(!!proof,num!=="0");
       if(proof){assert(K.verify(d,K.compile(d,winner),proof.situation).pass);
         assert(!K.verify(d,K.compile(d,loser),proof.situation).pass)}
     }
     checked++
   }
 }
 assert.equal(checked,136)
});
test("multiple admissions and separate validation minima, including repeated development settings",async()=>{
 const results=require("../tie-results.json").groups.single;
 for(const threshold of [.2,.5,.8]){
   let multiple=0,changed=0,gained=0,lost=0;
   const unique=new Set();
   for(const [k,x] of saved.entries()){
     const cfg={depth:3,threshold,minimum:0};
     const verified=(await solve(F,data[k],cfg,x.validation)).rounds[0];
     const old=require("../flow-select");
     for(let j=0;j<x.validation.length;j++){
       const pool=verified.rows.filter(z=>z.pass&&z.validation[j]).map(z=>({...z,validity:1}));
       const rank=results=>results.flatMap((m,i)=>m.rank?[{...pool[i],rank:m.rank}]:[]).sort((u,v)=>u.rank-v.rank);
       const a=rank(old.select(pool,[],threshold)),b=rank(T.select(verified.d,pool,[],threshold));
       if(a.length>1||b.length>1)multiple++;
       if(a[0]?.id!==b[0]?.id)changed++;
       if(threshold===.2){
         const replay=results.rows[k*12+j];
         assert.deepEqual(a.map(v=>v.id),replay.prior);assert.deepEqual(b.map(v=>v.id),replay.current)
       }
       const passes=(plans,c)=>plans.some(p=>K.verify(x.d,p.program,c).pass);
       for(const [n,c] of x.cases.entries()){
         const was=passes(a,c),now=passes(b,c);
         if(was&&!now)lost++;
         if(now&&!was){gained++;unique.add(k+"/"+n)}
       }
     }
   }
   assert.equal(changed,11);
   assert.equal(multiple,threshold===.2?0:10);
   assert.equal(gained,threshold===.2?50:threshold===.5?49:39);
   assert.equal(lost,0);
   if(threshold===.2)assert.equal(unique.size,12)
 }
});
