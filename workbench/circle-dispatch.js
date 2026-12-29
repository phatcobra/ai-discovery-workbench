// Universal six-person rule. Only a four-valued signal from each group
// reaches the dispatcher. Observe the first service class only when requested.
;(()=>{
"use strict";
const node=typeof module==="object"&&module.exports;
function report(localLong){
 if(!Array.isArray(localLong)||localLong.length!==3||![...localLong].every(b=>typeof b==="boolean"))throw Error("Supply three service classes.");
 for(let i=0;i<3;i++)if(localLong[i]&&!localLong[(i+1)%3])return i+1;
 return 0
}
function choose(left,right,firstLong){
 if(![left,right].every(x=>Number.isInteger(x)&&x>=0&&x<=3))throw Error("Unknown report.");
 if(firstLong!==undefined&&typeof firstLong!=="boolean")throw Error("Use the first observed class.");
 const rotate=(base,k)=>base.slice(k-1)+base.slice(0,k-1);
 // For a mixed group in rotated order, the first is long, second short,
 // and the third undisclosed. No further access to the private triples.
 if(left&&right){
  const [l,s,u]=rotate("ABC",left),[r,t,v]=rotate("DEF",right);
  return u+v+s+t+l+r
 }
 if(!left&&!right)return firstLong===undefined?"AD":firstLong?"ADEFBC":"ADBCEF";
 const [a,b,c]=left?"DEF":"ABC",[l,s,u]=left?rotate("ABC",left):rotate("DEF",right);
 if(firstLong===undefined)return a+b;
 return firstLong?a+b+u+s+c+l:a+b+c+s+l+u
}
function order(m){
 if(!Number.isInteger(m)||m<0||m>63)throw Error("Use an assignment of six people.");
 const group=offset=>report([0,1,2].map(i=>!!(m&(1<<(i+offset)))));
 const left=group(0),right=group(3),prefix=choose(left,right);
 const firstLong=prefix.length===2?!!(m&(1<<(prefix.charCodeAt(0)-65))):undefined;
 const code=choose(left,right,firstLong);
 if(!code.startsWith(prefix))throw Error("Earlier decision changed.");
 return {left,right,prefix,firstLong,code,order:[...code].map(x=>x.charCodeAt(0)-64)}
}
const api={report,choose,order};
if(node)module.exports=api;else window.CircleDispatch=api;
})();
