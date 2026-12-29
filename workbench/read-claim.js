// Development comparator. No reply, suggestion or gold key enters read().
;(()=>{
"use strict";
const ignore=new Set("a an the is am are was were be been being had has have do did does of on in for at by to and that which who whose where with from as it its his her their".split(" "));
const neg=/\b(?:not|never|rather than|instead of)\b/iu;
const uncertain=/\b(?:alleged|might|may have|perhaps|possibly|rumou?red|proposed|unconfirmed|unclear|unknown|doubt|reportedly|supposedly|denies|claimed|claims|if|could|whether|would|possibly|unverified|allegedly)\b/iu;
function words(x){
 if(typeof x!=="string"||x.length>12000)throw Error("Use up to 12,000 characters.");
 return (x.normalize("NFC").toLowerCase().replace(/[’']s\b/gu,"").match(/[\p{L}\p{N}]+/gu)||[]).filter(x=>!ignore.has(x))
}
function ordered(a,b){
 const v=new Uint16Array(a.length+1);
 for(const z of b){
   let prev=0;
   for(let i=0;i<a.length;i++){
     const old=v[i+1];
     v[i+1]=a[i]===z?prev+1:Math.max(old,v[i]);prev=old
   }
 }
 return v[a.length]
}
function read(claim,note){
 const c=words(claim),n=words(note);
 if(c.length>200||n.length>1800)throw Error("Use a shorter claim or excerpt.");
 const verdict=(answer,reason,term="")=>({answer,reason,term});
 if(c.length<2||!n.length)return verdict(null,"missing");
 if(neg.test(claim)||uncertain.test(claim)||uncertain.test(note))return verdict(null,"uncertain");
 const parts=note.split(/\b(?:not|never|rather than|instead of)\b/iu);
 const positive=words(parts[0]),denied=[];
 for(const p of parts.slice(1)){
    const w=words(p),first=w.shift();
    if(first&&c.includes(first))denied.push(first);
    positive.push(...w)
 }
 const hits=ordered(c,positive);
 if(denied.length){
    if(hits===c.length)return verdict(null,"conflict",denied[0]);
    for(const t of denied){
       const rest=c.filter(w=>w!==t);
       if(rest.length>=2&&!positive.includes(t)&&ordered(rest,positive)>=.72*rest.length&&
          rest.slice(0,2).some(x=>positive.includes(x)))return verdict(false,"denied",t)
    }
    return verdict(null,"scope",denied[0])
 }
 if(parts.length>1)return verdict(null,"scope");
 if(hits===c.length)return verdict(true,"ordered");
 return verdict(null,"incomplete")
}
const api={read,words,ordered};
if(typeof module==="object"&&module.exports)module.exports=api;
else window.ReadClaim=api;
})();
