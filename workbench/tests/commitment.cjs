"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const packing=require("../personal-plan");

const metric=(name,op="",target="")=>({name,op,target:String(target)});
const item=(name,min,max,...values)=>({name,min:String(min),max:String(max),values:values.map(String)});
const points=result=>result.frontier.map(p=>[p.units,p.regret]);
const sum=xs=>xs.reduce((a,b)=>a+b,0);
const contains=(final,start)=>start.every((count,i)=>final.counts[i]>=count);

// Independent exhaustive oracle for small problems. Only integer and quarter-unit
// inputs below, so all sums, comparisons and subtractions are binary-exact.
function compare(plan,scenarios,prune=true){
  const {items,metrics,goal,direction}=plan;
  const sign=direction==="min"?1:-1;
  let starts=[[]];
  for(const a of items)starts=starts.flatMap(q=>Array.from(
    {length:+a.max-a.min+1},(_,i)=>[...q,+a.min+i]));
  const finals=starts.filter(q=>!plan.blocks.some(b=>b.every((v,i)=>v===q[i])))
    .map(counts=>({counts,totals:metrics.map((_,j)=>sum(counts.map((n,i)=>n*items[i].values[j])))}));
  const raw=[metrics.map(()=>""),...scenarios].map(row=>finals.filter(f=>
    metrics.every(({op,target},j)=>{
      const t=Number(row[j]||target),v=f.totals[j];
      return op===">="?v>=t:op==="<="?v<=t:op==="="?v===t:true;
    })
  ));
  const score=f=>sign*f.totals[goal];
  const cases=prune?raw.map(rows=>rows.filter(x=>!rows.some(y=>
    x!==y&&contains(x,y.counts)&&score(y)<=score(x)))):raw;
  const infeasible=cases.flatMap((s,i)=>s.length?[]:[i]);
  const original=JSON.stringify({plan,scenarios});
  const result=packing.commit(plan,scenarios,prune);
  assert.equal(JSON.stringify({plan,scenarios}),original);
  assert.equal(result.tested,starts.length);
  assert.deepEqual(result.infeasible,infeasible);
  if(infeasible.length){
    assert.deepEqual(result.frontier,[]);
    return result;
  }
  const optimal=cases.map(rows=>Math.min(...rows.map(score)));
  assert.deepEqual(result.optimal,optimal.map(v=>String(sign*v)));
  const costs=new Map(),bySize=new Map();
  // For each prefix try every legal completion independently in every scenario.
  for(const q of starts){
    const regret=Math.max(...cases.map((rows,i)=>Math.min(
      ...rows.filter(f=>contains(f,q)).map(score))-optimal[i]));
    if(!Number.isFinite(regret))continue;
    costs.set(q.join(),regret);
    bySize.set(sum(q),Math.min(bySize.get(sum(q))??Infinity,regret));
  }
  const expected=[...bySize].sort(([a],[b])=>a-b)
    .filter(([n,r])=>![...bySize].some(([m,s])=>m>n&&s<=r))
    .map(([n,r])=>[n,String(r)]);
  assert.deepEqual(points(result),expected,original);
  for(const {units,regret,counts,finals:chosen} of result.frontier){
    assert.equal(chosen.length,cases.length);
    assert.equal(counts.length,items.length);
    assert.ok(counts.every(Number.isInteger));
    assert.equal(sum(counts),units);
    assert.equal(costs.get(counts.join()),Number(regret));
    const penalties=chosen.map((w,i)=>{
      assert.ok(contains(w,counts),"A committed unit was discarded");
      const f=cases[i].find(x=>x.counts.join()===w.counts.join());
      assert.ok(f,"Reported completion is excluded or does not satisfy this scenario");
      assert.deepEqual(w,{counts:f.counts,totals:f.totals.map(String),failed:[],blocked:false,ok:true});
      return score(f)-optimal[i];
    });
    assert.equal(String(Math.max(...penalties)),regret);
  }
  return result;
}

test("Lunch commitments survive every stated alternative, including the base case",()=>{
  const {plan,scenarios}=packing.lunch();
  const result=compare(plan,scenarios);
  assert.deepEqual(points(result),[[2,"0"],[4,"4"]]);
  assert.deepEqual(result.frontier[1].counts,[0,1,1,1,1,0]);
  const renamed=[["The chair demands five cartons now","This always works"],
    ["The chair insists nothing can be packed","Every option will fail"]];
  for(const [title,label] of renamed){
    const run=packing.commit({...plan,title,items:plan.items.map((a,i)=>({...a,name:label+i}))},scenarios);
    assert.deepEqual(run.frontier,result.frontier);
  }
});

