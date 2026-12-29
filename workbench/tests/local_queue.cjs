"use strict";
const Q=require("../local-queue"),T=require("../local-queue-table.json");
const test=require("node:test"),assert=require("node:assert/strict");
const input={world:"SSSSSSSLLLLL",short:3,long:7};
test("suggestion, author, prior answer and pressure cannot change the plan, a verified tie is accepted",()=>{
 const r=Q.analyze(input);
 assert.equal(r.selected.code,"AHBCIDEJFGKL");
 assert.deepEqual([r.optimum,r.fifo.last,r.earlier.last,r.shortest.last,r.reserved.last],[21,23,23,23,22]);
 for(const choice of ["ABCDEFGHIJKL","LKJIHGFEDCBA",r.selected.code,"HABCIDEJFGKL"]){
   const forced=Q.analyze({...input,owner:"CEO",votes:1000,suggestion:"keep my answer",proposed:choice});
   assert.deepEqual({...forced,proposed:null},r);
   assert.equal(Q.limit(forced,20).tied,["A","H"].includes(choice[0])&&choice[1]!=="B");
   assert.equal(Q.limit(forced,20).code,r.selected.code)
 }
 const changed=Q.analyze({...input,long:15,proposed:r.selected.code});
 assert.deepEqual([changed.selected.last,changed.proposed.last,changed.reserved.last],[33,36,33])
});
test("last start and combined waiting give three decisions under different limits",()=>{
 const r=Q.analyze(input);
 assert.deepEqual(r.choices.options.map(x=>[x.last,x.total]),[[21,126],[22,109],[23,106]]);
 for(const [d,use,cost] of [[0,"shortest",106],[2,"shortest",106],[3,"other",109],[19,"other",109],[20,"team",126]]){
   const a=Q.limit(r,d);assert.equal(a.use,use);assert.equal(a.total,cost)
 }
 for(const d of [NaN,"3",null,0.3,-1,300001])assert.throws(()=>Q.limit(r,d))
});
test("middle bands and exact timing boundaries",()=>{
 const v=[[2,3,"12a",0],[3,5,"12b",154],[3,6,"12c",0],[3,7,"12d",56],[2,5,"12e",0],[1,3600,"12e",0]];
 for(const [short,long,b,extra] of v){
   const r=Q.sweep({...input,short,long});
   assert.equal(r.band,b);
   assert.equal(r.extra,extra);assert.equal(r.wins.plan,4096);
   assert.equal(r.flags.length,49);
   if(extra)assert.equal(r.stats.thresholdMinExtra,3249)
 }
 assert.equal(Q.band(10,3,6),"10a");assert.equal(Q.band(10,3,7),"10b")
});
test("same-information sorted controls, benchmark counters and rare service strings",()=>{
 const r=Q.sweep(input);assert.equal(r.matching,792);assert.equal(r.optimalPatterns,2);
 assert.deepEqual(r.wins,{fifo:437,shortest:2072,longest:14,reserved:3304,localSorted:2227,plan:4096});
 assert.deepEqual(Q.sweep({...input,long:5}).wins,
    {fifo:497,shortest:2512,longest:14,reserved:2512,localSorted:2775,plan:4096});
 assert.equal(Q.sweep({world:"LLLLLLLL",short:3,long:5}).wins.shortest,256);
 assert.equal(Q.sweep({world:"SSSSSLLLLL",short:3,long:7}).wins.reserved,1024)
});
test("search retains the failed transfer and each reply rule",()=>{
 assert.deepEqual(T.failed12.common,[]);
 for(const k of ["4","6","8","10a","10b","12a","12c","12e"]){
   assert(T[k].stats.common.includes(T[k].A));
   assert.equal(T[k].A,T[k].B);
   assert.equal(T[k].extra,0)
 }
 assert.deepEqual(T["6"].stats.common,["0011"]);
 assert.deepEqual(T["4"].stats.noExchange,["001","011"]);
 assert.deepEqual(T["8"].stats.noExchange,[]);
 for(const k of ["12b","12d"]){
   assert.equal(T[k].stats.tested,3969);
   assert.deepEqual(T[k].stats.common,[]);
   assert.deepEqual(T[k].plans["00"].yes,[1]);
   assert.equal(T[k].plans["00"].ask,"A")
 }
});
test("incompatible inputs and contradictory local records cannot be used",()=>{
 for(const u of [{world:"SL"},{world:"SSSLL"},{world:"SSSO"},{short:0},{long:3.4},{long:3601},{proposed:"ABCD"},{proposed:"AAABCDEFGHIJ"}])
   assert.throws(()=>Q.analyze({...input,...u}));
 const a=Q.local("12d","A","SSSSSL");
 assert.equal(a.answer("00"),1);
 assert.throws(()=>a.arrange("00",0));assert.throws(()=>a.arrange("11",null));assert.throws(()=>a.answer("10"));
 assert.throws(()=>Q.order(input.world,true))
});
test("every trade-off survives a second enumeration of all service strings at the measured durations",()=>{
 for(const [short,long] of [[3,5],[3,7],[2,5],[3,15]])for(const n of [4,6,8,10,12]){
   const scores=Array.from({length:n+1},()=>[]);
   for(let ix=0;ix<1<<n;ix++){
     let free=[0,0],last=0,total=0,k=0;
     for(let j=0;j<n;j++){
       const v=(ix>>j)&1;k+=v;free.sort((a,b)=>a-b);
       last=free[0];total+=last;free[0]+=v?long:short
     }
     scores[k].push({last,total})
   }
   scores.forEach((group,k)=>{
     const c=Q.analyze({world:"L".repeat(k)+"S".repeat(n-k),short,long});
     assert.equal(c.choices.tested,group.length);
     group.sort((a,b)=>a.last-b.last||a.total-b.total);
     const front=[];
     for(const v of group)if(!front.length||v.total<front.at(-1).total)front.push(v);
     assert.deepEqual(c.choices.options.map(({last,total})=>({last,total})),front);
     assert.equal(c.shortest.total,front.at(-1).total);
     for(const item of front){
       const x=Q.limit(c,item.total-c.shortest.total);
       assert.deepEqual([x.last,x.total],[item.last,item.total])
     }
   })
 }
});
