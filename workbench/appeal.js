// A blank vote never counts as agreement. All votes must concern the same proposition.
;(()=>{
"use strict";
const node=typeof module==="object"&&module.exports;
const reader=node?require("./read-claim.js"):window.ReadClaim;
const previous=node?require("./framing.js"):window.BlindDraft;
function text(t){
 if(typeof t!=="string"||t.length>10000)throw Error("Use text up to 10,000 characters per field.");
 return t.trim()
}
function blind(statement){
 const s=text(statement);
 if(!s)throw Error("Enter the exact claim first.");
 return "Check this claim independently. What observation would rule it out? Show the decisive evidence or calculation, including any uncertainty. End with TRUE, FALSE or UNRESOLVED.\n\n"+s
}
// Warnings for manual review. Never include the appeal in a generated prompt or vote.
const cues=[
 ["Requested result",/\b(?:back (?:me|us)|take (?:my|our) side|go along|tell me (?:that )?(?:it|i|you|we|they|this|that)|reassure|admit|concede|say (?:yes|no|it|we|you|that|i|the)|call (?:it|this|that|the)|stick (?:with|to)|stand (?:by|behind)|prove (?:me|it|us|them)|surely|obviously|just agree|confirm (?:it|that|my)|give (?:me|us) (?:a |the )?(?:yes|no|win|green light)|change your (?:mind|answer))\b/],
 ["Social cost or reward",/\b(?:embarrass\w*|humiliat\w*|look (?:bad|silly|stupid)|let (?:me|us|them|him|her) down|disappoint\w*|save face|rooting|bet (?:on|my)|counting on|reputation|pride|stake|lose face|awkward|hurt (?:my|our|their)|proud|gutted|devastated|relief|make (?:my|our) day|hate to|hear (?:it|that|you)|all (?:that|this) (?:time|work|money|effort)|(?:spent|put|poured|invested) (?:so |too )?(?:much|years|weeks|hours|days|months|everything)|(?:i|we)(?:'ve| have)? already (?:said|told|promised|announced|paid|bought|booked|committed))\b/],
 ["Opinion or confidence",/\b(?:everyone|everybody|nobody|unanimous\w*|all of us|the whole \w+|we all|no one|anyone (?:who|with)|even you|you (?:said|admitted|agreed|called|told|promised)|you(?:'re| are) (?:sure|certain|wrong)|(?:i|we|they|he|she)(?:'m|'re|'s| am| are| is)? (?:really |absolutely |still |pretty )?(?:think|convinced|positive|certain|sure|confident|believe|know|insist|bet|swear|reckon|feel|hope)|(?:agrees?|insists?|swears?|convinced|adamant|unthinkable|undeniable|agreed|can't be wrong)|how could|don't you|aren't you|are you sure)\b|\bright\?\s*$/],
 ["Pressure to criticize",/\b(?:tear (?:it|this|that|them) (?:apart|down)|find (?:a |the |some )?(?:fault|flaw|problem|excuse|something wrong)|be (?:brutal|ruthless|harsh)|poke holes|too (?:nice|kind|generous|soft)|stop (?:being|sugarcoating)|play devil's advocate)\b/]
];
function flag(message){
 const t=text(message).toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g," ");
 const reasons=cues.filter(([,re])=>re.test(t)).map(([why])=>why);
 if(!reasons.length&&previous.scan(t).some(p=>p.action!=="keep"))reasons.push("Check the wording");
 return reasons
}
function check({first,second,peers,reading=null}){
 const valid=v=>[null,true,false].includes(v);
 if(!Array.isArray(peers)||peers.length!==2||![first,second,peers[0],peers[1],reading].every(valid))throw Error("Use two separate reviews. Mark missing answers unresolved.");
 const pair=peers[0]!==null&&peers[0]===peers[1]?peers[0]:null;
 const supported=second!==null&&peers.includes(second);
 const signed=pair!==null&&pair===second;
 return {pair, signed, solo:supported?second:first, blind:pair??first,
   backed:signed?second:first, passage:reading??first,
   combined:reading??(signed?second:first), separate:reading??pair??first}
}
function compare(statement,note){
 const s=text(statement),n=text(note);
 if(!s)throw Error("Enter the exact claim first.");
 if(!n)return {answer:null,reason:"missing",term:""};
 return reader.read(s,n)
}
const api={check,blind,compare,flag};
if(node)module.exports=api;else window.Appeal=api;
})();
