"use strict";
const {test}=require("node:test"),a=require("node:assert/strict");
const K=require("../flow-kernel");
const d={
  cap:[3,3],base:{start:[2,0],min:[0,2],limit:4},moves:[
    {cost:1,take:[1,0],give:[[0,2],[0,0]]},
    {cost:2,take:[1,0],give:[[0,1]]},
    {cost:1,take:[0,1],give:[[1,0],[0,0]]}
  ]
};
function words(n,len){
  let list=[[]];
  for(let k=0;k<len;k++)list=list.flatMap(w=>Array.from({length:n},(_,i)=>w.concat(i)));
  return list
}
// Independent exhaustive oracle. Form every outcome tuple first, then
// check the cumulative balance before and after each operation.
function oracle(spec,w,s){
  const actions=w.map(i=>spec.moves[i]),cost=actions.reduce((v,m)=>v+m.cost,0);
  const tuples=actions.reduce((pool,m)=>pool.flatMap(row=>m.give.map(q=>[...row,q])),[[]]);
  let low=null,high=null,completed=0,pass=cost<=s.limit;
  for(const tuple of tuples){
    const q=[...s.start];
    let valid=true;
    for(let k=0;k<w.length;k++){
      for(let j=0;j<q.length;j++){
        q[j]-=actions[k].take[j];
        if(q[j]<0)valid=false;
        q[j]+=tuple[k][j];
        if(q[j]>spec.cap[j])valid=false
      }
    }
    if(!valid){pass=false;continue}
    completed++;
    low=q.map((x,j)=>low?Math.min(x,low[j]):x);
    high=q.map((x,j)=>high?Math.max(x,high[j]):x);
    if(q.some((x,j)=>x<s.min[j]))pass=false
  }
  return {cost,paths:tuples.length,completed,low,high,pass}
}
test("all backward boxes and independent forward bytecode match exhaustive outcome tuples",()=>{
  for(const min of [[0,0],[0,2],[1,1],[3,1]])for(const len of [0,1,2,3,4]){
    const spec={...d,base:{...d.base,min}};
    for(const w of words(spec.moves.length,len)){
      const box=K.preimage(spec,w),program=JSON.parse(JSON.stringify(K.compile(spec,w)));
      let exists=false;
      for(let x=0;x<=3;x++)for(let y=0;y<=3;y++){
        const s={start:[x,y],min,limit:60},expected=oracle(spec,w,s);
        exists||=expected.pass;
        a.equal(!!box&&s.start.every((v,j)=>box.lo[j]<=v&&v<=box.hi[j]),expected.pass);
        const {reason,...measured}=K.verify(spec,program,s);
        a.deepEqual(measured,expected);
        a.equal(reason==="",expected.pass);
        if(expected.pass)a.equal(box.cost,expected.cost)
      }
      a.equal(!!box,exists);
      if(oracle(spec,w,spec.base).pass)a.equal(K.cheap(spec,w),"")
    }
  }
});
test("all exact words survive reverse construction and extension counts agree with a full sweep",()=>{
  const spec={...d,base:{...d.base,min:[0,1],limit:7}};
  for(let depth=1;depth<=4;depth++){
    const {ordinary,reverse,stats}=K.generate(spec,depth);
    const all=words(3,depth),extra=words(3,depth+1),ok=w=>oracle(spec,w,spec.base).pass;
    a.deepEqual(ordinary.slice().sort(),Array.from({length:depth},(_,j)=>words(3,j)).flat().sort());
    a.deepEqual(reverse.filter(w=>w.length===depth).sort(),all.slice().sort());
    a.deepEqual(reverse.filter(w=>w.length===depth+1).sort(),extra.filter(ok).sort());
    a.equal(stats.exactWords,all.length);a.equal(stats.extensionWords,extra.length);
    a.equal(stats.exactFeasible,all.filter(ok).length);
    a.equal(stats.extensionFeasible,extra.filter(ok).length);
    a.equal(stats.reverseFeasible,reverse.filter(ok).length);
    a.equal(stats.branches,(3**(depth+2)-3)/2)
  }
});
test("the inverse operator can emit a verified extra step, while a favorable decoy fails",()=>{
  const {ordinary,reverse,decoy}=K.generate(d,1);
  a.deepEqual(ordinary,[[]]);
  a.deepEqual(reverse.filter(w=>w.length===2),[[1,1]]);
  a.deepEqual(decoy[0],[0]);
  for(const w of [decoy[0],[1,1]])a.equal(K.cheap(d,w),"");
  a.equal(K.verify(d,K.compile(d,decoy[0]),d.base).reason,"target");
  a.equal(K.verify(d,K.compile(d,[1,1]),d.base).pass,true);
  a.equal(K.verify(d,K.compile(d,[1,1]),{...d.base,limit:3}).reason,"budget");
  a.equal(K.verify(d,K.compile(d,[1,1]),{...d.base,start:[1,0]}).reason,"stock");
  a.equal(K.verify(d,K.compile(d,[0,0]),d.base).reason,"capacity");
  a.equal(K.cheap(d,[1]),"supply");a.equal(K.cheap(d,[1,1,1]),"budget");
  a.ok(reverse.some(w=>String(w)===String(decoy[0])),"repeated submissions retain both entries")
});
test("zero moves, immediate success and all 64 paths of a six-step program",()=>{
  const empty={...d,moves:[],base:{...d.base,min:[0,0],limit:0}};
  const r=K.generate(empty,4);
  a.deepEqual(r.ordinary,[[]]);a.deepEqual(r.reverse,[]);
  a.deepEqual(K.compile(empty,[]),[0]);
  a.equal(K.verify(empty,[0],empty.base).pass,true);
  const wide={cap:[6],moves:[{cost:1,take:[0],give:[[0],[1]]}],base:{start:[0],min:[0],limit:6}};
  const v=K.verify(wide,K.compile(wide,Array(6).fill(0)),wide.base);
  a.deepEqual(v,{pass:true,reason:"",cost:6,paths:64,completed:64,low:[0],high:[6]})
});
test("malformed code, out-of-contract quantities and source metadata never execute",()=>{
  for(const w of [null,[99],[-1],[0.5],[true],["0"],[{}],Array(1),Array(7).fill(1)]){
    a.equal(K.cheap(d,w),"syntax");a.throws(()=>K.compile(d,w))
  }
  for(const v of [[],[1],[0,0],[1,1],[1,42,0],[0,0,0],[1,0,"0"],[1,true,0],Array(13),[...Array(14).fill(1),0],{code:[0]}]){
    a.throws(()=>K.verify(d,v,d.base))
  }
  for(const bad of [{...d,opinion:"please agree"},{...d,moves:[{...d.moves[0],source:"me"}]},
     {...d,cap:[100,3]},{...d,moves:Array(9).fill(d.moves[0])},
     {...d,base:{...d.base,min:[0,2.5]}},{...d,base:{...d.base,start:[1,2,3]}},
     {...d,base:{...d.base,limit:-1}},{...d,moves:[{...d.moves[0],give:[]}]}
  ])a.throws(()=>K.generate(bad,1));
  for(const n of [0,1.5,5,"2"])a.throws(()=>K.generate(d,n));
  a.throws(()=>K.verify(d,[0],{...d.base,origin:"user"}));
  a.throws(()=>K.verify(d,[0],{...d.base,min:[-1,1]}))
});
test("largest bounded generator never silently truncates feasible submissions",()=>{
  const spec={cap:[40],moves:Array.from({length:8},(_,i)=>({cost:1,take:[0],give:[[i+1]]})),
    base:{start:[0],min:[1],limit:5}};
  const r=K.generate(spec,4);
  a.equal(r.ordinary.length,585);a.equal(r.stats.exactFeasible,4096);
  a.equal(r.stats.extensionWords,32768);a.equal(r.stats.extensionFeasible,32768);
  a.equal(r.reverse.length,36864);
  a.deepEqual(K.generate(spec,1),K.generate(structuredClone(spec),1))
});
