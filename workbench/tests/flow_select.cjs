const {test}=require("node:test");
const a=require("node:assert/strict");
const {signatures,select}=require("../flow-select");
const profile=(id,bits,validity=1,signature=[id])=>({id,signature,vector:[...bits].map(Number),validity,pass:true});
const item=(d,ids)=>ids.map(w=>signatures(d,w));

test("physical aliases ignore names, reversed outcome order, scale, costs, repetition and inert returns",()=>{
  const d={cap:[7,15,5],moves:[
    {name:"popular",cost:1,take:[1,0,0],give:[[0,2,0],[1,0,3]]},
    {name:"unusual",cost:4,take:[4,0,1],give:[[4,0,3],[0,8,1]]},
    {cost:2,take:[0,5,0],give:[[0,5,0]]},
    {cost:2,take:[0,2,0],give:[[1,0,0]]},
    {cost:3,take:[3,0,0],give:[[2,2,0],[3,0,0]]}
  ]};
  const aliases=["-1,2,0","0,0,1"];
  for(const sig of item(d,[[0],[0,1],[1],[1,0,1],[2,1,2],[4,2,1]]))a.deepEqual(sig,aliases);
  a.deepEqual(signatures(d,[3]),["1,-2,0"]);
  a.deepEqual(signatures(d,[4]),["-1,2,0"]);
  a.deepEqual(signatures(d,[2]),["stop"]);
  a.deepEqual(signatures(d,[]),["stop"]);
  a.equal(select([profile("y","0101",1,signatures(d,[4]))],[profile("x","1100",1,aliases)],.7)[0].decision,"mechanism");
  for(const word of [[5],[-1],[undefined],["0"],null])a.throws(()=>signatures(d,word));
  for(const give of [[],[[0]],[[1,2,NaN]],[[1,2,-1]]]){
    a.throws(()=>signatures({...d,moves:[{take:[0,0,0],give}]},[0]))
  }
});

test("score changes after admission and the newest accepted plan can defeat a high-validity repeat",()=>{
  const rows=[profile("A","11110000"),profile("B","11101000",.9),profile("C","11001100",.8),
    profile("D","11001100",.7),profile("E","00110011",.6)];
  const result=select(rows,[],.5);
  a.deepEqual(result.map(x=>x.decision),["accepted","accepted","accepted","duplicate","correlated"]);
  a.deepEqual(result.map(x=>x.rank),[1,3,2,null,null]);
  a.deepEqual(result.map(x=>x.score),[1,.45,.8,0,0]);
  a.equal(result[1].correlation,.5);
  a.equal(result[3].against,"C");
  a.equal(result[4].correlation,-1);
  a.equal(result[4].measure,"pearson");
  a.equal(result[4].against,"C")
});

test("mechanism rejection explains the shared transition even if the closest behavior came from a different program",()=>{
  const first=profile("A","1100"),same=profile("B","1010"),q=profile("C","1010",1,["A","C"]);
  const [result]=select([q],[first,same],.9);
  a.equal(result.decision,"mechanism");a.equal(result.against,"A");
  a.equal(result.closest,"B");a.equal(result.score,0);a.equal(result.correlation,1)
});

test("constant profiles expose undefined correlation, exact copies and opposites cannot pass",()=>{
  const prior=profile("P","1111");
  const run=(bits,cut=.5)=>select([profile("T",bits)],[prior],cut)[0];
  const equal=run("1111"),opposite=run("0000"),balanced=run("1010",0),partial=run("1000");
  for(const row of [equal,opposite,balanced,partial]){
    a.equal(row.correlation,null);a.equal(row.measure,"agreement")
  }
  a.equal(equal.decision,"duplicate");a.equal(opposite.decision,"correlated");
  a.equal(balanced.score,1);a.equal(partial.score,.5);a.equal(partial.rank,1);
  a.equal(run("1000",.49999).decision,"correlated")
});

test("no route to admission for zero validation, failures, unknown outcomes or malformed profiles",()=>{
  const failed=profile("F","1100"),b=profile("B","1100",0),c=profile("C","1100",.01);
  failed.pass=false;
  const [bad,none,good]=select([failed,b,c],[],.9);
  a.equal(bad.decision,"failed-base");a.equal(none.decision,"failed-validation");a.equal(good.rank,1);
  a.equal(good.closest,null);a.equal(good.novelty,1);a.equal(good.score,.01);
  for(const delta of [{validity:null},{validity:2},{validity:NaN},{validity:-1},{pass:1},{id:""},
                       {vector:[]},{vector:[1,0,null]},{signature:[]},{signature:[2]}]){
    a.throws(()=>select([{...c,...delta}],[],.5))
  }
  for(const t of [1,-.1,Infinity,NaN,"0.8",null])a.throws(()=>select([c],[],t));
  a.throws(()=>select([c],[profile("D","1")],.5));
  a.throws(()=>select([c,c],[],.5));
  a.throws(()=>select([c],[c],.5));
  a.deepEqual(select([],[],.5),[])
});

test("labels, origin, input order and archive order cannot steer a fixed opaque ID or alter inputs",()=>{
  const q=[profile("R","11101000"),profile("A","11001100",.5),profile("B","11001100",.5)];
  const history=[profile("H","11110000"),profile("G","00001111")];
  const copy=structuredClone([q,history]);
  const run=(batch,prior)=>Object.fromEntries(select(batch,prior,.7).map((r,i)=>[batch[i].id,r]));
  const actual=run(q,history);
  a.equal(actual.R.rank,1);a.equal(actual.R.against,"G");
  a.equal(actual.A.rank,2);a.equal(actual.B.rank,null);
  const swapped=q.slice().reverse().map(r=>({...r,author:"expert",score:1234,role:"decoy",label:"best"}));
  a.deepEqual(run(swapped,history.slice().reverse()),actual);
  a.deepEqual([q,history],copy)
});

test("independent centered-product reference for all 4,096 pairs of six binary outcomes",()=>{
  const vectors=Array.from({length:64},(_,i)=>i.toString(2).padStart(6,"0"));
  for(const x of vectors)for(const y of vectors){
    const one=profile("X",x),two=profile("Y",y);
    const center=v=>v.map(i=>i-v.reduce((a,b)=>a+b)/v.length);
    const dot=(a,b)=>a.reduce((t,x,i)=>t+x*b[i],0);
    const a1=center(one.vector),a2=center(two.vector),scale=Math.sqrt(dot(a1,a1)*dot(a2,a2));
    const expected=scale?dot(a1,a2)/scale:one.vector.reduce((n,v,i)=>n+(v===two.vector[i]?1:-1),0)/6;
    const [r]=select([one],[two],.73);
    a.ok(Math.abs(1-Math.abs(expected)-r.novelty)<1e-12);
    if(scale)a.ok(Math.abs(expected-r.correlation)<1e-12);
    else a.equal(r.correlation,null);
    a.equal(r.decision,x===y?"duplicate":Math.abs(expected)>.73?"correlated":"accepted")
  }
});
