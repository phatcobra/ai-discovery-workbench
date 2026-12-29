"use strict";
const {test}=require("node:test"),a=require("node:assert/strict");
const {count}=require("../route-count");
// Reference search over the actual outcome tree. No boxes, memoization, or
// dependence on the discovery solver. Each word has its own list of paths.
function brute(d,s=d.base){
  const winners=[],losers=[];
  function walk(paths,word,paid){
    if(paths.every(row=>row.every((x,i)=>x>=s.min[i]))){
      winners.push({word,paid});return
    }
    let extended=false;
    for(const [id,move] of d.moves.entries()){
      if(paid+move.cost>s.limit)continue;
      if(paths.some(row=>row.some((x,i)=>x<move.take[i])))continue;
      const out=paths.flatMap(row=>move.give.map(g=>row.map((x,i)=>x-move.take[i]+g[i])));
      if(out.some(row=>row.some((x,i)=>x>d.cap[i])))continue;
      extended=true;
      walk(out,word.concat(id),paid+move.cost)
    }
    if(!extended)losers.push(word)
  }
  walk([s.start],[],0);
  winners.sort((x,y)=>x.paid-y.paid||x.word.join("").localeCompare(y.word.join("")));
  const groups=[];
  for(const {word,paid} of winners){
    const mask=[...new Set(word)].reduce((sum,i)=>sum+2**i,0);
    const g=groups.find(x=>x.mask===mask);
    if(g)g.count=String(Number(g.count)+1);
    else groups.push({mask,count:"1",cost:paid,word})
  }
  groups.sort((x,y)=>x.mask-y.mask);
  return {status:"complete",wins:String(winners.length),dead:String(losers.length),best:winners[0]?.paid??null,groups}
}
function compare(d,s=d.base){
  const result=count(d,s),{stats,...actual}=result;
  a.deepEqual(actual,brute(d,s));
  a.ok(stats.peak>=1&&stats.states>=stats.peak&&stats.transitions>=0);
  a.deepEqual(JSON.parse(JSON.stringify(result)),result);
  return result
}
const single=(cost,take,give)=>({cost,take:[take],give:give.map(x=>[x])});
const problem=(moves,start,min,limit,cap=5)=>({cap:[cap],moves,base:{start:[start],min:[min],limit}});
test("terminal stops, including empty success, empty failure and a budget of zero",()=>{
  const d=problem([single(1,0,[1])],1,1,5);
  a.deepEqual(compare(d).groups,[{mask:0,count:"1",cost:0,word:[]}]);
  a.equal(compare(d,{start:[0],min:[1],limit:0}).dead,"1");
  a.equal(compare(problem([],0,1,5)).best,null);
  a.equal(compare(problem([],1,1,0)).wins,"1");
  const done=compare(problem([single(1,0,[1]),single(3,0,[1,2])],0,1,5));
  a.equal(done.wins,"2");a.equal(done.dead,"0");a.equal(done.best,1);
});
test("all paths must be safe, including those that reached the target early",()=>{
  const d=problem([single(1,0,[0,2]),single(1,1,[2])],0,2,4,2);
  const r=compare(d);
  // After the first move the states are 0 and 2. Repeating it risks overflow.
  // The other step cannot take its input from state 0. No safe continuation.
  a.equal(r.wins,"0");a.equal(r.dead,"1");
  const swapped=structuredClone(d);
  swapped.moves[0].give.reverse();
  a.deepEqual(count(swapped),r);
});
test("words retain multiplicity when bounds coalesce, with distinct masks and witness costs",()=>{
  const d=problem([single(1,0,[1]),single(2,0,[2]),single(1,0,[0])],0,4,6);
  const result=compare(d),g=result.groups.find(x=>x.mask===3);
  a.equal(g.cost,4);a.deepEqual(g.word,[0,0,1]);
  a.ok(+g.count>=3);
  a.ok(result.groups.some(x=>x.mask===7));
});
test("3,600 bounded small contracts agree with independent exhaustive outcome replay",()=>{
  const library=[single(1,0,[0]),single(1,0,[1]),single(1,0,[0,2]),single(1,1,[0,2]),single(2,1,[3]),single(2,2,[0,1])];
  let trials=0;
  for(const x of library)for(const y of library)for(let start=0;start<=4;start++)
    for(let min=0;min<=4;min++)for(let limit=1;limit<=4;limit++){
      compare(problem([x,y],start,min,limit,4));trials++
    }
  a.equal(trials,3600)
});
test("joint outcomes can be anti-correlated or coupled and still have exact universal bounds",()=>{
  let trials=0;
  for(const give of [[[1,0],[0,1]],[[0,0],[1,1]],[[1,2],[2,1]]]){
    const d={cap:[3,3],moves:[
      {cost:1,take:[0,0],give},
      {cost:1,take:[1,0],give:[[0,1],[0,2]]},
      {cost:2,take:[0,1],give:[[2,0]]}
    ],base:{start:[0,0],min:[2,2],limit:5}};
    for(let x=0;x<=3;x++)for(let y=0;y<=3;y++)
      for(let i=0;i<=3;i++)for(let j=0;j<=3;j++){
        compare(d,{start:[x,y],min:[i,j],limit:5});trials++
      }
  }
  a.equal(trials,768)
});
test("all 60 steps and integer counts beyond floating-point precision are retained",()=>{
  const d=problem([single(1,0,[1]),single(1,1,[2])],1,61,60,62);
  const result=count(d),big=2n**60n;
  a.equal(result.wins,String(big));a.equal(result.dead,"0");a.equal(result.best,60);
  a.deepEqual(result.groups.map(x=>[x.mask,x.count,x.word.length]),[[1,"1",60],[2,"1",60],[3,String(big-2n),60]]);
  const missing=count(d,{...d.base,min:[62]});
  a.equal(missing.wins,"0");a.equal(missing.dead,String(big));a.equal(missing.best,null);
  const paired=problem([single(1,0,[1,2]),single(1,1,[2])],1,47,46,93);
  // 2**46 different words, each with one or more possible outcome paths.
  a.equal(count(paired).wins,String(2n**46n));
});
test("resource exhaustion yields no partial score or impossibility claim",()=>{
  const cap=Array(8).fill(60),base={start:cap.map(()=>0),min:cap.slice(),limit:60};
  const moves=cap.map((_,i)=>({cost:1,take:base.start,give:[cap.map((_,j)=>+(j===i))]}));
  const r=count({cap,moves,base});
  a.deepEqual(Object.keys(r).sort(),["reason","status"]);a.equal(r.status,"unknown");a.ok(r.reason)
});
test("invalid contracts, leaked metadata, unbounded costs and malformed vectors fail closed",()=>{
  const d=problem([single(1,0,[1])],0,1,2);
  for(const invalid of [null,{},true,{...d,source:"I prefer 1"},{...d,cap:[]},{...d,cap:[0]},{...d,cap:[100]},
    {...d,moves:[single(0,1,[0])]},{...d,moves:[single(-1,0,[1])]},{...d,moves:[single(61,0,[1])]},
    {...d,moves:[single(1,0,[])]},{...d,moves:[single(1,-1,[1])]},{...d,moves:[single(1,0,[100])]},
    {...d,moves:[single(1,0,[1,2,3])]},{...d,moves:Array(9).fill(d.moves[0])},
    {...d,moves:[{...d.moves[0],label:"go"}]},{...d,base:{...d.base,start:Array(1)}}]){
    a.throws(()=>count(invalid))
  }
  for(const bad of [{start:[-1]},{start:[6]},{min:[6]},{min:[true]},{min:[1,2]},{limit:-1},
     {limit:61},{limit:1.5},{limit:NaN},{limit:"2"},{origin:"source"}]){
    a.throws(()=>count(d,{...d.base,...bad}))
  }
});
