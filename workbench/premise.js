// Provenance under signed, monotone rules. The solver sees only numbers.
// A family is an antichain of sets of original reports, represented as bit masks.
;(()=>{
"use strict";
const node=typeof module==="object"&&module.exports;
const Lab=node?require("./fact_lab.js"):window.FactLab;
const F=node?require("./fact_questions.js"):window.FactQuestions;
const cmp=(a,b)=>a.length-b.length||a.reduce((d,x,i)=>d||x-b[i],0);
function prepare({facts,rules,groups={}}){
  const theory=Lab.prepare({facts,rules});
  const sorted=[...new Set(facts)].sort((a,b)=>a-b);
  const source=x=>groups[x]??x;
  if(sorted.some(x=>!Number.isInteger(source(x))||source(x)<1||source(x)>512))throw Error("Invalid report number.");
  const ids=[...new Set(sorted.map(source))].sort((a,b)=>a-b);
  const bits=ids.map((_,i)=>1n<<BigInt(i));
  const unpack=family=>family.map(m=>ids.filter((_,i)=>!!(m&bits[i]))).sort(cmp);
  const support=Array.from({length:513},()=>[]);
  let budget=1500000;
  function charge(n){
    if((budget-=n)<0)throw Error("Too many combinations to verify. Split the problem into fewer reports or rules. No partial result is shown.");
  }
  function admit(list,m){
    charge(1+list.length);
    if(list.some(p=>(p&m)===p))return false;
    for(let i=list.length-1;i>=0;i--)if((list[i]&m)===m)list.splice(i,1);
    list.push(m);
    return true
  }
  function product(left,right){
    const out=[];
    for(const a of left)for(const b of right)admit(out,a|b);
    return out
  }
  for(const f of sorted)admit(support[f],bits[ids.indexOf(source(f))]);
  let changed;
  do{
    changed=false;
    for(const rule of rules){
      const body=rule.slice(0,-1).map(x=>support[x]);
      if(body.some(row=>!row.length))continue;
      const combos=body.reduce(product);
      for(const m of combos)if(admit(support[rule.at(-1)],m))changed=true
    }
  }while(changed);
  const bad=[];
  for(const x of theory.initial.conflicts){
    for(const m of product(support[x],support[x+1]))admit(bad,m)
  }
  // Minimal hitting sets of all proofs, or of all joint contradictions.
  function transversal(paths){
    if(!paths.length)return [];
    let cuts=[0n];
    for(const path of paths){
      const next=[];
      for(const c of cuts){
        if(c&path)admit(next,c);
        else for(let x=path;x;x&=x-1n)admit(next,c|(x&-x))
      }
      cuts=next
    }
    return unpack(cuts)
  }
  function inspect(q){
    if(!Number.isInteger(q)||q<1||q>512)throw Error("Invalid question.");
    const base=theory.verdict(theory.initial,q);
    const yes=unpack(support[q]),no=unpack(support[theory.opposite(q)]);
    const proofs=base==="yes"?yes:base==="no"?no:[];
    const cuts=transversal(base==="conflict"?[]:support[base==="no"?theory.opposite(q):q]);
    const repairs=transversal(bad);
    const shared=proofs.length?proofs[0].filter(x=>proofs.every(row=>row.includes(x))):[];
    let separate=null;
    outer:for(let i=0;i<proofs.length;i++)for(let j=i+1;j<proofs.length;j++){
      charge(1);
      if(!proofs[i].some(x=>proofs[j].includes(x))){separate=[i,j];break outer}
    }
    return {base,yes,no,cuts,repairs,conflicts:unpack(bad),shared,separate}
  }
  return {inspect}
}
function review(doc){
  const {claims,query,rules,observed}=doc;
  const links=doc.links??claims.map(()=>0);
  if(!Array.isArray(links)||links.length!==claims.length||
    !Array.from(links).every(x=>Number.isInteger(x)&&x>=0&&x<=20))throw Error("Check the report groups.");
  const asserted=observed.map(x=>x==="guessYes"||x==="guessNo");
  const raw=observed.map((x,i)=>asserted[i]?"open":x);
  const recorded=F.build({...doc,observed:raw}).observed;
  const index=(query-1)/2,group=links[index];
  const omit=raw.map((x,i)=>x!=="open"&&(i===index||Boolean(group&&links[i]===group)));
  const clean=raw.map((x,i)=>omit[i]?"open":x);
  const session=F.build({...doc,observed:clean});
  const facts=[],groups={},sources={};
  clean.forEach((v,i)=>{
    for(const x of v==="yes"?[2*i+1]:v==="no"?[2*i+2]:v==="conflict"?[2*i+1,2*i+2]:[]){
      const src=links[i]?512-links[i]:x;
      facts.push(x);groups[x]=src;(sources[src]??=[]).push(x)
    }
  });
  const audit=prepare({facts,rules,groups}).inspect(query);
  if(audit.base!==session.study.base)throw Error("Inconsistent check. Review the rules.");
  // Replay every proposed minimal witness and withdrawal through ordinary
  // closure, including every source that is unnecessary for this verdict.
  const lab=Lab.prepare({facts:[],rules});
  const evaluations=new Map();
  function check(ids,drop){
    const kept=facts.filter(x=>ids.includes(groups[x])!==drop);
    const key=kept.join(",");
    if(!evaluations.has(key)){
      if(evaluations.size>=4096)throw Error("Too many evidence combinations to cross-check. Split the problem into fewer sources.");
      const state=lab.closure(kept);
      evaluations.set(key,{kept,result:lab.verdict(state,query),checks:claims.map((_,i)=>lab.verdict(state,2*i+1))})
    }
    return evaluations.get(key)
  }
  function verify(sets,drop){
    return sets.map(ids=>{
      const row=check(ids,drop);
      const matches=result=>drop?(audit.base==="conflict"?result!=="conflict":result==="open"):result===audit.base;
      if(!matches(row.result)||ids.some(id=>matches(check(ids.filter(x=>x!==id),drop).result)))
        throw Error("Source check disagreed with the rule engine. No result shown.");
      return {ids,...row}
    })
  }
  const witnesses=verify(audit.base==="conflict"?audit.conflicts:audit[audit.base]||[],false);
  const withdrawals=verify([...audit.cuts,...audit.repairs],true);
  function withdraw(ids){
    if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length||
       !ids.every(n=>Number.isInteger(n)&&Object.hasOwn(sources,n)))throw Error("Select a recorded report.");
    const retained=new Set(facts.filter(x=>!ids.includes(groups[x])));
    const after=clean.map((_,i)=>retained.has(i*2+1)?(retained.has(i*2+2)?"conflict":"yes"):retained.has(i*2+2)?"no":"open");
    const trial=F.build({...doc,observed:after}).observed;
    return {...trial,drop:[...ids].sort((a,b)=>a-b)}
  }
  const marked=flags=>flags.flatMap((x,i)=>x?[i*2+1]:[]);
  const report={recorded:recorded.result,withheld:marked(omit),unverified:marked(asserted),sources,witnesses,withdrawals,...audit};
  return {session,report,withdraw}
}
const api={prepare,review};
if(node)module.exports=api;else window.Premise=api
})();
