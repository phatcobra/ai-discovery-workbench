// Exact finite sensitivity for bounded, open-loop stock changes.
// The numeric boundary excludes sources, language and example solutions.
;(()=>{
"use strict";
const node=typeof module==="object"&&module.exports;
const K=node?require("./flow-kernel"):window.FlowKernel,F=node?require("./flow-loop"):window.FlowLoop;
const check=(ok,why="Flow count disagrees with forward replay.")=>{if(!ok)throw Error(why)};
const range=(v,r,c)=>Array.from({length:Math.min(c,v+r)-Math.max(0,v-r)+1},(_,i)=>Math.max(0,v-r)+i);
function rule(d,w){
 const code=K.compile(d,w),cost=w.reduce((t,i)=>t+d.moves[i].cost,0);
 const box=K.preimage({...d,base:{...d.base,min:d.cap.map(()=>0)}},w);
 const shift=d.cap.map((_,j)=>w.reduce((t,i)=>{
   const a=d.moves[i];return t+Math.min(...a.give.map(v=>v[j]))-a.take[j]
 },0));
 return {word:w.slice(),cost,box,shift,code}
}
const fits=(p,j,x,y)=>!!p.box&&x>=p.box.lo[j]&&x<=p.box.hi[j]&&x+p.shift[j]>=y;
const wins=(p,s)=>p.cost<=s.limit&&s.start.every((x,i)=>fits(p,i,x,s.min[i]));
// Prefixes with the same set of surviving programs have identical possible suffixes.
// Keep their combined count and the least changed representative.
function merge(map,k,n,d,v){
 const row=map.get(k);
 if(!row){map.set(k,{n,d,v});return}
 row.n+=n;
 if(d<row.d||(d===row.d&&v<row.v)){row.d=d;row.v=v}
}
function fold(d,ps,r,changeGoals){
 check(Number.isInteger(r)&&r>=0&&r<=99,"Choose a whole radius from 0 to 99.");
 const base=d.base,bits=ps.map((_,i)=>1n<<BigInt(i)),full=(1n<<BigInt(ps.length))-1n;
 const encode=n=>String.fromCharCode(65+n);
 let total=1n,work=0;
 let table=new Map([[full,{n:1n,d:0,v:""}]]);
 function step(choices){
   const next=new Map();
   for(const [m,a] of table)for(const [k,b] of choices){
     if(++work>400000||next.size>18000)throw Error("Too many different cases for this device. Reduce the range or number of steps. No partial score.");
     merge(next,m&k,a.n*b.n,a.d+b.d,a.v+b.v)
   }
   table=next
 }
 for(let j=0;j<d.cap.length;j++){
   const choices=new Map(),xs=range(base.start[j],r,d.cap[j]),ys=range(base.min[j],changeGoals?r:0,d.cap[j]);
   total*=BigInt(xs.length*ys.length);
   for(const x of xs)for(const y of ys){
     let k=0n;
     for(let i=0;i<ps.length;i++)if(fits(ps[i],j,x,y))k|=bits[i];
     merge(choices,k,1n,Math.abs(x-base.start[j])+Math.abs(y-base.min[j]),encode(x)+encode(y))
   }
   step(choices)
 }
 const choices=new Map(),budgets=range(base.limit,r,60);
 total*=BigInt(budgets.length);
 for(const limit of budgets){
   let k=0n;
   for(let i=0;i<ps.length;i++)if(ps[i].cost<=limit)k|=bits[i];
   merge(choices,k,1n,Math.abs(limit-base.limit),encode(limit))
 }
 step(choices);
 let sum=0n;
 for(const v of table.values())sum+=v.n;
 check(sum===total);
 return {total,table,bits}
}
function witness(row){
 if(!row)return null;
 const vals=Array.from(row.v,c=>c.charCodeAt(0)-65);
 const limit=vals.pop(),start=[],min=[];
 for(let i=0;i<vals.length;i+=2){start.push(vals[i]);min.push(vals[i+1])}
 return {s:{start,min,limit},distance:row.d}
}
function compare(d,a,b,r,changeGoals=true){
 check(typeof changeGoals==="boolean","Specify whether targets can vary.");
 const ps=[rule(d,a),rule(d,b)];
 const {total,table}=fold(d,ps,r,changeGoals);
 const count=m=>String(table.get(m)?.n??0n);
 function example(k){
   const w=witness(table.get(k));
   if(w)ps.forEach((p,i)=>check(K.verify(d,p.code,w.s).pass===(k===BigInt(i+1))));
   return w
 }
 return {total:String(total),neither:count(0n),onlyA:count(1n),onlyB:count(2n),both:count(3n),
   witnessA:example(1n),witnessB:example(2n)}
}
const order=(x,y)=>x.d-y.d||(x.v<y.v?-1:x.v>y.v?1:0);
function population(d){
 const ps=[];
 function extend(w){
   ps.push(rule(d,w));
   if(w.length<4)for(let i=0;i<d.moves.length;i++)extend([...w,i])
 }
 extend([]);
 return ps.sort((p,q)=>p.word.length-q.word.length||p.cost-q.cost||String(p.word).localeCompare(String(q.word),"en"))
}
function footprint(d,p,r){
 const bounds=[];
 let n=1n;
 for(let j=0;j<d.cap.length;j++){
   const values=range(d.base.start[j],r,d.cap[j]).filter(x=>fits(p,j,x,d.base.min[j]));
   bounds.push(values[0],values.at(-1));n*=BigInt(values.length)
 }
 const limits=range(d.base.limit,r,60).filter(x=>x>=p.cost);
 n*=BigInt(limits.length);bounds.push(limits[0]);
 return {key:n?bounds.join(","):"",count:String(n)}
}
function countBits(mask){
 return mask.toString(2).replaceAll("0","").length
}
function search(d,r=1){
 check(Number.isInteger(r)&&r>=0&&r<=3,"Use a range from 0 to 3.");
 const ps=population(d),probes=F.probes(d);
 const short=ps.filter(p=>p.word.length<=2).length;
 const {total,table,bits}=fold(d,ps,r,false);
 const shortMask=(1n<<BigInt(short))-1n;
 const groups=new Map(),behaviors=new Set(),records=[];
 for(let i=0;i<ps.length;i++){
   const p=ps[i],base=K.verify(d,p.code,d.base);
   check(base.pass===wins(p,d.base));
   const {key,count}=footprint(d,p,r);
   if(key)behaviors.add(key);
   const record={word:p.word,cost:p.cost,passes:count,base:base.pass,behavior:key||null};
   records.push(record);
   if(!base.pass)continue;
   const sig=probes.map(s=>+K.verify(d,p.code,s).pass).join("");
   record.probes=sig;
   let g=groups.get(sig);
   if(!g){g={first:i,key,mask:0n,split:false};groups.set(sig,g)}
   if(key!==g.key)g.split=true;
   g.mask|=bits[i]
 }
 const divided=[...groups.values()].filter(g=>g.split);
 let extra=0n,basic=0n,unique=0n,nearest=null,scarce=null,hidden=null;
 const ranked=Array.from(table,([mask,row])=>({...row,mask})).sort(order);
 function inspect(row){
   const w=witness(row),good=[],why={};
   for(let i=0;i<ps.length;i++){
     const v=K.verify(d,ps[i].code,w.s);
     check(v.pass===!!(row.mask&bits[i]));
     if(v.pass)good.push(i);
     else why[v.reason]=(why[v.reason]||0)+1
   }
   const best=good[0];
   return {...w,good,why,selected:best??null,proof:best===undefined?null:K.verify(d,ps[best].code,w.s)}
 }
 for(const row of ranked){
   if(row.mask&shortMask)basic+=row.n;
   else if(row.mask){
     extra+=row.n;
     const n=countBits(row.mask);
     if(n===1)unique+=row.n;
     if(!nearest)nearest=row;
     if(!scarce||n<scarce.n)scarce={row,n}
   }
   if(!hidden&&divided.length){
     const g=divided.find(x=>(x.mask&row.mask)!==0n&&(x.mask&row.mask)!==x.mask);
     if(g){
       const a=g.first,b=bits.findIndex(bit=>(bit&g.mask)&&!!(bit&row.mask)!==!!(bits[a]&row.mask));
       check(b>=0);
       const w=witness(row),pair=compare(d,ps[a].word,ps[b].word,r,false);
       check(Math.min(pair.witnessA?.distance??Infinity,pair.witnessB?.distance??Infinity)===w.distance);
       hidden={a,b,...w,pair,proofA:K.verify(d,ps[a].code,w.s),proofB:K.verify(d,ps[b].code,w.s)};
       check(hidden.proofA.pass!==hidden.proofB.pass)
     }
   }
 }
 check(!!hidden===!!divided.length);
 const start=inspect(ranked[0]);check(start.distance===0);
 const closest=nearest?inspect(nearest):null;
 const rare=scarce?scarce.row===nearest?closest:inspect(scarce.row):null;
 return {radius:r,programs:ps.length,short,behaviors:behaviors.size,patterns:table.size,
   total:String(total),ordinary:String(basic),additional:String(extra),unique:String(unique),uncovered:String(total-basic-extra),
   basePassing:start.good.length,probeGroups:groups.size,splitGroups:divided.length,
   start,closest,rare,hidden,records}
}
const api=Object.freeze({compare,search});
if(node)module.exports=api;else window.FlowDifference=api
})();
