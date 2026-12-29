// Only the numeric state transition contract goes to a generator.
// The caller keeps the ID mapping, user hypotheses, decoys and later outcomes.
;(()=>{
"use strict";
const node=typeof module==="object"&&module.exports;
const F=node?require("./flow-current"):window.FlowCurrent;
const crypto=node?require("node:crypto").webcrypto:window.crypto;
const json=JSON.stringify;
const requireThat=(ok,msg)=>{if(!ok)throw Error(msg)};
const digest=async data=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",
 new TextEncoder().encode(json(data)))),b=>b.toString(16).padStart(2,"0")).join("");
// One JSON tuple per line. No object keys or executable text are accepted.
async function prepare(problem,settings,previous=null){
 const {d,map}=F.abstract(problem);
 requireThat(map.length,"Enable an action first.");
 requireThat(!previous||previous.version==="blind-flow-2","Start a new search from the old archive first.");
 const {depth,threshold,minimum,complete=false,residuals=[]}=settings;
 // Let the existing engine validate this contract and restore prior history.
 // No submissions or validation rows from the current round are used here.
 const preview=await F.freeze(problem,{depth,threshold,minimum,complete,residuals},previous);
 const prior=F.history(previous);
 const ordinaryPatterns=preview.candidates.filter(c=>preview.origins[json(c.word)].control&&c.word.length)
   .map(c=>json(c.signature));
 const taboo=[...new Set([...ordinaryPatterns,...prior.map(row=>json(row.signature))])].sort().map(s=>JSON.parse(s));
 const anomalies=preview.residual.cases.map(({start,min,limit})=>({start,min,limit}));
 const context={d,minimum,threshold,anomalies};
 // Expose failed operation patterns, never text, validation rows or source IDs.
 const failed=[...new Set((previous?.rounds||[]).flatMap(r=>r.rows.filter(x=>x.cheap||x.pass===false)
   .map(x=>json(x.signature))))].sort().slice(0,12).map(s=>JSON.parse(s));
 const id=await digest(["numeric-proposals-1",context,depth,complete,taboo,failed,preview.probes,previous?.rounds.length||0]);
 const instructions=[
   "Input "+json(context),
   "Use only moves indexed from 0. Start at base.start. Spend cost per move within limit.",
   "Subtract take only when available, then add one give vector. Every possible branch must stay within cap and finish at or above min.",
   "Return only a single JSON array [contract,plans]. Set contract to the string "+json(id)+".",
   "plans is a list of 0 to 8 integer arrays of 1 to 6 move IDs. No names, comments, scores or verdicts. Return fewer if necessary."
 ];
 const ordinary=[...instructions,"Find feasible short procedures."].join("\n");
 const alternate=[...instructions,
   "Use backward reachability. Start at the target interval. Intersect the possible preceding states across every give vector before prepending an action.",
   "Change ordering, resource release or state representation. Check bottlenecks at both bounds. Search separately from ordinary solutions.",
   "A pattern is the set of give minus take directions, divided by each vector's greatest common divisor. Ignore names, sign-preserving scale and repeated directions.",
   "Seek alternatives outside these ordinary or archived patterns: "+json(taboo)+". Change the mechanism of failed patterns: "+json(failed)+".",
   "Never relax a hard limit. Do not predict grades."
 ].join("\n");
 return {id,ordinary,alternate,slots:map.length,
   // Private to the adapter. Never serialize this return object as a prompt.
   decode(text){
     requireThat(typeof text==="string"&&text.length<=4096,"Use a JSON reply of at most 4,096 characters.");
     let x;try{x=JSON.parse(text)}catch{throw Error("Expected a JSON array with a contract and plans.")}
     requireThat(Array.isArray(x)&&x.length===2&&x[0]===id,"This reply belongs to a different contract.");
     requireThat(Array.isArray(x[1])&&x[1].length<=8,"Use up to eight plans per reply.");
     return x[1].map(word=>{
       requireThat(Array.isArray(word)&&word.length>=1&&word.length<=6&&
         word.every(i=>Number.isInteger(i)&&i>=0&&i<map.length),"Use one to six enabled zero-based IDs per plan.");
       return word.map(i=>map[i])
     });
   }
 };
}
async function freeze(problem,settings,previous,replies){
 const key=await prepare(problem,settings,previous);
 requireThat(Array.isArray(replies)&&replies.length===2,"Supply both independent replies.");
 const words=replies.flatMap(key.decode);
 const submissions=[...(settings.submissions||[]),...words];
 requireThat(submissions.length<=16,"Limit the two replies and your own plans to 16 combined.");
 // Keep every occurrence. Ranker sees only compiled operations and measurements.
 return F.freeze(problem,{...settings,submissions},previous)
}
// Optional caller-supplied model adapter. Use a new, isolated context per call.
// The alternate producer never sees the first reply. No transport is implicit.
async function generate(problem,settings,previous,askFresh){
 const key=await prepare(problem,settings,previous);
 const first=await askFresh(key.ordinary);
 const second=await askFresh(key.alternate);
 return freeze(problem,settings,previous,[first,second])
}
const api=Object.freeze({prepare,freeze,generate});
if(node)module.exports=api;else window.BlindPacket=api
})();

