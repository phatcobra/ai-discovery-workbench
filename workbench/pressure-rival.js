// Keep the short diagnosis frozen. Only after two exceptions, test a more specific rule.
;(()=>{
"use strict";
const node=typeof module==="object"&&module.exports;
const P=node?require("./profiles.js"):window.PressureProfiles;
function repair(asked,marks,fit){
 const k=asked[0].length;
 const errors=rule=>asked.flatMap((x,i)=>P.apply(rule,x)!==marks[i]?[i]:[]);
 if(errors(fit).length<2)return null;
 // The earlier simple rule was already the only two-cue-or-shorter rule with
 // at most one error. Further data cannot restore one of its eliminated peers.
 const candidates=[];
 for(let i=0;i<k;i++)for(let j=i+1;j<k;j++)for(let h=j+1;h<k;h++)for(let v=0;v<8;v++){
   const rule={terms:[[i,v>>2],[j,(v>>1)&1],[h,v&1]]};
   rule.id=rule.terms.map(([a,b])=>"ABCDEFGH"[a]+b).join("+");
   const wrong=errors(rule);
   if(wrong.length<=1)candidates.push({...rule,wrong})
 }
 return {count:candidates.length,rule:candidates.length===1?candidates[0]:null}
}
if(node)module.exports=repair;
else window.PressureRepair=repair;
})();
