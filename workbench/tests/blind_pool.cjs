"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const P=require("../personal-search");
const spec={mode:"grow",independent:true,goal:"Reduce waiting",facts:"two helpers",
  baseline:"",seeds:[..."ABCDEFGHIJKLMNOP"],contexts:[],bans:[],checks:[{name:"time",type:"<=",target:"6"}]};
const round=(s,more=[],batch=null)=>P.append(s,{type:"round",more,batch});
const first=async (change={},more=[],batch=null)=>round(await P.start({...spec,...change}),more,batch);
const projection=s=>P.report(s).rows.map(({id,text,parent,plan,status})=>({id,text,parent,plan,status}));
const stats=s=>s.events.filter(e=>e.type==="round").map(e=>e.stats);

test("all 16 rotations and their reversals give the same capped pool selection",async()=>{
 const ref=await first();
 assert.equal(stats(ref)[0].pool,"canonical-v2");
 assert.equal(stats(ref)[0].direct,16);
 assert.deepEqual(projection(ref)[0].plan.map(p=>p.action),["A","B"]);
 for(let i=0;i<16;i++){
   const rot=spec.seeds.slice(i).concat(spec.seeds.slice(0,i));
   for(const seeds of [rot,rot.slice().reverse()]){
     const a=await first({seeds});
     assert.deepEqual(projection(a),projection(ref));
     assert.deepEqual(stats(a),stats(ref));
     for(const seed of seeds)assert.ok(projection(a).some(x=>x.text===seed))
   }
 }
});

test("seed and round fields do not buy extra places or priority, and bans remain binding",async()=>{
 const opts={bans:["locked"],contexts:["late","missing","now","low","empty","full"]};
 const a=await first({...opts,seeds:spec.seeds.slice(0,10)},[...spec.seeds.slice(10),"LOCKED right now"]);
 const b=await first({...opts,seeds:spec.seeds.slice(8).reverse(),contexts:opts.contexts.slice().reverse()},
   ["LOCKED right now",...spec.seeds.slice(0,8),"A","B"]);
 assert.notEqual(P.save(a),P.save(b));
 assert.deepEqual(projection(a),projection(b));
 assert.deepEqual(stats(a),stats(b));
 assert.ok(!projection(a).some(x=>/locked/i.test(x.text)));
 const strings=["Make a map","MAKE A MAP!","Trial","Trial.","X","Y"];
 const left=await first({seeds:strings}),right=await first({seeds:strings.slice().reverse()});
 assert.deepEqual(projection(left),projection(right));
 assert.equal(stats(left)[0].direct,4)
});

test("model identity, author labels, duplicated votes and check order do not steer later rounds",async()=>{
 const arms=[];
 for(const reverse of [false,true]){
   const order=xs=>reverse?xs.slice().reverse():xs;
   let s=await P.start({...spec,seeds:order(spec.seeds),contexts:order(["open","empty","broken","no stock"]),
     checks:order([...spec.checks,{name:"cost",type:"<",target:"8"}])});
   for(let i=1;i<=12;i++){
     const a={action:"Cart "+i,response:"Cycle "+i,signal:"late "+i,test:reverse?"A supervisor approves":"Compare against control"};
     const b={action:"Bell "+i,response:"Plate "+i,signal:"early "+i,test:"Check it"};
     const batch={seed:41+i,model:reverse?"model2":"model1",digest:(reverse?"b":"a").repeat(64),
       replay:reverse?"Modal":"PC",version:"0.0.1",ideas:order(reverse?[a,b,{...a,test:"repeat!"}]:[a,b])};
     s=await round(s,order(["Walk "+i,"Shift "+i]),batch);
     const rows=P.report(s).rows.filter(x=>x.round===i);
     for(const p of [a,b])assert.equal(rows.filter(r=>r.plan[0].action===p.action&&r.plan[1]?.action===p.response&&
       r.plan[1]?.signal===p.signal&&r.plan.length===2).length,1);
     for(const row of order(rows.slice(0,3))){
       const v=row===rows[0]?["10","9"]:["2","3"];
       s=await P.append(s,{type:"observe",id:row.id,values:order(v),source:reverse?"CEO's record":"Anonymous log"})
     }
     if(i===1)s=await P.append(s,{type:"block",id:rows[3].id,reason:reverse?"boss":"ineligible"})
   }
   assert.deepEqual(await P.restore(P.save(s)),s);
   arms.push(s)
 }
 assert.notEqual(arms[0].head,arms[1].head);
 assert.deepEqual(projection(arms[0]),projection(arms[1]));
 assert.deepEqual(stats(arms[0]),stats(arms[1]))
});

// Captured before the canonical generator change. Reversing A..P produced
// C → D in the original first round. Old evidence IDs must still refer to
// that generation, even when the next new round uses canonical inputs.
const prior={
 version:"personal-search-1",
 rules:{mode:"grow",goal:"Reduce waiting",facts:"two helpers",baseline:"",bans:[],seeds:[..."PONMLKJIHGFEDCBA"],
        contexts:[],checks:[{type:"<=",name:"time",target:"6"}],independent:true,blindFollowup:true},
 lock:"8387c5bfdba36f1b1ebf147ce72617c1b5c53ce74238995206e0a948791fdda4",
 head:"da73fa0b2f6ef6ee3e5da647aeb536ccc961f786509cdf1eb6d278564a5eb1c9",
 events:[
  {type:"round",more:[],hash:"02edf32b4237de16c06d26a130f3766686e604fe5b29c4f5c45e128f43103199"},
  {type:"observe",id:"R1.2",source:"clock",values:["8"],hash:"53cb80230810f97e3bd0bf30b1248bbf54c572255169622850c63d15e66c20cd"},
  {type:"round",more:["Q"],hash:"da73fa0b2f6ef6ee3e5da647aeb536ccc961f786509cdf1eb6d278564a5eb1c9"}
 ]
};
test("pre-canonical blind-followup hashes survive replay, new continuation and tamper checks",async()=>{
 const saved=JSON.stringify(prior,null,2),old=await P.restore(saved);
 assert.equal(P.save(old),saved);
 assert.deepEqual(projection(old)[0].plan.map(p=>p.action),["C","D"]);
 assert.equal(projection(old)[1].status,"fail");
 const modern=await first(prior.rules);
 assert.deepEqual(projection(modern)[0].plan.map(p=>p.action),["A","B"]);
 const extended=await round(old,["More options"]);
 assert.equal(stats(extended).at(-1).pool,"canonical-v2");
 assert.deepEqual(await P.restore(P.save(extended)),extended);
 const wrong=JSON.parse(saved);
 wrong.events[1].values=["4"];
 await assert.rejects(P.restore(JSON.stringify(wrong)))
});
