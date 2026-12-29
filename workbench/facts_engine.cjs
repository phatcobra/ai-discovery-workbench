"use strict";
const {prepare}=require("./fact_lab.js");
const input=require("node:readline").createInterface({input:process.stdin,crlfDelay:Infinity});
function add(total,k,n=1){total[k]=(total[k]||0)+n}
function count(problem){
  const heads=new Set(problem.rules.map(r=>Math.ceil(r.at(-1)/2)));
  const inputs=problem.rules.flatMap(r=>r.slice(0,-1)).map(x=>2*Math.ceil(x/2)-1);
  const watch=process.argv.includes("--inputs")?new Set(inputs.filter(x=>!heads.has(Math.ceil(x/2)))):null;
  const theory=prepare(problem,watch);
  const stats={},solved=[];
  for(const q of problem.queries){
    const {base,probes}=theory.inspect(q);
    const mirror=theory.verdict(theory.initial,theory.opposite(q));
    if(({open:"open",yes:"no",no:"yes",conflict:"conflict"})[base]!==mirror)throw Error("Mirror mismatch");
    add(stats,base);
    solved.push(base);
    if(base!=="open")continue;
    const found=new Set(),direct=new Set(),one=new Set(),two=new Set();
    let single=0,pair=0;
    for(const p of probes){
      const isOne=p.ids.length===1;
      if(p.proper){if(isOne)single++;else pair++}
      for(const t of p.outcomes){
        add(stats,(isOne?"one_":"two_")+t.end);
        if(!t.minimal)continue;
        (isOne?one:two).add(t.end);found.add(t.end);
        if(p.direct)direct.add(t.end)
      }
    }
    for(const [name,choices] of [["one",one],["all",found],["direct",direct],["pairMinimal",two]]){
      add(stats,name+"Count",choices.size);
      add(stats,name+"_"+(choices.size===2?"both":choices.size===0?"neither":choices.has("yes")?"onlyYes":"onlyNo"))
    }
    add(stats,"pairOnlySides",[...two].filter(y=>!one.has(y)).length);
    add(stats,"beyondDirect",[...found].filter(y=>!direct.has(y)).length);
    if(single)add(stats,"decisiveSingle");
    if(pair)add(stats,"decisivePair");
    if(pair&&!single)add(stats,"decisivePairOnly");
    if(single||pair)add(stats,"decisive");
    add(stats,"decisiveSingleTests",single);
    add(stats,"decisivePairTests",pair);
    if(found.size===2&&!(pair||single))add(stats,"bothNoTest")
  }
  return [solved,stats]
}
input.on("line",line=>process.stdout.write(JSON.stringify(count(JSON.parse(line)))+"\n"));
