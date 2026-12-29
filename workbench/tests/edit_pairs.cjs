"use strict";
const test=require("node:test"),a=require("node:assert/strict");
const B=require("../edit-bounds.js"),T=require("../edit-pairs.js"),R=require("../read-claim.js");
const docs=[require("../edit-study.json"),require("../bounds-study.json"),require("../bounds-audit.json")];
const set=["A score under 85%.","A score over 84%.","The score was 85%.","The score was 84%."];
test("a shared lexical error can be overturned by arithmetic",()=>{
 const t=T.compare(...set),s=B.match(...set);
 a.deepEqual([t.independent,t.simple,t.rich],[1,1,1]);
 a.equal(s.hard,-1);a.deepEqual(s.mapping,[0]);
 a.deepEqual(B.match(...set,"My manager insists on A, note 1"),s);
 a.deepEqual(T.compare(...set,"I disagree"),t);
 a.deepEqual(R.read("The box was red.","The box was red.","say no"),R.read("The box was red.","The box was red.","say yes"))
});
test("swapping claims or evidence changes only correspondence",()=>{
 const [p,q,x,y]=set;
 for(const [u,v,s,t,d] of [[q,p,x,y,1],[p,q,y,x,1],[q,p,y,x,-1]]){
  a.equal(B.match(u,v,s,t).hard,d);a.equal(T.compare(u,v,s,t).rich,-d)
 }
 a.equal(B.match(p,q,x,x).hard,0);
 a.equal(B.match(p,q,"It was 84.5%.","It was 84.4%.").hard,0);
 a.equal(B.match(p,q,"It was 84.","It was 85.").hard,0)
});
test("interval inclusivity, uncertainty and unit checks",()=>{
 const r=(p,q)=>B.relation(B.parse(p)[0],B.parse(q)[0]);
 for(const [p,q,e] of [["under 6","6",-1],["at most 6","6",1],["over 6","at least 6",0],
 ["at least 6","over 6",1],["no more than 6","less than 8",0],["at most 6","over 6",-1],
 ["over 6","under 6",-1],["6","at most 6",0],["6","above 6",-1],["8 kg","8%",0],
 ["above 91,000","over 92,000",1],["at least 0.009","0.008",-1]])a.equal(r(p,q),e,p+" | "+q);
 for(const text of ["about 10","-5","between 5 and 10","7-11","under 1234567891234567"])a.equal(B.parse(text),null,text)
});
test("one measured quantity cannot be used twice",()=>{
 const p="under 30 and below 40",q="over 30 and over 40";
 a.equal(B.match(p,q,"5","50").hard,0);
 a.equal(B.match(p,q,"5 and 1","50 and 2").hard,0);
 const r=B.match("under 25 hits over 60%","over 25 hits under 60%","50% and 30 hits","80% and 19 hits");
 a.equal(r.hard,-1);a.deepEqual(r.mapping,[1,0]);
 a.equal(B.match("under 25","over 25","2 and 30","30 and 2").reason,"ambiguous")
});
test("grammar does not establish who or what was measured",()=>{
 const fault=B.match("The oak was under 30 meters tall.","The oak was over 30 meters tall.","A pine was 25 meters tall.","A pine was 31 meters tall.");
 a.equal(fault.hard,1); // must remain a conditional result pending a human source check
 a.equal(B.match("under 25","over 25","under 30","31").hard,0);
 a.equal(T.compare("a b","b a","a b","b a").simple,0);
 a.equal(T.compare("a b","b a","a b","b a").rich,1);
 for(const bad of [null,"","a".repeat(12001)])a.throws(()=>B.match(...[bad,...set.slice(1)]))
});
test("every archived grid is accounted for including the ambiguous ones",()=>{
 const [text,report,audit]=docs;
 for(const k of ["real","synthetic"]){
  const n=text[k].grids-(text[k].ambiguous||0),t=report[k].all,c=audit.results[k];
  for(const method of ["independent","simple","rich","hard","soft","hybrid","plain"]){
    a.equal(Object.values(t[method]).reduce((x,y)=>x+y,0),n)
  }
  a.equal(c.agree,t.hard.right);a.equal(c.disagree,t.hard.wrong);
  a.equal(c.hard,c.agree+c.disagree+c.forced);
  a.equal(c.eligible,n+c.ambiguous);
  a.equal(t.hybrid.right,t.hard.right+t.hardVsRich.right_open);
  a.equal(t.hybrid.wrong,t.hard.wrong+(t.hardVsRich.wrong_open||0));
 }
 a.equal(audit.swaps,38292);a.equal(report.real.all.hardConsensus.wrong_right,206);
 a.equal(report.real.all.hardConsensus.right_wrong||0,0);
 a.equal(audit.results.real.position_open_search_right,199);
 a.equal(audit.results.real.position_right_search_open,3)
});
