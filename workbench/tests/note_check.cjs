const {test}=require("node:test");
const a=require("node:assert/strict");
const {index,tokens}=require("../note-check.js");
const {totals,compare}=require("../note-view.js");
const {cells,raw,bank}=require("../note-study.json");
const tasks=["popqa","exfever"];
const models=["","Qwen3-8B","Phi-3-mini","Llama-3.1-8B"];
const systems=["","empty","evidence-conditioned","compact"];
test("Unlabeled bank ignores repeats, order and punctuation",()=>{
 a.deepEqual(tokens("When is Ana’s café open? CAFE\u0301!"),["ana","café","open"]);
 const b=index(["our park","park our","his","their place"]);
 a.equal(b.size,2);a.equal(b.rank(2,"his").pass,false);
 a.deepEqual(b.rank(0,"our park"),b.rank(1,"park our our"));
 a.throws(()=>b.rank(-1,""));a.throws(()=>index([]));a.throws(()=>tokens({}));
 a.throws(()=>tokens("a".repeat(30001)));a.throws(()=>index(Array(2501).fill("a")))
});
test("Unknown, ties, a stronger competitor, and a true threshold boundary",()=>{
 const b=index(["red table","red chair"]);
 a.equal(b.rank(0,"").pass,false);
 a.equal(b.rank(0,"red").pass,false);
 a.equal(b.rank(0,"red chair").runner,1);
 a.equal(b.rank(0,"red table").pass,true);
 const c=index(["first second third fourth fifth"]);
 a.equal(c.rank(0,"first second").coverage,.4);
 a.equal(c.rank(0,"first second").pass,true);
 a.equal(c.rank(0,"first").pass,false)
});
test("Same subject cannot distinguish missing, conflicting and supporting evidence",()=>{
 const b=index(["When did Maple Hall open?","When did Elm Hall open?","Who designed Maple Hall?"]);
 const r=b.rank(0,"Maple Hall opened in 2001.");
 a.equal(r.pass,true);
 for(const note of ["Maple Hall opened, date unknown.","Maple Hall opened in 1996 or 2001.","Maple Hall never opened."]){
   a.deepEqual(b.rank(0,note),r)
 }
 a.equal(b.rank(0,"Elm Hall opened in 1996.").pass,false);
 a.equal(b.rank(1,"Elm Hall opened in 1996.").pass,true)
});
test("Check every published primary cell and every dashboard filter",()=>{
 a.equal(bank,1390);a.equal(Object.keys(raw).length,144);
 a.equal(Object.values(raw).reduce((v,r)=>v+r[0],0),57655);
 for(const [key,nums] of Object.entries(raw)){
   const r=cells[key+"|all"];a.deepEqual([r.n,r.accept,r.noVerdict,r.clipped],nums)
 }
 for(const ds of tasks)for(const m of models)for(const s of systems)for(const f of ["clean","all"]){
   const d=totals(cells,ds,m,s,f),g=d["G-P"],w=d["W-X"];
   a.equal(w.n+g.n+d.baseline.noVerdict,d.baseline.n);
   a.equal(g.n,d["0-P"].n);
   a.equal(g.accept,g["0-PPlus"]+g["0-PBoth"]);
   a.equal(d["0-P"].accept,g["0-PMinus"]+g["0-PBoth"]);
   for(const k of ["keep","accept","rank","threshold","overlap","hasNote"]){
     const {lost,saved,off,no}=compare(d,k);
     a.equal(saved+lost,g.accept);a.ok(saved>=0&&lost>=0&&off>=0&&no>=0);
   }
   a.equal(Boolean(d["W-T"]),ds==="popqa"&&f==="all"&&(!s||s==="empty"))
 }
});
test("Primary fails on PopQA, meets the numerical target on EX-FEVER, all systems and no system",()=>{
 for(const s of ["","empty"]){
   const p=totals(cells,"popqa","",s,"all"),e=totals(cells,"exfever","",s,"all");
   a.equal(compare(p,"rank").goal,false);
   a.equal(compare(e,"rank").goal,true);
   a.equal(compare(p,"threshold").goal,true);
   a.equal(compare(e,"threshold").goal,true);
   a.equal(compare(e,"keep").goal,false);
   a.equal(compare(e,"accept").goal,false);
   a.equal(p["W-T"].accept,282);a.equal(p["W-T"].rank,799);
   a.equal(p["W-T"].threshold,797);
   a.equal(e["W-P"].rank,e["W-P"].accept);
   a.equal(p["G-N"].rank,0);
   a.equal(p["G-X"].rank,0)
 }
 const p=totals(cells,"popqa","","","all"),e=totals(cells,"exfever","","","all");
 a.deepEqual(compare(p,"rank"),{saved:3369,lost:2522,off:0,no:0,goal:false});
 a.deepEqual(compare(p,"threshold"),{saved:5726,lost:165,off:4,no:0,goal:true});
 a.equal(e["W-P"].n-e["W-P"].rank,940);a.equal(e["G-P"].accept,720);
 a.equal(e["G-P"].readable,1218);a.equal(p["G-P"].bothRead,2);
 a.equal(e.baseline.noVerdict,180)
});
