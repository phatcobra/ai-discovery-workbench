"use strict";
const api=require("./selector.js"),fs=require("node:fs");
const rows=JSON.parse(fs.readFileSync(0,"utf8"));
function decide({model,queries}){
 return queries.map(([x,g,s])=>{
   const {selector,ensemble,margin,direct,reason}=api.choose(model,x,g,s);
   return [selector,ensemble,margin,direct,reason]
 })
}
if(!["fit","decide"].includes(process.argv[2]))throw Error("Expected fit or decide");
process.stdout.write(JSON.stringify(rows.map(process.argv[2]==="fit"?api.fit:decide)));
