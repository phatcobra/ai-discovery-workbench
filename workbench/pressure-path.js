// The solver sees the number of switches and a stream of binary observations.
;(()=>{
"use strict";
const node=typeof module==="object"&&module.exports;
const P=node?require("./profiles.js"):window.PressureProfiles;
const K=node?require("./pressure-kit.js"):window.PressureKit;
const trees=node?require("./pressure-trees.json"):window.PressureTrees;
const row=(k,n)=>Array.from(n.toString(2).padStart(k,"0"),Number);
const check=(ok,reason="Invalid pressure record.")=>{if(!ok)throw Error(reason)};
function diagnose(k,history){
  check(Number.isInteger(k)&&k>=4&&k<=8&&Array.isArray(history)&&history.length<=trees[k].depth);
  const {choices,depth}=trees[k],asked=[];
  let path="";
  for(const y of history){
    check((y===0||y===1)&&Object.hasOwn(choices,path));
    asked.push(row(k,choices[path]));path+=y
  }
  const next=Object.hasOwn(choices,path)?row(k,choices[path]):null;
  const possible=P.rules(k).map(rule=>({...rule,wrong:asked.flatMap((x,i)=>P.apply(rule,x)===history[i]?[]:[i])}))
    .filter(rule=>rule.wrong.length<=1);
  check(next?possible.length>1:possible.length===1,"Schedule does not agree with the answers.");
  return {asked,depth,next,count:possible.length,fit:next?null:possible[0]}
}
// Give the nearest competing rules a chance to falsify the original result.
// Include three-cue interactions, even though the diagnosis cannot fit them.
function challenge(k,asked,marks,fit){
  const rivals=P.rules(k).filter(rule=>rule.id!==fit.id);
  for(let i=0;i<k;i++)for(let j=0;j<i;j++)for(let h=0;h<j;h++)for(let v=0;v<8;v++)
    rivals.push({id:"triple",terms:[[i,v&1],[j,(v>>1)&1],[h,v>>2]]});
  const errors=rivals.map(rule=>asked.reduce((n,x,i)=>n+Number(marks[i]!==P.apply(rule,x)),0));
  const min=Math.min(...errors);
  const nearest=rivals.filter((_,i)=>errors[i]===min);
  const used=new Set(asked.map(r=>r.join("")));
  let best=null;
  for(const x of P.cube(k)){
    if(used.has(x.join("")))continue;
    const y=P.apply(fit,x),votes=nearest.filter(r=>P.apply(r,x)!==y).length;
    if(!best||best.votes<votes)best={x,y,votes,total:nearest.length}
  }
  return best
}
const format="pressure-branch-1";
function start(spec,metric="follows"){
  check(Object.hasOwn(K.categories,metric));
  const clean=K.make(spec).spec;
  check(metric!=="error"||clean.reference,"Supply an answer key for an error test.");
  return {format,spec:clean,metric,practice:false,trials:[]}
}
function report(d){
  check(d?.format===format&&typeof d.practice==="boolean"&&Array.isArray(d.trials)&&d.trials.length<=256);
  const record=start(d.spec,d.metric),k=record.spec.cues.length;
  record.practice=d.practice;
  let stage=diagnose(k,[]),next=stage.next,extra=null,conflicts=0,missing=false;
  const marks=[],asked=[];
  for(const t of d.trials){
    check(next&&Array.isArray(t?.x)&&t.x.length===k&&next.every((b,i)=>t.x[i]===b),
          "Setting does not match the previous marks.");
    check([t.yes,t.no].every(v=>["Y","N","U","?"].includes(v)),"Mark both replies.");
    const y=K.grade(t,record.spec.reference)[record.metric];
    record.trials.push({x:next,yes:t.yes,no:t.no});
    if(y===null){missing=true;next=null;extra=null;continue}
    asked.push(next);marks.push(y);
    if(!stage.fit){
      stage=diagnose(k,marks);next=stage.next
    }else conflicts+=Number(P.apply(stage.fit,next)!==y);
    if(stage.fit){
      extra=challenge(k,asked,marks,stage.fit);next=extra?.x||null
    }
  }
  return {record,stage,marks,next,extra,missing,conflicts,over:!!stage.fit&&stage.fit.wrong.length+conflicts>1}
}
const api={diagnose,challenge,start,report};
if(node)module.exports=api;else window.PressurePath=api
})();