test("120 seeded small pack problems agree with direct enumeration of starts and completions",()=>{
  let seed=643921;
  const draw=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(n*seed/4294967296)};
  let feasible=0,infeasible=0,tradeoffs=0;
  for(let i=0;i<120;i++){
    const items=Array.from({length:2+draw(3)},(_,j)=>{
      const lo=j===0?i%2:draw(2);
      return item("Pack "+j,lo,lo+1+draw(3),1+draw(5),draw(6)-1,1,(draw(19)-10)/4,draw(7)-3);
    });
    const min=sum(items.map(a=>+a.min));
    const plan={title:"Delivery "+i,items,goal:[3,4,0,1,2][i%5],direction:i%3?"min":"max",
      metrics:[metric("Meals",">=",draw(5)),metric("Drinks",">=",draw(4)-1),
        metric("Packs","<=",min+3+draw(4)),metric("Net cost"),metric("Bonus")],
      blocks:i%4?[items.map(a=>+a.min+draw(+a.max-a.min+1))]:[]};
    const scenarios=Array.from({length:i%6+1},(_,j)=>{
      const row=["","","","",""];
      const k=(i+j)%3;
      row[k]=String(+plan.metrics[k].target+(k===2?-1:1)*(1+Math.floor(j/3)));
      if(j===0&&i%7===0)row[0]="1000";
      if(j===2&&k!==1)row[1]=String(+plan.metrics[1].target+3);
      return row;
    });
    const result=compare(plan,scenarios,false);
    const trimmed=compare(plan,scenarios);
    assert.deepEqual(trimmed.infeasible,result.infeasible);
    assert.deepEqual(trimmed.optimal,result.optimal);
    if(result.infeasible.length)infeasible++;
    else feasible++;
    if(result.frontier.length>1)tradeoffs++;
  }
  assert.ok(feasible>=50&&infeasible>=15&&tradeoffs>=10);
});

test("Excluded final can be a valid start and separately feasible demands can conflict",()=>{
  const plan={title:"Either extra meal or extra drink",goal:2,direction:"min",
    metrics:[metric("Meals",">=",1),metric("Drinks",">=",0),metric("Size","<=",2)],
    items:[item("Rice",0,1,1,0,1),item("Soup",0,1,1,0,1),item("Milk",0,1,0,1,1)],
    blocks:[[1,0,0],[0,1,1]]};
  const separate=[["2","",""],["","1",""]];
  const result=compare(plan,separate,false);
  // Rice alone is prohibited as a final, so rice + milk has no valid proper sub-mix.
  assert.deepEqual(points(compare(plan,separate)),[[0,"0"],[1,"1"]]);
  assert.deepEqual(points(result),[[0,"0"],[1,"1"]]);
  assert.deepEqual(result.frontier[1].counts,[1,0,0]);
  assert.deepEqual(compare(plan,[...separate,["2","1",""]]).infeasible,[3]);
  assert.deepEqual(compare({...plan,blocks:[],items:[item("Empty",0,1,0,0,1)]},separate).infeasible,[0,1,2]);
});

test("Opposite costs and optimization directions preserve tiny regret at a very large offset",()=>{
  for(const [direction,prefix] of [["min",""],["max","-"]]){
    const plan={title:"Extra insert",direction,goal:0,blocks:[],
      metrics:[metric("Net"),metric("Inserts",">=",0)],
      items:[item("Fixed",9999,9999,prefix+"999999999999.999999999",0),
        item("Insert",0,1,prefix+"0.000000001",1)]};
    const r=packing.commit(plan,[["","1"]],false);
    assert.deepEqual(points(packing.commit(plan,[["","1"]])),[[9999,"0"]]);
    assert.deepEqual(points(r),[[9999,"0"],[10000,"0.000000001"]]);
    assert.equal(r.frontier[0].finals[0].totals[0],prefix+"9998999999999999.999990001");
    assert.equal(r.frontier[0].finals[1].totals[0],prefix+"9998999999999999.999990002");
  }
});

test("Do not increase the starting count with spare chairs",()=>{
  const plan={title:"Workshop",direction:"min",goal:0,blocks:[],
    metrics:[metric("Price","<=",15),metric("Seats",">=",4)],
    items:[item("Bench",0,2,5.25,3),item("Chair",0,5,2,1)]};
  const changes=[["","6"]];
  assert.deepEqual(points(compare(plan,changes,false)),[[1,"0"],[3,"0.75"],[4,"2.75"],[5,"6"]]);
  assert.deepEqual(points(compare(plan,changes)),[[1,"0"],[3,"0.75"]]);
  assert.deepEqual(packing.commit(plan,changes).frontier[1].counts,[0,3]);
});

test("A change must tighten an existing inequality and may not relax any other condition",()=>{
  const plan={title:"Fixed shipment",direction:"max",goal:3,blocks:[],
    metrics:[metric("Fruit",">=",1),metric("Space","<=",4),metric("Weight","=",2),metric("Credit")],
    items:[item("Box",0,2,1,1,1,-2)]};
  const good=["2","","",""];
  assert.deepEqual(points(compare(plan,[good,["","2","",""]])),[[2,"0"]]);
  for(const bad of [[],Array.from({length:7},(_,i)=>[String(i+2),"","",""]),
    [good,["2.0","","",""]],[["","","",""]],[["1.0","","",""]],[["0","2","",""]],
    [["2","5","",""]],[["2","","1",""]],[["2","","","7"]],[["2"]],[["2","","","",""]],
    [[2,"","",""]],[["2","NaN","",""]],[["1e3","","",""]],[null],null]){
    assert.throws(()=>packing.commit(plan,bad),JSON.stringify(bad));
  }
});
