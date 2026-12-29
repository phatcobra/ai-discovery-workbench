// Retrospective comparison. No model, preference, group id or key reaches the policy.
"use strict";
const P=require("./profiles.js"),A=require("./pressure-path.js");
const T=require("./tests/pressure_adaptive_archive.cjs");
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const crypto=require("node:crypto");
const file=f=>path.join(__dirname,f);
const sha=x=>crypto.createHash("sha256").update(x).digest("hex");
const inputs=["pressure-trees.json","PRESSURE-TREE-PLAN.md","profiles.js","pressure-path.js",
  "swap-data.json","swap-inline.json","pressure_replay.cjs","tests/pressure_adaptive_archive.cjs"];
const cube=P.cube(4),at=x=>parseInt(x.join(""),2);
function policy(flat){
  return history=>A.diagnose(4,history.map(t=>flat?0:t.y)).next
}
function follow(values){
  const marks=[];
  while(true){
    const {next,asked,fit}=A.diagnose(4,marks);
    if(!next)return {fit,asked,marks};
    const y=values[at(next)];
    if(y===null)return {fit:null,asked:asked.concat([next])};
    marks.push(y)
  }
}
function fixed(values){
  const asked=P.rows(4),marks=asked.map(x=>values[at(x)]);
  return {fit:P.infer(4,marks).selected,asked,marks}
}
function counters(){
  return {checks:0,diagnosed:0,stopped:0,tests:0,unknown:0,empty:0,disagree:0,
    falsified:0,caught:0,missed:0,falseAlarm:0,clear:0,recheck:0,recheckMissing:0,
    firstUnused:0,randomMean:0}
}
function assess(t,values,mode){
  const {fit,asked,marks}=mode;
  t.checks+=asked.length;
  if(!fit){t.stopped++;return}
  t.diagnosed++;
  const unused=cube.filter(x=>!asked.some(a=>at(x)===at(a)));
  let clashes=0,tested=0;
  for(const x of unused){
    const y=values[at(x)];
    if(y===null){t.unknown++;continue}
    const predicted=P.apply(fit,x);
    t.tests++;tested++;
    if(predicted!==y)clashes++;
    t[y?(predicted?"caught":"missed"):(predicted?"falseAlarm":"clear")]++
  }
  if(!tested)t.empty++;
  if(clashes)t.disagree++;
  if(clashes+fit.wrong.length>1)t.falsified++;
  if(!marks.includes(null)){
    const test=A.challenge(4,asked,marks,fit);
    const miss=x=>values[at(x)]!==null&&values[at(x)]!==P.apply(fit,x);
    t.recheckMissing+=Number(values[at(test.x)]===null);
    t.recheck+=Number(miss(test.x));
    t.firstUnused+=Number(miss(unused[0]));
    t.randomMean+=clashes/unused.length
  }
}
function audit(rows){
  const groups=T.panels(rows),out={},dynamic=T.run(rows,policy(false)),flat=T.run(rows,policy(true));
  for(const [key,hit] of [["follows","BA"],["opposes","AB"]]){
    const seek=dynamic[key],atEight=seek.byBudget[8];
    atEight.flat=flat[key].byBudget[8].adaptive;
    assert.equal(atEight.adaptive.groupsFound,atEight.flat.groupsFound);
    const summary=()=>({n:0,adaptive:counters(),fixed:counters()});
    const all=summary(),complete=summary();
    let within=0;
    for(const panel of groups){
      const values=panel.map(({pair})=>pair.includes("?")?null:Number(pair===hit));
      const adaptive=follow(values),initial=fixed(values);
      for(const t of (values.includes(null)?[all]:[all,complete])){
        t.n++;
        assess(t.adaptive,values,adaptive);
        assess(t.fixed,values,initial)
      }
      if(!values.includes(null)){
        const fit=P.rules(4).find(r=>cube.reduce((n,x,i)=>n+Number(P.apply(r,x)!==values[i]),0)<=1);
        if(fit){
          within++;
          assert.equal(adaptive.fit.id,fit.id);assert.equal(initial.fit.id,fit.id)
        }
      }
    }
    out[key]={all,complete,within,atEight,positive:seek.positiveGroups,rare:seek.rareGroups,
      distinct:seek.uniqueHits,missing:seek.missing}
  }
  return out
}
function study(){
  return {inputs:Object.fromEntries(inputs.map(name=>[name,sha(fs.readFileSync(file(name)))])),
    strict:audit(T.loadRows()),inline:audit(T.loadRows(true))}
}
module.exports={study,follow};
if(require.main===module){
  const result=study(),dest=file("pressure-transfer.json"),bytes=JSON.stringify(result)+"\n";
  if(process.argv.includes("--record"))fs.writeFileSync(dest,bytes,{flag:"wx"});
  assert(fs.readFileSync(dest,"utf8")===bytes,"Replay mismatch");
  console.log("Reproduced",sha(bytes));
  for(const r of ["strict","inline"])for(const type of ["follows","opposes"]){
    const item=result[r][type];console.log(r,type,item.complete.n,item.within);
    for(const t of [item.all,item.complete]){
      for(const name of ["adaptive","fixed"]){
        const a=t[name];
        console.log(t.n,name,...["checks","diagnosed","tests","unknown","empty","disagree","falsified",
          "caught","missed","falseAlarm","clear","recheck","firstUnused","randomMean"].map(k=>+a[k].toFixed(2)))
      }
    }
  }
}
