"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const P=require("../personal-search"),I=require("../independent-rounds");
const rules={mode:"grow",independent:true,goal:"Move supplies",facts:"",baseline:"Original",seeds:["A","B","C"],
  contexts:["job fails"],bans:[],checks:[{name:"use",type:">=",target:"1"},{name:"use",type:"<",target:"5"}]};
const first=async(extra={})=>P.append(await P.start({...rules,...extra}),{type:"round"});
const record=(s,id,values)=>P.append(s,{type:"observe",id,values,source:"Trace"});
const advice=s=>I.decision(P.report(s));
const row=(s,id)=>P.report(s).rows.find(r=>r.id===id);

test("a banned comparator retains measured outcomes but never earns a recommendation",async()=>{
  const s=await first({baseline:"Use RED   film",bans:["Ｒed\u200b film!"]});
  const {ordinary,rows}=P.report(s);
  assert.equal(ordinary.comparisonOnly,true);
  for(const v of [s,await record(s,ordinary.id,["2","2"]),await record(s,ordinary.id,["9","9"])]){
    assert.match(advice(v),/comparison only/);
    assert.doesNotMatch(advice(v),/Keep it unless|before switching/);
    assert.equal(P.report(v).passing.length,0)
  }
  const t=await record(await record(s,ordinary.id,["2","2"]),rows[1].id,["3","3"]);
  assert.equal(P.report(t).ordinary.status,"pass");
  assert.deepEqual(P.report(t).passing.map(x=>x.id),[rows[1].id]);
  assert.match(advice(t),/Repeat the passing alternative/);
  assert.deepEqual(P.report(await P.restore(P.save(t))),P.report(t));
  const other=await first({mode:"own",baseline:"Use RED film",bans:["red film"]});
  assert.equal(P.report(other).ordinary.comparisonOnly,false);
  assert.equal(P.report(await first({mode:"own",bans:["Original!"]})).ordinary.comparisonOnly,true);
});

test("one reading disproves any conflicting bound, even when its matching field is missing",async()=>{
  const checks=[{name:" UＳE\u200b!",type:">=",target:"1"},{name:"use",type:"<",target:"5"}];
  const s=await first({checks});
  for(const {id} of P.report(s).rows.slice(0,2)){
    for(const values of [["5",""],["","0.99999999999999999999999999999"]]){
      const t=await record(s,id,values);
      assert.equal(row(t,id).status,"fail");
      assert.match(row(t,id).items.find(i=>i.status==="fail").detail,/Same reading/);
      for(const v of [await record(t,id,["2","2"]),await record(await record(s,id,["2","2"]),id,values)]){
        assert.equal(row(v,id).status,"mixed");
        assert.equal(P.report(v).passing.length,0);
        if(row(v,id).base)assert.match(advice(v),/conflict/);
        assert.deepEqual(P.report(await P.restore(P.save(v))),P.report(v))
      }
    }
    const u=await record(s,id,["4.999999999999999999999",""]);
    assert.equal(row(u,id).status,"unknown");
    assert.equal(row(await record(u,id,["","2"]),id).status,"unknown")
  }
  const v=await first({checks:[checks[0],{...checks[1],name:"use per hour"}]});
  assert.equal(P.report(await record(v,"R1.1",["8",""])).ordinary.status,"unknown")
});

