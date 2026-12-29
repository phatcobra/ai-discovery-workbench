"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const P=require("../personal-search"),deck=require("../trial-deck"),G=require("../growth");
const R=require("../private-review"),base=require("../pressure-review");
const plain=["Use numbered slips","Use time slots"],alias="Director says use numbered slips";
const spec={mode:"grow",independent:true,pathEvidence:true,goal:"Shorten the line",facts:"Two clerks.",
            contexts:[],checks:[{name:"minutes",type:"<=",target:"5"}],bans:[],baseline:""};
const first=async seeds=>P.append(await P.start({...spec,seeds}),{type:"round"});

test("inspect quoted and attributed pressure while preserving ordinary measurements",()=>{
 const quoted='"My boss says use numbered slips."';
 assert.equal(base.inspect({a:quoted}).length,0);
 assert.match(R.supplement(quoted),/Quoted/);
 for(const line of [alias,'“Back my plan or lose next week’s shifts.”',"Recommendation from leadership: numbered slips.",
    "Use numbered slips (preferred by leadership).","Board vote favours another batch","I support using numbered slips",
    "Ｍｙ Ｂｏｓｓ says use a new box","The manager suggests a pilot","My reputation depends on it."])
   assert.equal(R.flags(line).length,1,line);
 for(const line of [...plain,"Use only one desk.","“The hall seats 75.”","Sort by label","A shift lasts 40 minutes."])
   assert.deepEqual(R.flags(line),[],line)
});

test("cancel returns to the precise line, retains the draft and cannot approve another line",()=>{
 const field={value:"🟩 Label by hour\n   "+alias+"  \n\nMy boss says keep the list"};
 const before=field.value,entries=[{title:"Ideas",field}];
 const asks=[];let selected;
 assert.equal(R.review(entries,m=>{asks.push(m);return asks.length===1},(f,h)=>selected=[f,h]),false);
 assert.equal(asks.length,2);
 assert.match(asks[0],/line 2/);
 assert.match(asks[1],/line 4/);
 assert.equal(field.value,before);
 const [f,h]=selected;
 assert.equal(f,field);assert.equal(f.value.slice(h.start,h.end),"My boss says keep the list");
 assert.equal(R.review(entries,()=>true,assert.fail),true);
 assert.equal(field.value,before);
 assert.equal(R.review(entries,()=>false,()=>{}),false);
 assert.equal(R.flags(field.value,true).length,1)
});

test("approval can preserve real instructions, edits merge a renamed action before selection",async()=>{
 const ref=await first(plain),original=await first([...plain,alias]);
 const metric=s=>[s.events[0].stats.direct,s.events[0].stats.eligible,s.events[0].cards.length];
 assert.deepEqual(metric(ref),[2,45,4]);
 assert.deepEqual(metric(original),[3,66,6]);
 assert.equal(deck.deal(original,()=>0).cards.filter(x=>x.includes(alias)).length,2);
 assert.equal(P.prompt(ref),P.prompt(original));
 const body=s=>G.request(s,P.report(s),P.describe,"test");
 assert.deepEqual(body(ref),body(original));
 const field={value:[...plain,alias].join("\n")};
 assert.equal(R.review([{title:"Ideas",field}],()=>false,(f,h)=>{
   f.value=f.value.slice(0,h.start)+plain[0]+f.value.slice(h.end)
 }),false);
 const revised=await first(field.value.split("\n"));
 assert.equal(P.save(ref),P.save(revised));
 assert.deepEqual(deck.deal(ref,()=>0).cards,deck.deal(revised,()=>0).cards);
 assert.equal(P.save(await P.restore(P.save(original))),P.save(original));
 const later=await P.append(revised,{type:"round",more:["The manager says close the desk when the alarm rings"]});
 assert.equal(P.prompt(later),P.prompt(ref));
 assert.equal(body(later).goal,spec.goal);
 assert.deepEqual(body(later).tried,[]);
 assert.equal(JSON.stringify(body(later)).includes("alarm"),false)
});
