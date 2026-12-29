"use strict";
// Run the dashboard engine itself. Inputs are only numeric observations and identifiers.
const fs = require("node:fs");
const engine = require("./branch-engine.js");
function solve({id,x,y}) {
  const task = {goal:id,signals:x[0].map((_,i)=>"S"+i),actions:["A","B","C"],
    cases:x.map((row,i)=>({name:"Case "+i,values:row.map(String),
       outcomes:y[i].map(v=>v===null?"?":v?"yes":"no")}))};
  const trained=engine.solve(task);
  const best=trained.kept[0];
  // No observed success -> explicit abstention with zero credit.
  return {tree:best?best.tree:null,trials:trained.checked,hits:best?best.pass:0}
}
function verify({id,x,y,rows,models}) {
  const actual=solve({id,x,y});
  const policy=models.search;
  if(actual.hits!==policy.hits||actual.trials!==policy.trials||JSON.stringify(actual.tree)!==JSON.stringify(policy.tree))
    throw Error("Search fit changed: "+id);
  const task={signals:x[0].map((_,i)=>"S"+i), actions:["A","B","C"]};
  for(const [v,,answers] of rows){
    const index=actual.tree===null?-1:engine.predict(task,actual.tree,v.map(String)).index;
    if(index!==answers[0])throw Error("Search choice changed: "+id)
  }
  return rows.length
}
const d=JSON.parse(fs.readFileSync(0,"utf8"));
const fn=process.argv[2]==="verify"?verify:solve;
process.stdout.write(JSON.stringify(d.map(fn)));