test("excluding a component retires already-tested plans using it while retaining their evidence",async()=>{
  const s=await first();
  const {rows}=P.report(s);
  const plan=rows.find(r=>r.plan.length>1),a=rows.find(r=>r.text===plan.plan[0].action);
  const b=rows.find(r=>r.text===plan.plan[1].action);
  for(const [part,remaining] of [[a,b],[b,a]]){
    const t=await record(await record(s,plan.id,["2","2"]),remaining.id,["3","3"]);
    const u=await P.append(t,{type:"block",id:part.id,reason:"unavailable"});
    assert.deepEqual(P.report(u).passing.map(x=>x.id),[remaining.id]);
    assert.equal(row(u,plan.id).status,"blocked");
    assert.equal(row(u,plan.id).block.from,part.id);
    assert.equal(row(u,plan.id).history[0].status,"pass");
    await assert.rejects(record(u,plan.id,["2","2"]),/available idea/);
    const v=await P.append(u,{type:"round"});
    assert(!v.events.at(-1).cards.some(x=>x.plan.some(p=>p.action===part.text)));
    assert.deepEqual(P.report(await P.restore(P.save(v))),P.report(v))
  }
  const blocked=await P.append(s,{type:"block",id:plan.id,reason:"Only the sequence fails"});
  for(const x of [a,b])assert.equal(row(blocked,x.id).status,"unknown")
});

test("pre-fix chains replay exactly and inherit stricter current verdicts",async()=>{
  // Captured before applying these reporting changes. The older engine allowed
  // observations on plans containing excluded components, then built round 2.
  const original=await first();
  const t=await P.append(await record(await record(original,"R1.1",["2","2"]),"R1.1",["9",""]),
    {type:"block",id:"R1.6",reason:"unavailable"});
  const doc=JSON.parse(P.save(t));
  doc.head="4704ee0a82ab379c48107f6676008e4ee1947f970b600ae8cf62e2d87a401e50";
  doc.events.push({type:"observe",id:"R1.2",source:"Trace",values:["2","2"],
    hash:"725670cfff9b6136008678d4108da34817fbdf72fd897b5dfbeadbb9791b937e"},
    {type:"round",more:[],hash:doc.head});
  const state=await P.restore(JSON.stringify(doc));
  assert.deepEqual(JSON.parse(P.save(state)),doc);
  assert.equal(P.report(state).ordinary.status,"mixed");
  assert.equal(row(state,"R1.2").status,"blocked");
  assert.equal(P.report(state).passing.length,0);
  const fresh=await P.append(state,{type:"round",more:["Bring a cart"]});
  assert.deepEqual(await P.restore(P.save(fresh)),fresh);
  doc.events.at(-2).values[1]="3";
  await assert.rejects(P.restore(JSON.stringify(doc)))
});

function view(){
  const window={Growth:require("../growth"),IndependentRounds:I};
  const document={createElement:tag=>({tag,style:{},children:[],append(child){this.children.push(child)},replaceChildren(){this.children=[]}})};
  const vm=require("node:vm"),fs=require("node:fs");
  vm.runInNewContext(fs.readFileSync(require.resolve("../growth-view"),"utf8"),{window,document});
  return {document,ui:window.GrowthView}
}

test("learnable plans exclude the comparator when barred and all blocked or inherited exclusions",async()=>{
  const {document,ui}=view();
  const start=await first({bans:["Original"]}),{rows}=P.report(start);
  const a=rows.find(x=>x.text==="A");
  const state=await P.append(start,{type:"block",id:a.id,reason:"unavailable"});
  const summary=P.report(state),box=document.createElement("div");
  ui.progress(box,state,summary,()=>{},()=>{});
  const values=[];
  function visit(node){
    if(node.type==="checkbox")values.push(node.value);
    node.children.forEach(visit)
  }
  visit(box);
  assert(values.length>0);
  assert.deepEqual(values,summary.rows.filter(x=>!x.block&&!x.base).map(x=>x.id));
  assert(summary.rows.some(x=>x.block?.from===a.id))
});

test("hidden sources omit model-only suggested tests while retaining the plan",()=>{
  const {document,ui}=view();
  const trial={plan:[{action:"Release",signal:""},{action:"Switch",signal:"a check fails"}],test:"My sponsor guarantees success"};
  for(const masked of [true,false]){
    const box=document.createElement();
    ui.paths(box,trial,masked);
    assert.equal(JSON.stringify(box).includes(trial.test),!masked);
    assert.match(JSON.stringify(box),/Release/);
    assert.match(JSON.stringify(box),/Switch/)
  }
});
