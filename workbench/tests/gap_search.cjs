"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const G=require("../gap-search"),M=require("../missing-mix");
const pool=require("../pool-study.json"),borrow=require("../borrow-study.json"),audit=require("../borrow-check.json");
test("browser arithmetic reproduces all 1080 published score triples",()=>{
 for(const [i,key] of ["rows","vsRows","bothRows"].entries()){
  for(const row of pool[key]){
   const p=pool.profiles[row.topic];
   assert.equal(p.counts.reduce((s,v)=>s+v[2],0),row.groups);
   for(const {arms,scores} of Object.values(row.methods)){
    assert.deepEqual(G.replay(p,arms,i+1),scores);
    assert.deepEqual(G.replay(p,arms.slice().reverse(),0),[scores[1],scores[1],scores[2]])
   }
  }
 }
 assert.throws(()=>G.replay(pool.profiles[0],[1,2,4,40]))
});
test("four repeated sources sample without replacement and keep misses",()=>{
 const p={slots:[1],counts:[[1,"1",1],[0,"0",4]]};
 assert.deepEqual(G.replay(p,[0,0,0,0],1),[0,2304,2304]);
 assert.deepEqual(G.replay(p,[0,0,0,0],2),[2304,2304,2304])
});
test("question overlap helps at 20 but the additional step is sensitive to clipping",()=>{
 const read=(data,limit)=>["popular","direct","bridge"].map(k=>data.reduce((s,r)=>s+r.methods[k].positions.filter(x=>x<=limit).length,0));
 assert.deepEqual(read(borrow.rows,20),[5,43,43]);assert.deepEqual(read(borrow.rows,80),[13,90,96]);
 assert.deepEqual(read(audit.full,80),[15,111,111]);assert.deepEqual(read(audit.loose,80),[15,110,110]);
 assert.deepEqual(["popular","direct","bridge"].map(k=>audit.strict.reduce((s,r)=>s+r[k].filter(n=>n<=20).length,0)),[4,40,40]);
 assert.equal(audit.grid.reduce((n,r)=>n+r.ranks.length,0),6)
});
test("a linking task reaches an unconnected answer, not an unrelated list",()=>{
 const result=G.ideas("paper\nfilm","film\nplate\n\nplate\nwheel\n\nshoe","");
 assert.deepEqual(result.borrowed.map(x=>x.text),["plate","wheel"]);
 assert.equal(result.borrowed[1].near,0);assert.equal(result.borrowed[1].match,null)
});
test("changing the optional key cannot change proposals, order or evidence of origin",()=>{
 const a=G.ideas("gold foil\nsilver foil\ngold leaf","gold leaf\nprint","silver leaf"),
 b=G.ideas("silver foil\ngold leaf\ngold leaf\ngold foil","print\ngold leaf","print");
 assert.equal(a.joined[0].text,"silver leaf");assert.equal(a.joined[0].match,true);
 assert.equal(b.joined[0].match,false);
 const clean=d=>JSON.stringify(d,(k,v)=>k==="match"?null:v);
 assert.equal(clean(a),clean(b));
 assert.equal(G.ideas("gold foil\nsilver foil\ngold leaf","silver leaf","").joined.length,0);
 assert.throws(()=>G.ideas("","",""))
});
test("unusual keys, missing numbers and invalid seeds cannot enter the order search",()=>{
 const q={items:{B:[1,0,0,1],C:[0,1,1,2]},budget:4,limit:2,min:[1,1,1],seeds:["B","C"]};
 assert.equal(M.solve(q).eligible,0);
 const min=[1,2,3];
 delete min[1]; // Keep the length and leave the middle constraint absent.
 for(const change of [{items:{"":[1,0,0,1],B:[1,0,0,1],CD:[0,1,1,2]}},{min},{seeds:["A"]},{seeds:["BBBC"]},{budget:-1},{limit:0}])
   assert.throws(()=>M.solve({...q,...change}))
});
