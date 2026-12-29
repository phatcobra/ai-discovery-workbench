// Two isolated one-bit senders. The evaluator sees numerical outcomes
// alone. Factorizations keep the complete search reproducible without
// materializing the Cartesian product of four disjoint response cells.
;(()=>{
"use strict";
const node=typeof module==="object"&&module.exports;
const solver=node?require("./peek-search"):window.PeekSearch;
const saved=node?require("./queue-signal"):window.QueueSignal;
const seq=n=>Array.from({length:n},(_,i)=>i);
const pc=v=>{v-=(v>>>1)&0x55555555; v=(v&0x33333333)+((v>>>2)&0x33333333);return ((v+(v>>>4)&0xf0f0f0f)*0x1010101)>>>24};
function orders(t){
 if(!t)return [""];
 const out=[];
 for(const c of t)for(const r of orders(t.replace(c,"")))out.push(c+r);
 return out
}
const words=orders("ABCDEF"),ids=words.map(w=>[...w].map(c=>c.charCodeAt(0)-64));
const masks=seq(6).map(i=>mask(m=>!(m>>i&1)));
function mask(test){
 let low=0,high=0;
 for(let i=0;i<32;i++){
  if(test(i))low|=1<<i;
  if(test(i+32))high|=1<<i
 }
 return [low,high]
}
const hex=a=>a.slice().reverse().map(x=>(x>>>0).toString(16).padStart(8,"0")).join("");
function signal(table,longBits){return (table>>(7-longBits))&1}
function cell(table,m){return signal(table,m&7)*2+signal(table,m>>3)}
const groups=seq(256).map(t=>seq(4).map(i=>mask(m=>cell(t,m)===i)));
function replay(program,m){
 if(!Number.isInteger(m)||m<0||m>=64)throw Error("Use a six-person assignment.");
 const group=cell(program.table,m);
 const [a,b]=program.codes[group];
 if(a.slice(0,2)!==b.slice(0,2))throw Error("Changed an earlier choice.");
 const code=(m>>(a.charCodeAt(1)-65))&1?b:a;
 return {left:!!(group&2),right:!!(group&1),prefix:a===b?a:a.slice(0,2),code,order:[...code].map(x=>x.charCodeAt(0)-64)}
}
function search(input){
 const c=solver.contract(input);
 if(c.n!==6)throw Error("Two groups require exactly six people.");
 // Enumerate, verify and retain every occurrence, including copies.
 const fixed=ids.map(o=>mask(m=>solver.schedule(c,m,o).pass));
 const [al,ah]=fixed.reduce(([x,y],[a,b])=>[x|a,y|b],[0,0]),visible=pc(al)+pc(ah);
 const low=new Int32Array(17280),high=new Int32Array(low.length);
 let at=0;
 for(let i=0;i<720;i++){
  const [a,b]=masks[ids[i][1]-1],block=i-i%24;
  for(let j=block;j<block+24;j++){
   low[at]=(fixed[i][0]&a)|(fixed[j][0]&~a);
   high[at++]=(fixed[i][1]&b)|(fixed[j][1]&~b)
  }
 }
 const ledger=[],countFixed={},countWithSwitch={};
 let best;
 for(let table=0;table<256;table++){
  let score=0,gain=0,sw=-1,branch=-1;
  const codes=[];
  for(let g=0;g<4;g++){
   const [x,y]=groups[table][g];
   let v=-1,idx=0;
   for(let i=0;i<720;i++){
    const q=pc(x&fixed[i][0])+pc(y&fixed[i][1]);
    if(q>v){v=q;idx=i}
   }
   codes.push([words[idx],words[idx]]);
   score+=v;
   const limit=pc(x&al)+pc(y&ah);
   // No conditional order can beat the all-visible bound in this cell.
   if(v+gain>=limit)continue;
   for(let i=0;i<low.length;i++){
    const q=pc(x&low[i])+pc(y&high[i]);
    if(q>v+gain){gain=q-v;branch=i;sw=g}
   }
  }
  if(sw>=0){
   const i=Math.floor(branch/24);
   codes[sw]=[words[i],words[i-i%24+branch%24]]
  }
  const row={table,score,wins:score+gain,codes};
  // Replay every selected program separately, with a concrete counter assignment.
  const outcomes=mask(m=>solver.schedule(c,m,replay(row,m).order).pass);
  if(pc(outcomes[0])+pc(outcomes[1])!==row.wins)throw Error("Cell score mismatch.");
  row.outcomes=hex(outcomes);
  ledger.push(row);
  countFixed[row.score]=(countFixed[row.score]||0)+1;
  countWithSwitch[row.wins]=(countWithSwitch[row.wins]||0)+1;
  if(!best||row.wins>best.wins||row.wins===best.wins&&row.score>best.score)best=row
 }
 const frozen=mask(m=>solver.schedule(c,m,saved.order(m).order).pass);
 const sum=a=>pc(a[0])+pc(a[1]);
 const results={visible,best,countFixed,countWithSwitch,perfectFixed:countFixed[visible]||0,
  perfectSwitch:countWithSwitch[visible]||0,always:sum(fixed[0]),frozen:sum(frozen),feasible:hex([al,ah]),
  fixedBehaviors:new Set(fixed.map(hex)).size,
  branchBehaviors:new Set(Array.from(low,(v,i)=>hex([v,high[i]]))).size};
 function exportAll(){
  return {version:"two-signal-1",contract:c,results,ledger,
    legend:"Bit m (least significant first) is assignment m. Bit 0 of m means A is long if set, bit 5 means F is long. Each table indexes local short masks. Message order 00,01,10,11. The first order applies if the second starter is short, the second if long.",
    fixed:words.map((w,i)=>[w,hex(fixed[i])]),
    conditions:Array.from(low,(v,i)=>[words[Math.floor(i/24)],words[Math.floor(i/576)*24+i%24],hex([v,high[i]])])}
 }
 return {results,ledger,exportAll}
}
const api={search,replay,signal};
if(node)module.exports=api;else window.TwoSignal=api;
})();
