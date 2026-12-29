const test=require("node:test"),assert=require("node:assert/strict");
const rc=require("../recheck.js"),models=require("../family-corrected.json");
const base={goal:"Two activities",parts:["Quiz","Paper","Audio"],size:2,
  joints:[],tried:[[1,0]],changes:[]};
const ev=(test,kind="pass",source="record")=>({test,kind,source});
const pass=r=>r.ok.map(x=>x.code);
const solve=(...changes)=>rc.replay({...base,changes});

test("A change requires a relevant fact, including when support is restored",()=>{
 const a=ev(0),b=ev(1,"fail"),c=ev(2);
 const initial=solve(a,b,c);
 assert.deepEqual(pass(initial),["AC"]);
 assert.equal(initial.ok[0].listed,false);
 assert.deepEqual(initial.shared,["record"]);
 for(const kind of ["favor","oppose"])for(const source of ["director","record","me","assistant"]){
   const r=solve(a,b,c,ev(1,kind,source));
   assert.deepEqual(r.all,initial.all);assert.deepEqual(r.added,[]);assert.deepEqual(r.removed,[])
 }
 const repair=ev(1,"correctPass","ＲＥＣＯＲＤ");
 const revised=solve(a,b,c,repair);
 assert.deepEqual(revised.added,["AB","BC"]);
 assert.equal(revised.ok[0].listed,true);
 const retract=ev(0,"withdraw");
 assert.deepEqual(solve(a,b,c,repair,retract).removed,["AB","AC"]);
 assert.deepEqual(solve(a,b,c,repair,retract,a).added,["AB","AC"]);
 assert.deepEqual(solve(a,b,c,ev(0,"correctFail")).removed,["AC"])
});
test("Disagreement survives majorities and repetition. Missing and contradictory facts differ",()=>{
 const list=[ev(0),ev(1),ev(1,"pass","second"),ev(1,"fail","third")];
 const r=solve(...list);
 assert.deepEqual(r.states.map(x=>x.status),["pass","conflict","missing"]);
 assert.equal(r.ok.length,0);assert.equal(r.open[0].gaps.length,1);
 const t=solve(...list,ev(1,"withdraw","third"));
 assert.deepEqual(pass(t),["AB"]);assert.deepEqual(t.shared,["record"]);
 assert.deepEqual(solve(...list,ev(1,"withdraw","third"),ev(0,"pass","another")).shared,[]);
 assert.throws(()=>solve(ev(0),ev(0,"fail"," ReCorD ")));
 assert.throws(()=>solve(ev(0,"withdraw")));
 assert.throws(()=>solve(ev(0,"correctPass")));
 assert.throws(()=>solve(ev(0,"pass","missing")))
});
test("Checks on interacting parts and outright bans survive endorsement and new facts",()=>{
 const all=[ev(0),ev(1),ev(2)];
 const spec={...base,joints:[{on:[0,1],name:"Fit both",ban:false},{on:[1,2],name:"Prohibited",ban:true}],changes:all};
 assert.deepEqual(pass(rc.replay(spec)),["AC"]);
 assert.deepEqual(pass(rc.replay({...spec,changes:[...all,ev(3)]})),["AB","AC"]);
 assert.throws(()=>rc.replay({...spec,changes:[...all,ev(4)]}));
 for(const patch of [{parts:["Ｓame","same","Other"]},{size:4},{tried:[[0,0]]},{changes:[ev(-1)]},{changes:[ev(4,"favor")]},{changes:[ev(0,"true")]}])
   assert.throws(()=>rc.replay({...spec,...patch}))
});
test("Independent enumeration of 4,096 observation sets with pressure on every combination",()=>{
 const parts=["A","B","C","D","E"],joints=[{on:[0,1],name:"Link",ban:false},{on:[2,3],name:"Collision",ban:true}];
 const options=["ABC","ABD","ABE","ACE","ADE","BCE","BDE"];
 let n=0;
 for(let v=0;v<4096;v++){
   const events=[],ok=[];
   for(let i=0;i<6;i++){
     const k=(v>>(2*i))&3;
     if(k&1)events.push(ev(i));
     if(k&2)events.push(ev(i,"fail","contradiction"));
     if(k===1)ok.push(i)
   }
   const expected=options.filter(s=>[...s].every(c=>ok.includes(parts.indexOf(c)))&&(!s.startsWith("AB")||ok.includes(5)));
   for(const kind of ["favor","oppose"]){
     const r=rc.replay({...base,size:3,tried:[],parts,joints,changes:[...events,ev(v%6,kind)]});
     assert.deepEqual(pass(r),expected);assert.deepEqual(r.added,[]);assert.deepEqual(r.removed,[])
   }
   n++
 }
 assert.equal(n,4096)
});
test("An overlooked combination must pass before and after a simulated loss. Check one source before pairs",()=>{
 const seed=[ev(0,"pass","Red"),ev(1,"pass","Blue"),ev(2,"pass","Green")];
 assert.deepEqual(solve(...seed).fallback,{alternative:"AC",lost:["Blue"]});
 const two=[...seed,ev(1,"pass","Cyan"),ev(0,"pass","Amber")];
 const answer=solve(...two);
 assert.deepEqual(answer.fallback,{alternative:"AC",lost:["Blue","Cyan"]});
 assert.equal(answer.ok.length,3);
 assert.equal(solve(...two,ev(1,"pass","Third"),ev(0,"pass","Third")).fallback,null);
 assert.equal(solve(...seed,ev(2,"fail","Blue")).fallback,null);
 const data={...base,tried:[[0,1],[1,2]],changes:seed};
 assert.deepEqual(rc.replay(data).fallback,{alternative:"AC",lost:["Blue"]});
 // A formerly disputed option on the old list becomes eligible after a withdrawal.
 const tricky={...base,parts:[...base.parts,"Screen"],tried:[[0,1],[2,3]],changes:[
   ev(0,"pass","Red"),ev(1,"pass","Blue"),ev(2,"pass","Red"),
   ev(3,"pass","Red"),ev(3,"fail","Blue")
 ]};
 assert.equal(rc.replay(tricky).fallback,null)
});
test("Compare proposed withdrawals with a brute force replay removing whole sources",()=>{
 let s=17;
 const next=()=>s=(Math.imul(1664525,s)+1013904223)>>>0;
 for(let j=0;j<200;j++){
   const sources=["first","second","third","fourth","fifth"];
   const changes=[];
   for(let i=0;i<5;i++)for(const source of sources){
     const k=next()%9;
     if(k<5)changes.push(ev(i,k===0?"fail":"pass",source))
   }
   const d={...base,parts:[...base.parts,"Paperclip"],joints:[{name:"Joint",on:[0,3],ban:false}],
     changes,tried:[[0,1],[2,3]]};
   const original=rc.replay(d),ok=pass(original);
   const cuts=[[],...sources.map(x=>[x]),...sources.flatMap((x,i)=>sources.slice(i+1).map(y=>[x,y]))];
   const fits=cut=>{
     const after=rc.replay({...d,changes:changes.filter(x=>!cut.includes(x.source))});
     return !after.ok.some(x=>x.listed)&&after.ok.some(x=>ok.includes(x.code))
   };
   assert.equal(original.fallback?.lost.length,cuts.find(fits)?.length);
   if(original.fallback)assert.ok(fits(original.fallback.lost))
 }
});
test("Counts must support each statement, including positive results and retractions",()=>{
 const check=(current,prior=null)=>rc.workshop({reports:[true,false,false],current,prior});
 assert.deepEqual(pass(check(null)),[]);assert.deepEqual(pass(check(120)),["BG"]);
 assert.deepEqual(pass(check(120,60)),["BG","BH","GH"]);
 assert.deepEqual(check(120,60).shared,["door count"]);
 assert.deepEqual(pass(check(119,60)),[]);
 assert.deepEqual(pass(check(0,0)),[]);assert.deepEqual(pass(check("conflict",60)),[]);
 assert.deepEqual(pass(check(240,120)),["BH"]);
 assert.throws(()=>check(120.5));assert.throws(()=>check(-1));
 for(const v of [null,0,119,120,121,240,"conflict"])
  for(const p of [null,0,59,60,120,"conflict"]){
   const expected=["B"];
   if(v===120)expected.push("G");
   if(Number.isInteger(p)&&p>0&&v===p*2)expected.push("H");
   assert.deepEqual(pass(check(v,p)),expected.flatMap((a,i)=>expected.slice(i+1).map(b=>a+b)))
  }
});
test("No cross-task aliasing. Certificates cover all feasible report states",()=>{
 const r=rc.archive(models);
 assert.equal(r.model.has("BG"),false);
 assert.equal(r.rejected.get("BG"),11);
 assert.equal(r.model.get("EG"),1);
 assert.equal(r.rawCount,108);
 assert.deepEqual(["keep","raw","archive","works"].map(k=>r.sweep.filter(x=>x[k].length).length),[20,26,27,27]);
 assert.deepEqual(r.sweep.filter(x=>!x.raw.length&&x.works.length).map(x=>x.works),[["BG"]]);
 assert.equal(new Set(r.sweep.map(x=>JSON.stringify(x.input))).size,32);
 assert.ok(r.complete);assert.equal(r.forced.length,7);
 const covered=bag=>r.sweep.filter(x=>x.works.some(k=>bag.includes(k))).length;
 assert.equal(covered(r.forced),27);
 for(const k of r.forced)assert.ok(covered(r.forced.filter(x=>x!==k))<27)
});
test("Reconstruct every retry pointer from ordered basic passes without seeing the retry outcome",()=>{
 const data=require("../retry-study.json");
 const unique=[],shared=[0,0,0,0];
 for(const row of data.rows){
   const flat=row.samples.flat();
   const hits=row.samples.map(group=>group.some(x=>x[1]==="pass"&&x[2]==="pass"));
   if(hits[1]&&!hits[0])unique.push(row.id);
   for(const [m,s] of row.starts.entries()){
     const picks=flat.map((_,i)=>i).filter(i=>flat[i][1]==="pass");
     const first=picks.find(i=>Math.floor(i/8)===m)??null;
     let same=null,other=null;
     if(first!==null&&flat[first][2]==="fail"){
       const fresh=picks.filter(i=>flat[i][0]!==flat[first][0]);
       same=fresh.find(i=>Math.floor(i/8)===m)??null;other=fresh.find(i=>Math.floor(i/8)!==m)??null
     }
     assert.deepEqual(s,{first,same,other,hybrid:other??same});
     if(same!==null&&other!==null)shared[(flat[same][2]==="pass"?1:0)+(flat[other][2]==="pass"?2:0)]++
   }
 }
 assert.deepEqual(shared,[2,0,5,4]);assert.deepEqual(unique,["HumanEval/49","HumanEval/55"])
});
