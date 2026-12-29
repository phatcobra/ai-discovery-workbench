"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {solve}=require("../rotation");

// Enumerate directly by increasing index. Do not use the optimizer's
// candidate list, duplicate handling, coverage table or score functions.
function combinations(n,k,first=0){
  if(!k)return [[]];
  const result=[];
  for(let i=first;i<=n-k;i++){
    for(const tail of combinations(n,k-1,i+1))result.push([i,...tail]);
  }
  return result;
}
const covered=(a,ids,j)=>ids.some(i=>a[i][j]==="1");
const exact=(x,lo=0)=>{
  assert.ok(Number.isSafeInteger(x)&&x>=lo,`invalid integer weight ${x}`);
  return BigInt(x);
};
const sum=xs=>xs.reduce((n,v)=>n+v,0n);

// A schedule's minimum covered weight is a lower bound. Every single
// available shortlist must score no more than the same bound against
// the returned distribution of situations, giving an upper bound.
function certify(a,k,answer){
  const n=a.length,m=a[0].length,nom=exact(answer.numerator),den=exact(answer.denominator,1);
  assert.ok(nom<=den);
  assert.ok(Array.isArray(answer.scenarios)&&answer.scenarios.length===m);
  const dual=Array.from(answer.scenarios,x=>exact(x));
  assert.equal(sum(dual),den);
  assert.ok(Array.isArray(answer.plans)&&answer.plans.length>0);
  const columns=Array(m).fill(0n);
  let total=0n;
  function score(ids){return sum(dual.filter((_,j)=>covered(a,ids,j)))}
  for(const {ids,weight} of answer.plans){
    assert.ok(Array.isArray(ids));
    assert.equal(ids.length,k);
    let previous=-1;
    for(const i of ids){
      assert.ok(Number.isInteger(i)&&i>previous&&i<n);
      previous=i;
    }
    const w=exact(weight,1);
    total+=w;
    for(let j=0;j<m;j++)if(covered(a,ids,j))columns[j]+=w;
    assert.equal(score(ids),nom,"positive schedule weight on an inferior choice");
  }
  assert.equal(total,den);
  for(let j=0;j<m;j++){
    assert.ok(columns[j]>=nom);
    if(dual[j])assert.equal(columns[j],nom,"positive situation weight on a nonbinding column");
  }
  for(const ids of combinations(n,k))assert.ok(score(ids)<=nom,"an omitted shortlist beats the upper bound");
}
function run(a,k,num,den=1){
  const copy=a.slice();
  const answer=solve(a,k);
  assert.deepEqual(a,copy);
  certify(copy,k,answer);
  if(num!==undefined)assert.equal(BigInt(answer.numerator)*BigInt(den),BigInt(num)*BigInt(answer.denominator),
    JSON.stringify({a,k,num,den}));
  return answer;
}

// A different search: award each of six equally likely tickets any
// legal shortlist. Enumerate unordered multisets including repetitions.
// The certificate check above independently rules out any improvement
// even from lotteries using arbitrary real probabilities.
function sixTickets(a,k){
  const choices=combinations(a.length,k).map(ids=>Array.from(a[0],(_,j)=>+covered(a,ids,j)));
  let best=0;
  function assign(start,left,counts){
    if(!left){best=Math.max(best,Math.min(...counts));return}
    for(let i=start;i<choices.length;i++)assign(i,left-1,counts.map((v,j)=>v+choices[i][j]));
  }
  assign(0,6,Array(a[0].length).fill(0));
  return best;
}
test("every binary matrix through 3 × 3, every legal size, every six-ticket schedule",()=>{
  let games=0,comparisons=0;
  for(let n=1;n<=3;n++)for(let m=1;m<=3;m++){
    for(let mask=0;mask<2**(n*m);mask++){
      const bits=mask.toString(2).padStart(n*m,"0");
      const a=Array.from({length:n},(_,i)=>bits.slice(m*i,m*i+m));
      games++;
      for(let k=1;k<=n;k++){
        run(a,k,sixTickets(a,k),6);
        comparisons++;
      }
    }
  }
  assert.equal(games,682);
  assert.equal(comparisons,1934);
});
test("all 256 two-option two-situation records distinguish a pass from missing or conflicting evidence",()=>{
  for(let i=0;i<256;i++){
    const text=Array.from(i.toString(4).padStart(4,"0"),x=>"01?!"[x]).join("");
    const a=[text.slice(0,2),text.slice(2)];
    for(const k of [1,2])run(a,k,sixTickets(a,k),6);
  }
});
test("two isolated situations and a triangle require unequal marginal allocations",()=>{
  const a=["10000","01000","00110","00011","00101"];
  for(const [k,num,den] of [[1,2,7],[2,4,7],[3,4,5]]){
    const result=run(a,k,num,den);
    assert.deepEqual(solve(a.slice(),k),result);
    run(a.slice().reverse().map(x=>[2,1,3,4,0].map(j=>x[j]).join("")),k,num,den);
    run([...a,a[1],a[1],"00000"],k,num,den);
    run(a.map(x=>x+x[4]),k,num,den);
    run(a.map(x=>x+"?"),k,0);
    run(a.map(x=>x+"!"),k,0);
    run([...a,"11111"],k,1);
  }
});
test("seven cyclic triples have identical single scores, every pair covers five, some trios cover all",()=>{
  const lines=Array.from({length:7},(_,i)=>Array.from({length:7},(_,j)=>Number([0,1,3].includes((j+7-i)%7))).join(""));
  run(lines,1,3,7);run(lines,2,5,7);run(lines,3,1);
});
test("full dimensions with the only universal option last and 4,060 triples",()=>{
  const a=Array.from({length:29},(_,i)=>Array.from({length:22},(_,j)=>+(i%22===j)).join(""));
  a.push("1".repeat(22));
  run(a,1,1);run(a,3,1);
});
test("the independent verifier catches broken bounds, invented success and invalid choices",()=>{
  const a=["100","010","001"];
  const right={numerator:1,denominator:3,scenarios:[1,1,1],plans:a.map((_,id)=>({ids:[id],weight:1}))};
  certify(a,1,right);
  for(const edit of [{numerator:2},{numerator:0},{denominator:0},{scenarios:[2,1,0]},
    {plans:[{ids:[1],weight:3}]},{plans:[{ids:[0,1],weight:3}]},{plans:[{ids:[3],weight:3}]},
    {scenarios:[1,1.01,.99]},{plans:[...right.plans,{ids:[0],weight:0}]}]){
    assert.throws(()=>certify(a,1,{...right,...edit}));
  }
});
test("bad dimensions, ambiguous values and out-of-range reservations are rejected",()=>{
  for(const a of [null,[],{},[""],["10","1"],["x"],["０"],["1 "],["1\n"],["1",0],[[]],[[1]],["1",null],
                  Array(2),["0".repeat(23)],Array(31).fill("1")])assert.throws(()=>solve(a,1));
  for(const k of [0,-1,1.1,null,true,"1",NaN,Infinity,4])assert.throws(()=>solve(["1","1","1","1"],k));
  assert.throws(()=>solve(["1","1"],3));
});
