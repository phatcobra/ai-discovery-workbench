// Two local decisions and a public interleaving, all before the first start.
;(()=>{
"use strict";
const node=typeof module==="object"&&module.exports;
const table=node?require("./local-queue-table.json"):window.LocalQueueTable;
const seven=node?require("./queue-search"):window.QueueSearch;
const check=(pass,msg)=>{if(!pass)throw Error(msg||"Unexpected scheduling record.")};
const seq=n=>Array.from({length:n},(_,i)=>i);
const labels="ABCDEFGHIJKL";
const count=w=>w.split("L").length-1;
const valid=w=>typeof w==="string"&&/^[SL]+$/.test(w);
const ids=n=>labels.slice(0,n);
const letterIndex=x=>x.charCodeAt(0)-65;
function contract({world,short,long}){
 check(valid(world)&&[4,6,8,10,12].includes(world.length),"Enter S or L for 4, 6, 8, 10 or 12 people.");
 check(Number.isInteger(short)&&Number.isInteger(long)&&short>0&&short<long&&long<=3600,
   "Use whole seconds from 1 to 3,600. Long must exceed short.");
 return {world,short,long}
}
function band(n,s,l){
 if(n<=8)return String(n);
 if(n===10)return l>2*s?"10b":"10a";
 return 2*l<=3*s?"12a":l<2*s?"12b":l===2*s?"12c":2*l<5*s?"12d":"12e"
}
function local(b,side,word){
 const p=table[b];
 check(p?.plans&&["A","B"].includes(side)&&valid(word)&&word.length===p[side].length-1);
 const n=word.length,k=count(word),bit=Number(p[side][k]);
 const id=ids(n*2).slice(side==="A"?0:n,side==="A"?n:2*n);
 return {
   bit,
   answer(key){
     check(key[side==="A"?0:1]===String(bit)&&p.plans[key]?.ask===side);
     return Number(p.plans[key].yes.includes(k))
   },
   arrange(key,extra){
     check(key[side==="A"?0:1]===String(bit));
     const rec=p.plans[key];
     if(rec.ask===side)check(extra===Number(rec.yes.includes(k)));
     const choices=rule(b,key,extra)[side][k];
     check(choices?.length===n&&count(choices)===k);
     const Q={S:[],L:[]};
     for(let i=0;i<n;i++)Q[word[i]].push(id[i]);
     return {classes:choices,code:[...choices].map(x=>Q[x].shift()).join("")}
   }
 }
}
function rule(b,key,extra){
 const r=table[b]?.plans?.[key];
 check(r&&(r.ask?(extra===0||extra===1):extra===null));
 return r.ask?r[extra]:r.main
}
function combine(path,a,b){
 let i=0,j=0,line="";
 for(const side of path)line+=side==="A"?a[i++]:b[j++];
 check(i===a.length&&j===b.length);
 return line
}
function decide(world,b){
 const m=world.length/2;
 const A=local(b,"A",world.slice(0,m)),B=local(b,"B",world.slice(m));
 // Only the two reports and timing band reach the public decision.
 const key=String(A.bit)+B.bit,plan=table[b].plans[key],ask=plan.ask||null;
 const extra=ask?(ask==="A"?A:B).answer(key):null;
 const path=rule(b,key,extra).path;
 const a=A.arrange(key,extra),z=B.arrange(key,extra);
 return {band:b,left:A.bit,right:B.bit,ask,extra,path,a,b:z,code:combine(path,a.code,z.code)}
}
// Reduced interface for timing-independent orders and the ten-person cut.
function order(world,wide){
 check(valid(world)&&[4,6,8,10].includes(world.length)&&typeof wide==="boolean");
 return decide(world,band(world.length,1,wide?3:2))
}
function lowerBound(n,k,s,l){
 const cost=(a,b)=>b?b*l+a*s-l:Math.max(0,a-1)*s;
 let v=Infinity;
 for(let i=0;i<=k;i++)for(let j=0;j<=n-k;j++)
   v=Math.min(v,Math.max(cost(j,i),cost(n-k-j,k-i)));
 return v
}
function schedule(c,code){
 const {world,short:s,long:l}=c;
 check(typeof code==="string"&&[...code].sort().join("")===ids(world.length),
   "Use every letter from A to "+ids(world.length).at(-1)+" exactly once.");
 const free=[0,0],rows=[];
 let total=0;
 for(const id of code){
   const j=free[0]<=free[1]?0:1,start=free[j];
   const kind=world[letterIndex(id)];
   free[j]+=kind==="S"?s:l;
   total+=start;
   rows.push({id,kind,counter:j+1,start,end:free[j]})
 }
 return {code,rows,total,last:rows.at(-1).start}
}
function quick(classes,s,l){
 let a=0,b=0,t=0;
 for(const v of classes){
   const dt=v==="S"?s:l;
   if(a<=b){t=a;a+=dt}else{t=b;b+=dt}
 }
 return t
}
function ordered(w,kind){
 const labels=ids(w.length);
 return [...labels].sort((a,b)=>Number(w[letterIndex(b)]===kind)-Number(w[letterIndex(a)]===kind)).join("")
}
function reserve(code){
 return code.slice(2)+code.slice(0,2)
}
// Separate full-information choice. All labels are available here. People
// with the same class stay in their original relative order. Reordering those
// labels would leave both aggregate objectives unchanged.
function frontier(c){
 const {world}=c,n=world.length,byClass={S:"",L:""};
 for(let i=0;i<n;i++)byClass[world[i]]+=labels[i];
 const best=new Map();
 let tested=0;
 function visit(code,i,j){
   if(code.length===n){
     tested++;
     const {last,total}=schedule(c,code),prior=best.get(last);
     if(!prior||prior.total>total)best.set(last,{code,last,total});
     return
   }
   if(i<byClass.S.length)visit(code+byClass.S[i],i+1,j);
   if(j<byClass.L.length)visit(code+byClass.L[j],i,j+1)
 }
 visit("",0,0);
 const options=[];
 for(const item of [...best.values()].sort((a,b)=>a.last-b.last)){
   if(!options.length||item.total<options.at(-1).total)options.push(item)
 }
 return {tested,options}
}
function limit(record,seconds){
 check(Number.isSafeInteger(seconds)&&seconds>=0&&seconds<=300000,"Enter a whole number of extra seconds from 0 to 300,000.");
 const ceiling=record.shortest.total+seconds;
 const best=record.choices.options.find(x=>x.total<=ceiling);
 check(best);
 const equal=x=>x&&x.last===best.last&&x.total===best.total;
 const tied=equal(record.proposed);
 const use=equal(record.shortest)?"shortest":equal(record.selected)?"team":"other";
 const code=use==="shortest"?record.shortest.code:use==="team"?record.selected.code:best.code;
 return {ceiling,seconds,use,tied:!!tied,code,last:best.last,total:best.total}
}
function analyze(input){
 const c=contract(input),{world,short:s,long:l}=c,n=world.length;
 const plan=decide(world,band(n,s,l)),optimum=lowerBound(n,count(world),s,l);
 const selected=schedule(c,plan.code);
 check(selected.last===optimum,"The order missed the independent bound.");
 const fifo=schedule(c,ids(n)),shortest=schedule(c,ordered(world,"S")),longest=schedule(c,ordered(world,"L"));
 const earlier=seven.run({target:3600,trace:[...world].map((x,i)=>[0,x==="S"?s:l,1+i%2])}).best;
 check(earlier.maxWait>=optimum);
 const choices=frontier(c);
 check(choices.options[0].last===optimum);
 // Read the suggested order only after the independent result is settled.
 const proposed=input.proposed?schedule(c,input.proposed):null;
 return {c,plan,selected,optimum,fifo,shortest,longest,choices,reserved:schedule(c,reserve(longest.code)),
   earlier:{last:earlier.maxWait,name:earlier.label},proposed}
}
function paths(n){
 const all=[];
 function rec(a,b,p){
   if(!a&&!b)all.push(p);
   if(a)rec(a-1,b,p+"A");
   if(b)rec(a,b-1,p+"B")
 }
 rec(n/2,n/2,"");return all
}
const choose=(m,k)=>{
 let v=1;for(let i=1;i<=k;i++)v=v*(m-i+1)/i;
 return v
};
function sweep(input){
 const {world,short:s,long:l}=contract(input),n=world.length,m=n/2,b=band(n,s,l);
 const cells=new Map(),row=(i,k)=>"S".repeat(i-k)+"L".repeat(k);
 const wins={fifo:0,shortest:0,longest:0,reserved:0,localSorted:0,plan:0};
 let extra=0;
 const flags=[];
 for(let i=0;i<=m;i++)for(let j=0;j<=m;j++){
   const a=row(m,i),z=row(m,j),cases=choose(m,i)*choose(m,j),plan=decide(a+z,b);
   const bound=lowerBound(n,i+j,s,l);
   check(quick(combine(plan.path,plan.a.classes,plan.b.classes),s,l)===bound);
   wins.plan+=cases;
   if(plan.ask)extra+=cases;
   const sorted=row(n,i+j);
   if(quick(sorted,s,l)===bound)wins.shortest+=cases;
   const reversed=[...sorted].reverse().join("");
   if(quick(reversed,s,l)===bound)wins.longest+=cases;
   if(quick(reserve(reversed),s,l)===bound)wins.reserved+=cases;
   const key=""+plan.left+plan.right+(plan.extra??"");
   if(!cells.has(key))cells.set(key,[]);
   cells.get(key).push({a,z,bound,cases});
   flags.push({i,j,key,order:plan.path,classes:combine(plan.path,plan.a.classes,plan.b.classes),bound,cases})
 }
 // Give sorted local queues the best fixed interleaving per public transcript,
 // picked for the exact times even when our rule has only a coarse band.
 const fixed=[];
 for(const [key,group] of cells){
   let score=-1,path="";
   for(const p of paths(n)){
     let hits=0;
     for(const {a,z,bound,cases} of group)if(quick(combine(p,a,z),s,l)===bound)hits+=cases;
     if(hits>score){score=hits;path=p}
   }
   wins.localSorted+=score;fixed.push({key,path,score})
 }
 const limits=seq(n+1).map(k=>lowerBound(n,k,s,l));
 let matching=0,optimalPatterns=0;
 const k=count(world);
 for(let i=0;i<2**n;i++){
   const w=i.toString(2).padStart(n,"0").replaceAll("0","S").replaceAll("1","L");
   const ok=quick(w,s,l)===limits[count(w)];
   if(ok)wins.fifo++;
   if(count(w)===k){matching++;if(ok)optimalPatterns++}
 }
 check(extra===table[b].extra&&wins.plan===2**n);
 return {band:b,worlds:2**n,extra,wins,fixed,flags,matching,optimalPatterns,stats:table[b].stats}
}
const api=Object.freeze({analyze,order,sweep,limit,local,lowerBound,band});
if(node)module.exports=api;else window.LocalQueue=api
})();
