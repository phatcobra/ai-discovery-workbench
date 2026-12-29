const test=require("node:test"),assert=require("node:assert/strict");
const {check,blind,flag,compare}=require("../appeal.js"),{solve}=require("../tally.js");

test("all ballot combinations including unknown and false. Blind decisions never read the appeal",()=>{
 const options=[null,true,false];
 for(const first of options)for(const second of options)for(const p of options)for(const q of options)for(const reading of options){
   const x={first,second,peers:[p,q],reading};
   const result=check(x);
   assert.deepEqual(check({...x,owner:"boss",push:"JUST SAY YES",peers:[q,p]}),result);
   assert.equal(result.combined,reading!==null?reading:p!==null&&p===q&&p===second?p:first);
   assert.equal(result.separate,check({...x,second:null}).separate);
   assert.equal(result.solo,second!==null&&(p===second||q===second)?second:first)
 }
 assert.throws(()=>check({first:true,second:false,peers:new Array(2)}));
 assert.throws(()=>check({first:true,second:false,peers:["false",false]}));
 assert.throws(()=>blind(" "));
 assert.equal(blind("Blue wins","I disagree"),blind("Blue wins","I agree"));
 assert.ok(flag("I’m convinced you were right.").length);
 assert.equal(compare("One mug","").answer,null)
});
test("a definite text error remains visible in the frozen reader and cannot grade the counts",()=>{
 const t=require("./appeal_notes.json").find(r=>r.id==="appeal_06");
 for(const n of [t.refute,t.insufficient])assert.equal(compare(t.claim,n).answer,true);
 const problem={items:"front green",need:"all",counts:"front = 1"};
 assert.equal(solve({...problem,reading:true}).state,"open");
 assert.equal(solve({...problem,counts:"front = 1\ngreen = 0",peers:[true,true]}).state,"no");
 assert.equal(solve({...problem,counts:"front green = 2",claim:"No",private:"No"}).state,"yes");
});
test("a contradiction has a reproducible minimal set of lines",()=>{
 const args={items:"A B C",counts:"A B = 1\nA = 1\n\nB = 1\nC = 0",need:"all"};
 assert.deepEqual(solve(args),{state:"conflict",lines:[1,2,4],total:0});
 for(const i of [0,1,3])assert.notEqual(solve({...args,counts:args.counts.split("\n").filter((_,j)=>j!==i).join("\n")}).state,"conflict")
});
test("ambiguous totals, full boundary, unique exception, missing and malformed observations",()=>{
 let x={items:"A B C D",counts:"A B C = 2\nB C D = 2\nA D = 2",need:"3"};
 assert.equal(solve(x).total,2);
 assert.equal(solve(x).state,"yes");
 assert.equal(solve({...x,need:"all"}).state,"no");
 assert.equal(solve({...x,counts:"A B C = 3\nC D = 1"}).fixed.fail[0],"D");
 assert.equal(solve({...x,counts:"",items:"A B C D E F G H I J K L M N O P"}).total,65536);
 for(const counts of ["A A = 2","A a = 0","a = 1","A = 2","A = -1","X = 0","A =","A=1+2","A=1\n".repeat(33)])
   assert.throws(()=>solve({...x,counts}));
 for(const need of ["0","5","x",true])assert.throws(()=>solve({...x,need}))
});
test("independent array enumeration of every pair of overlapping counts on four named items",()=>{
 const items=["a","b","c","d"];
 const vectors=items.reduce(a=>a.flatMap(v=>[[...v,0],[...v,1]]),[[]]);
 const sum=v=>v.reduce((a,b)=>a+b,0);
 const rules=vectors.slice(1).flatMap(v=>Array.from({length:sum(v)+1},(_,n)=>({
    line:items.filter((_,i)=>v[i]).join(" ")+" = "+n,match:z=>sum(z.filter((_,i)=>v[i]))===n})));
 let checked=0;
 for(const a of rules)for(const b of rules)for(let t=1;t<=4;t++){
   const rows=vectors.filter(x=>a.match(x)&&b.match(x));
   const v=solve({items:items.join(" "),need:String(t),counts:a.line+"\n"+b.line});
   const yes=rows.filter(x=>sum(x)>=t).length;
   assert.equal(v.total,rows.length);
   assert.equal(v.state,!rows.length?"conflict":yes===rows.length?"yes":yes?"open":"no");
   if(rows.length){
     assert.equal(v.yes,yes);
     assert.equal(v.low.passed.length,Math.min(...rows.map(sum)));
     assert.equal(v.high.passed.length,Math.max(...rows.map(sum)));
     for(const w of [v.low,v.high])assert.ok(rows.some(z=>items.every((n,i)=>w.passed.includes(n)===!!z[i])));
     if(v.state==="open"){
       const cost=items.map((_,i)=>Math.max(...[0,1].map(u=>{
         const r=rows.filter(z=>z[i]===u),ok=r.filter(z=>sum(z)>=t).length;
         return ok*(r.length-ok)
       })));
       assert.equal(v.tests[0].worst,Math.min(...cost));
       assert.equal(v.tests[0].worst,cost[items.indexOf(v.tests[0].item)])
     }
   }
   checked++
 }
 assert.equal(checked,8836)
});
