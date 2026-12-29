// Bind only anonymous action IDs to the existing quantity interpreter.
// Neither proposal authors nor any descriptive text enter the search or scorer.
;(()=>{
 "use strict";
 const node=typeof module==="object"&&module.exports;
 const F=node?require("./flow-loop"):window.FlowLoop;
 const K=node?require("./flow-kernel"):window.FlowKernel;
 const P=node?require("./personal-search"):window.PersonalSearch;
 const G=node?require("./growth"):window.Growth;
 const sum=xs=>xs.filter(Boolean).length;
 const check=x=>{if(!x)throw Error("Generated programs and checked actions disagree.")};
 const wins=(entries,j)=>entries.some(p=>p.matrix[j]);
 async function checkProblem(input){
   const {d,problem,map}=F.abstract(input),probes=F.probes(d);
   const seeds=map.map((_,i)=>"Step "+(i+1));
   const rules={mode:"grow",independent:true,pathEvidence:true,goal:"Complete the required quantities",
     baseline:"",facts:"",bans:[],contexts:[],seeds,checks:[{name:"All targets met within the limits",type:"review"}]};
   const session=await P.append(await P.start(rules),{type:"round"});
   const pool=P.inventory(session);
   const entries=[],conditional=[],unbound=[];
   function evaluate(word){
     const code=K.compile(d,word);
     const checks=probes.map(s=>K.verify(d,code,s));
     return {word,cost:word.reduce((n,i)=>n+d.moves[i].cost,0),matrix:checks.map(x=>x.pass),
       reasons:checks.map(x=>x.reason||"pass")}
   }
   for(const row of pool.entries){
     if(row.gate!=="eligible")continue;
     const word=row.plan.map(x=>seeds.indexOf(x.action));
     if(word.includes(-1)){unbound.push(row.index);continue}
     const base={index:row.index,shown:row.initial};
     if(row.branches===1)entries.push({...base,...evaluate(word)});
     else{
       const paths=G.paths(row.plan).map(p=>evaluate(p.actions.map(x=>seeds.indexOf(x))));
       conditional.push({...base,paths,matrix:probes.map((_,i)=>paths.every(x=>x.matrix[i]))})
     }
   }
   entries.sort((a,b)=>a.word.length-b.word.length||a.word[0]-b.word[0]||a.word[1]-b.word[1]);
   const n=d.moves.length;
   check(!pool.truncated&&entries.length===n*n&&new Set(entries.map(p=>p.word.join())).size===n*n);
   check(conditional.length===n*(n-1));
   const shown=entries.filter(p=>p.shown);
   // Include stopping immediately and using an action twice as stronger controls.
   const controls=[evaluate([]),...seeds.map((_,i)=>evaluate([i,i]))];
   const ordinary=[...controls,...entries.filter(p=>p.word.length===1)];
   const cases=probes.map((s,j)=>{
     const winners=entries.filter(p=>p.matrix[j]).sort((a,b)=>a.cost-b.cost||a.word.length-b.word.length);
     const pick=winners[0];
     const mustCombine=!!pick&&!wins(ordinary,j);
     const first=pick?.word[0],second=pick?.word[1];
     const reverse=pick&&second!==undefined?entries.find(p=>p.word[0]===second&&p.word[1]===first):null;
     return {s,shown:wins(shown,j),all:!!pick,ordinary:wins(ordinary,j),full:wins(controls,j)||!!pick,
       mustCombine,uniqueOrder:mustCombine&&winners.length===1,count:winners.length,
       best:pick?.word??null,reverse:reverse?reverse.reasons[j]:null}
   });
   const count=k=>sum(cases.map(x=>x[k]));
   const counts={plans:entries.length,listed:shown.length,conditional:conditional.length,
     unbound:unbound.length,tests:entries.length*probes.length,passed:entries.reduce((n,x)=>n+sum(x.matrix),0),
     cases:cases.length,shown:count("shown"),all:count("all"),ordinary:count("ordinary"),full:count("full"),
     mustCombine:count("mustCombine"),uniqueOrder:count("uniqueOrder"),shownBase:+cases[0].shown,allBase:+cases[0].all,fullBase:+cases[0].full};
   return {problem,map,head:session.head,entries,conditional,unbound,controls,cases,counts}
 }
 async function replay(problems){
   const totals={},results=[];
   for(const p of problems){
     const result=await checkProblem(p);
     results.push(result);
     for(const [k,v] of Object.entries(result.counts))totals[k]=(totals[k]||0)+v
   }
   return {totals,results}
 }
 const api=Object.freeze({checkProblem,replay});
 if(node)module.exports=api;else window.PoolCheck=api
})();
