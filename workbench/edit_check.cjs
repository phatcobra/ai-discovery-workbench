"use strict";
const {compare,parse}=require("./edit-pairs.js"),{read}=require("./read-claim.js");
const assert=require("node:assert/strict");
const count=(a,b)=>[...a].filter(x=>b.has(x)).length;
function directs(q,note){
 const a=read(q,note).answer;
 return [a===null?0:a?1:-1,+!/\bnot\b/iu.test(note),count(parse(q).word,parse(note).word)]
}
function rows([cs,es]){
 const singles=cs.map(q=>es.map(n=>directs(q,n)));
 const out={singles};
 if(cs.length!==2||es.length!==2)return out;
 const [a,b]=cs,[x,y]=es;
 const t=compare(a,b,x,y);
 assert.ok(t.simple===Math.sign(t.overlap[0][0]+t.overlap[1][1]-t.overlap[0][1]-t.overlap[1][0]));
 for(const [u,v,p,r,f] of [[b,a,x,y,-1],[a,b,y,x,-1],[b,a,y,x,1]]){
   const z=compare(u,v,p,r);
   for(const k of ["independent","simple","rich","total"])assert.ok(t[k]===z[k]*f)
 }
 function paired(j){
   const f=singles.map(([a,b])=>Math.sign(a[j]-b[j]));
   return f[0]===-f[1]?f[0]:0
 }
 assert.ok(paired(2)===t.independent);
 out.votes={reader:paired(0),cue:paired(1),independent:t.independent,simple:t.simple,rich:t.rich};
 out.bothTied=!t.first&&!t.second;
 return out
}
if(require.main===module){
 const input=JSON.parse(require("node:fs").readFileSync(0,"utf8"));
 process.stdout.write(JSON.stringify(input.map(rows)))
}
module.exports={rows};
