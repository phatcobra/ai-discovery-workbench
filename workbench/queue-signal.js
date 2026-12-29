// A helper sees only its three service classes. A dispatcher sees only
// the messages and, in one branch, person D's class after D starts.
;(()=>{
"use strict";
const local=typeof module==="object"&&module.exports;
const requireBit=b=>{if(typeof b!=="boolean")throw Error("Use a yes or no signal.")};
function signal(x,y,z){
 [x,y,z].forEach(requireBit);
 return z||(x&&!y)
}
function dispatch(left,right,dShort){
 requireBit(left);requireBit(right);
 if(!left&&!right)return "ABDECF";
 if(left&&!right)return "AEBCDF";
 if(!left&&right)return "DBEFAC";
 if(dShort===undefined)return "AD";
 requireBit(dShort);
 return dShort?"ADBCEF":"ADCFBE"
}
function order(m){
 if(!Number.isInteger(m)||m<0||m>=64)throw Error("Use a six-person assignment.");
 const short=i=>!(m&(1<<i));
 const left=signal(short(0),short(1),short(2)),right=signal(short(3),short(4),short(5));
 const prefix=dispatch(left,right);
 const code=prefix.length===2?dispatch(left,right,short(3)):prefix;
 if(!code.startsWith(prefix))throw Error("Changed an earlier choice.");
 return {left,right,prefix,code,order:[...code].map(s=>s.charCodeAt(0)-64)}
}
const api={signal,dispatch,order};
if(local)module.exports=api;else window.QueueSignal=api
})();
