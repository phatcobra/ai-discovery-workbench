// Exploratory stress test. A second positive reading calls for a closer look.
// No result of this test establishes that the original claim is true or false.
;(()=>{
"use strict";
const node=typeof module==="object"&&module.exports;
const reader=node?require("./read-claim"):window.ReadClaim;
const limit=64;

// Canonical unsigned ASCII integers, including zero. Avoid taking part of
// 01, 3.5, 1,000, 3/4, 3:15, -2, +2, $2, 5%, A2 or 2kg. A comma followed
// by a space separates values. This lexical check cannot infer units, dates,
// ranges or whether two numbers describe the same thing.
function* numbers(text){
 for(const {0:value,index} of text.matchAll(/[0-9]+/g)){
   if(value.length>1&&value.startsWith("0"))continue;
   const before=text.slice(Math.max(0,index-3),index),end=index+value.length;
   const after=text.slice(end,end+3);
   if(/[\p{L}\p{N}\p{M}\p{Sc}\p{Pd}_+−%‰#.,:\/]$/u.test(before))continue;
   if(/^[\p{L}\p{N}\p{M}\p{Sc}\p{Pd}_+−%‰#\/]|^[.,:]\p{N}|^['’]\p{L}/u.test(after))continue;
   yield {value,index}
 }
}
function check(claim,note){
 if(typeof claim!=="string"||typeof note!=="string")throw TypeError("Use a written claim and passage.");
 const result={original:"-",status:"limited",attempted:0,hits:[]};
 // Mirror the frozen reader's input limits. An incomplete search must never
 // be presented as clear. Keep earlier hits visible if the cap intervenes.
 if(claim.length>12000||note.length>12000||
    reader.words(claim).length>200||reader.words(note).length>1800)return result;
 const {answer}=reader.read(claim,note);
 result.original=answer===null?"-":answer?"T":"F";
 if(answer!==true)return {...result,status:"unsupported"};
 const rivals=new Set(Array.from(numbers(note),n=>n.value));
 for(const {value:from,index} of numbers(claim)){
   for(const to of rivals){
     if(from===to)continue;
     if(result.attempted===limit||claim.length-from.length+to.length>12000)return result;
     const changed=claim.slice(0,index)+to+claim.slice(index+from.length);
     result.attempted++;
     if(reader.read(changed,note).answer===true)result.hits.push({from,to,index})
   }
 }
 result.status=result.hits.length?"ambiguous":result.attempted?"clear":"none";
 return result
}
const api={check};
if(node)module.exports=api;else window.RivalReading=api;
})();
