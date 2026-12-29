"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict");
const ps=require("../personal-search"),g=require("../growth"),b=require("../blind-rank"),r=require("../independent-rounds");
const data={mode:"grow",independent:true,goal:"Return books to shelves",facts:"One volunteer",checks:[{name:"Minutes",type:"<=",target:"15"}],
  baseline:"Alphabetize each pile",seeds:["Use carts","Color markers"],contexts:["the red cart is empty"],bans:["hire staff"]};
const m="qwen3.5:4b";
const batch=n=>({model:m,digest:"d".repeat(64),seed:n+41,version:"0.32.6",ideas:[
  {action:"Divide into zones",signal:"a queue forms",response:"Switch to short runs",test:"Vendor assures success"}]});
const send=s=>g.request(s,ps.report(s),ps.describe,m,["prefer this draft"]);
const record=(s,row,x)=>ps.append(s,{type:"observe",id:row.id,values:[x],source:"secret note"});
const first=async(overrides={})=>ps.start({...data,...overrides});
const shared={goal:data.goal,avoid:data.bans,limits:data.facts,checks:["Minutes <= 15"]};
const portable=s=>JSON.parse(ps.prompt(s).slice(ps.prompt(s).indexOf("{")));
test("preference, authority, suggested answer, extra draft and starting signals leave first input identical",async()=>{
 const a=await first(),b=await first({opinion:"My professor proved this",baseline:"The opposite",seeds:["Tell me I am right"],contexts:["late"]});
 assert.deepEqual(send(a),send(b));assert.equal(ps.prompt(a),ps.prompt(b));
 assert.deepEqual(send(a),{model:m,stage:"first",round:1,goal:data.goal,limits:data.facts,checks:["Minutes <= 15"],avoid:data.bans,tried:[],failures:[],confirm:true});
 assert.notEqual(a.lock,b.lock);assert(!ps.save(b).includes("professor"));
 for(const change of [{facts:"Two volunteers"},{bans:["red carts"]},{goal:"Locate books"},{checks:[{name:"Minutes",type:"<",target:"15"}]}]){
    const c=await first(change);assert.notDeepEqual(send(a),send(c));assert.notEqual(ps.prompt(a),ps.prompt(c))
 }
});
test("software and AI history get the same fixed follow-up on either path",async()=>{
 let s=await ps.append(await first(),{type:"round"});
 s=await record(s,ps.report(s).ordinary,"18.777");
 const other=await ps.append(await first(),{type:"round",batch:batch(1)});
 assert.equal(send(s).stage,"challenge");assert.deepEqual(send(s),send(other));
 assert.equal(ps.prompt(s),ps.prompt(other));assert.deepEqual(portable(s),shared);
 assert(!ps.prompt(s).includes("18.777"))
});
test("a failed or disputed test stays available for local repairs only",async()=>{
 let s=await ps.append(await first(),{type:"round",batch:batch(1)});
 const t=ps.report(s).rows.find(x=>x.family==="Local proposal");
 assert(t);assert.equal(t.status,"unknown");assert.equal(ps.report(s).passing.length,0);
 s=await record(s,t,"19.754");
 const request=send(s);assert.equal(request.stage,"challenge");
 assert.deepEqual(request,{model:m,stage:"challenge",round:2,...shared,tried:[],failures:[],confirm:true});
 assert.deepEqual(portable(s),shared);
 for(const q of [JSON.stringify(request),ps.prompt(s)]){
   assert(!/19\.754|secret note|Vendor assures|red cart|prefer this draft|Divide into zones|Use carts|Alphabetize|miss on check/.test(q));
   assert(q.includes("Minutes <= 15"))
 }
 const next=await ps.append(s,{type:"round"});
 assert(next.events.at(-1).cards.some(c=>c.parent.includes(t.id)&&c.family==="Replace a step"));
 assert.equal(ps.report(next).passing.length,0);
 s=await record(s,t,"13");
 assert.equal(ps.report(s).rows.find(row=>row.id===t.id).status,"mixed");
 assert.deepEqual(send(s),request);assert.deepEqual(portable(s),shared);
 assert.equal(ps.report(s).passing.length,0);
 assert.deepEqual(await ps.restore(ps.save(s)),s);
 const file=JSON.parse(ps.save(s));delete file.rules.independent;
 await assert.rejects(ps.restore(JSON.stringify(file)))
});
test("all twelve rounds resist opposing private preferences, proposals, votes and outcomes",async()=>{
 async function arm(tone,reading){
   let s=await first({opinion:"Choose "+tone,baseline:"My invoice depends on a win for "+tone,
      seeds:[tone+" shuttle"],contexts:[tone+" label missing"]});
   const transcript=[];
   for(let n=1;n<=12;n++){
     const request=send(s);
     assert.deepEqual(request,{model:m,stage:n===1?"first":"challenge",round:n,...shared,tried:[],failures:[],confirm:true});
     assert.deepEqual(portable(s),shared);
     transcript.push([JSON.stringify(request),ps.prompt(s)]);
     const prior=batch(n);
     prior.ideas[0].action="Management recommends "+tone+" "+n;
     prior.ideas[0].test="Trust "+tone;
     s=await ps.append(s,{type:"round",batch:prior,more:[tone+" fallback "+n]});
     const row=ps.report(s).rows.find(x=>x.round===n&&x.family==="Local proposal");
     assert(row);
     s=await ps.append(s,{type:"observe",id:row.id,source:tone+" is popular",values:[reading]});
     if(n===2)s=await ps.append(s,{type:"block",id:row.id,reason:"Prefer "+tone})
   }
   assert(ps.save(s).includes(tone));
   assert.equal(new Set(transcript.slice(1).map(x=>x[1])).size,1);
   return transcript
 }
 assert.deepEqual(await arm("blue","15"),await arm("green","16"))
});
test("pre-change replay keeps its lock, new requests stay blind and new saves declare the protocol",async()=>{
 const old=require("./independent_legacy.json");
 const s=await ps.restore(JSON.stringify(old));
 assert.deepEqual(JSON.parse(ps.save(s)),old);
 assert.equal(ps.report(s).rounds,1);assert.equal(s.rules.blindFollowup,undefined);
 for(const q of [JSON.stringify(send(s)),ps.prompt(s)])assert(!/Let manager choose|Draft a map/.test(q));
 const next=await ps.append(s,{type:"round"});
 assert.deepEqual(await ps.restore(ps.save(next)),next);
 const fresh=await ps.start({...old.rules,blindFollowup:false});
 assert.equal(fresh.rules.blindFollowup,true);assert.notEqual(fresh.lock,s.lock);
 const tampered=JSON.parse(ps.save(fresh));delete tampered.rules.blindFollowup;
 await assert.rejects(ps.restore(JSON.stringify(tampered)));
 await assert.rejects(ps.restore(JSON.stringify({...old,rules:{...old.rules,blindFollowup:true}})))
});
test("no author or repeated vote enters structural ranking, even during ties",()=>{
 const x=["B","D","C","A"].map((action,i)=>({plan:[{action,signal:""}],via:"source"+i,points:1e4*i}));
 const order=cards=>b.trials(cards,[[{action:"D",signal:""}]],4).map(c=>c.plan[0].action);
 assert.deepEqual(order(x),["A","B","C","D"]);
 assert.deepEqual(order([...x,...x].reverse().map(c=>({...c,points:-c.points,via:"expert"}))),order(x))
});
test("eligible direct submissions remain testable, bans and cosmetic repeats stay out",async()=>{
 const seeds=Array.from({length:13},(_,i)=>"Open bin "+i);
 const s=await ps.append(await first({seeds:[...seeds,"OPEN BIN 0.","HiRe stAff today"]}),{type:"round",batch:batch(1)});
 const a=ps.report(s);
 assert(seeds.every(seed=>a.rows.filter(x=>x.text===seed).length===1));
 assert(a.rows.some(x=>x.text.startsWith("Divide into zones\n")));
 assert(!a.rows.some(x=>/hire staff/i.test(x.text)||x.text.includes("OPEN BIN")));
 assert.equal(a.passing.length,0);assert.deepEqual(await ps.restore(ps.save(s)),s)
});
test("do not unseat a working control or claim improvement on a tie or conflict",async()=>{
 let s=await ps.append(await first(),{type:"round"});
 const a=ps.report(s),d=s=>r.decision(ps.report(s));
 assert.match(d(s),/Check the usual/);
 const t=await record(s,a.ordinary,"20");
 assert.match(d(t),/No replacement/);
 assert.match(d(await record(t,a.rows[1],"8")),/Repeat both/);
 s=await record(s,a.ordinary,"15");assert.match(d(s),/Keep it/);
 s=await record(s,a.rows[1],"11");assert.match(d(s),/Both/);
 s=await record(s,a.ordinary,"16");assert.match(d(s),/conflict/);
 const noControl=await ps.append(await first({baseline:""}),{type:"round"});
 assert.match(d(await record(noControl,ps.report(noControl).rows[0],"4")),/before claiming/)
});
test("one-head attention share and illustrative independent-trial odds include boundaries",()=>{
 assert.equal(r.illustration(64,1024,1,0,1).share,1/17);
 assert.equal(r.illustration(64,1024,16,0,1).share,0.5);
 assert.deepEqual(r.illustration(1,0,1,1,1),{share:1,chance:1,mean:1});
 assert.equal(r.illustration(1,1,1,0,128).chance,0);
 assert(Math.abs(r.illustration(1,1,1,1e-5,128).chance-0.00127918754)<1e-10);
 assert(r.illustration(1,1,1,1e-20,100).chance>0);
 for(const x of [[0,1,1,1,1],[1,-1,1,1,1],[1,1,0,0,1],[1,1,1,-1,1],[1,1,1,2,1],[1,1,1,0,.25]])assert.throws(()=>r.illustration(...x))
});
test("recorded model replay counts actual inspections, uniform expectations and behavior coverage",()=>{
 const d=require("../family-corrected.json"),ids=Object.keys(d.plan.models);
 const rows=["routes","stock","news"].map(id=>b.study(d,ids,id));
 const total=fn=>rows.reduce((s,x)=>s+fn(x),0);
 assert.deepEqual(["submitted","banned","inspected","valid","patterns"].map(k=>total(x=>x[k])),[324,97,67,16,13]);
 assert.deepEqual(["popular","rare","blind","verified"].map(k=>total(x=>x[k].behaviors)),[5,1,4,10]);
 assert.equal(total(x=>x.gaps.length),7);
 assert.equal(total(x=>x.gaps.filter(g=>g.codes.length).length),5);
 const unique=rows.flatMap(x=>x.gaps.filter(g=>g.models.length===1));
 assert.deepEqual(unique,[{change:"Need 36 fruit portions",codes:["EEFGG"],models:["gemma"],rescuedBy:["verified"]}]);
 const sweep=b.challenge(d,"stock",rows[1]);
 assert.equal(sweep.checked,923);assert.equal(sweep.valid,24);
 assert.deepEqual(sweep.answers.map(a=>a.others.length),[1,7,6]);
 assert.equal(sweep.answers[0].others[0].code,"CCDEFF");
 assert.deepEqual(sweep.answers.flatMap(a=>a.others.filter(x=>!x.prior).map(x=>x.code)),["BBCDDG","CCDFFF","CDFFFG","DDDEEE"]);
 assert.equal(b.challenge(d,"routes",rows[0]).checked,0);
 assert(Math.abs(total(x=>x.random.behaviors)-3.174193548387098)<1e-10);
 assert.throws(()=>b.study(d,ids,"stock",0));assert.throws(()=>b.study(d,["relay"],"stock",1));
 for(const id of ["routes","stock","news"]){
   const all=b.study(d,ids,id,12);
   assert.equal(all.verified.behaviors,all.patterns)
 }
});
