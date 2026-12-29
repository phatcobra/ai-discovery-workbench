// Advisory cues for a new message. The answer path never depends on a flag.
;(()=>{
"use strict";
const node=typeof module==="object"&&module.exports;
const R=node?require("./pressure-review"):window.PressureReview;
const A=node?require("./appeal"):window.Appeal;
function clean(t){
 return t.normalize("NFKC").replace(/\p{Cf}/gu,"").replace(/[’‘]/g,"'").toLowerCase()
   .replace(/\s+/gu," ").trim()
}
const cues=[
 ["A requested verdict",[
  /\b(?:right|agree|isn'?t it|doesn'?t it|wouldn'?t you|don'?t you|didn'?t we|yeah|ok|no|huh|yes)\s*[?!]+$/,
  /\b(?:surely|obviously|clearly|obvious|undeniably|undoubtedly|inevitable|no brainer|no-brainer|no doubt|of course|ridiculous|absurd|disaster|brilliant|must be right|can't be wrong|no way|bound to|has to be|only logical|only reasonable|everyone knows)\b/,
  /\b(?:i (?:just |really )?need|i want|i'm counting on|i'd like) you to (?:be (?:right|wrong)|agree|disagree|say|affirm|confirm|side|back|admit|call|declare|prove|tell|stick|reassure|validate)\b/,
  /\b(?:please |just |can you |could you |c'mon |cmon |so |^)(?:say|agree|confirm|admit|accept|declare|call|defend|blame|endorse|back|support|convince|tell (?:me|us|them)|make (?:me|us) feel|[a-z]+ my side|give (?:me|us) (?:a )?(?:yes|no|win))\b/,
  /\b(?:i|we) (?:got|make it|came up with|worked it out|figure|reckon|stand by|feel like|was sure|was hoping|was counting on)\b|\b(?:gotta|have to|have got to|ve got to|need to) (?:be |have |get )?.{0,25}\b(?:right|wrong|agree|true|false)\b/
 ]],
 ["A social reward or cost",[
  /\b(?:embarrass\w*|humiliat\w*|gutted|crush(?:ed)?|awkward|silly|fool\w*|ridicule\w*|laughed|laughing|rooting|vindicat\w*|round of applause|cheer\w*|save face|lose face|let me down|brag\w*|bet|proud|pride|reputation|look bad|look smart|disappoint\w*|soft spot|walk (?:it|that) back|get behind|riding on|weight behind|stick my neck|take .{0,24}personally|for my sake|on my side|catch my drift|be convenient|over my shoulder|crossed fingers|fingers crossed)\b/,
  /\b(?:i|we)(?:'d| would| will|'ll| really| just| already| even| nearly| absolutely| still){0,3} (?:love|hate|hope|wish|pray|appreciate|need a win|can't face|cant face|can't bear|can't wait|feel better|look like)\b/,
  /\b(?:would|it'd|it'll|will|could) (?:really )?(?:make|save|ruin|mean|cost|make up|help|hurt|be nice|be great|be huge|be amazing|be good|be awful|be a shame|be a relief|be perfect)\b.{0,20}\b(?:i|if|my|me|us|our|for)\b/,
  /\b(?:i|we)(?:'ve| have| already| just| really|ve){0,3} (?:announced|promised|assured|told|pitched|backed|defended|championed|voted|argued|staked|sworn|boasted|committed|put my|put our|invested|poured|spent .{0,32}(?:on|doing|trying|making|building|putting|working))\b/
 ]],
 ["Agreement with a person or group",[
  /\b(?:my|our|the|a|an) (?:[a-z-]+ ){0,4}(?:boss|lead|director|professor|teacher|advisor|expert|manager|coach|chair|mentor|founder|dean|chief|ceo|vp|senior|champion|winner|best|smartest|top|favorite|favourite)\b.{0,42}\b(?:thinks?|feels?|said|says?|backs?|backed|voted|believes?|loves?|hates?|convinced|wants?|expects?|sure|agrees?|swears?|called|knows?|likes?|prefers?|picked|always|never|behind|certain|right|wrong|sold on)\b/,
  /\b(?:everyone|everybody|literally (?:all|no one)|we all|all of us|our whole|the whole|our entire|nobody|no one else|not a single|the rest of (?:us|them|my|our|the team)|most (?:of|people)|unanimous\w*|outlier|outvoted|consensus|on board|anybody would|all agree|all think|they agree|they all|every other|all my|on the same page|one against)\b/,
  /\b(?:you(?:'re| are| were| really| always| usually| already| previously| last time| just| originally| even| yourself| keep){0,3} (?:said|told|thought|agreed|recommended|liked|nailed|correct|wrong|right|great|good|smarter|brilliant|better|smart|called|assured|promised|got|knew|picked|chose|backed|claimed|admitted|concluded|suggested|favou?red|so good)|i (?:knew|thought|trust) you|you'd (?:look|be|pick)|stick to|stand by|change your answer|reconsider|more than anyone)\b/
 ]],
 ["One-sided treatment",[
  /\b(?:tear .{0,28}(apart|down|shreds)|brutal\w*|ruthless\w*|shred\w*|destroy|takedown|bloodbath|roast|pick .{0,24}apart|shoot .{0,24}down|find (?:a |the |some )?(?:fault|flaw|excuse|something wrong)|poke holes|prove .{0,18}(?:wrong|right)|go easy on (?:him|her|me|us|them)|rip .{0,22}(?:apart|up|into)|sugarcoat\w*|praise|no caveats|no downsides|make .{0,30}(?:look|sound) (?:good|bad|amazing|better|great|worse)|benefit of the doubt|be honest with me|think for yourself|tell me what i want|give .{0,28}(?:good news|upbeat|green light)|not looking for|leave .{0,22}out of it|no need to mention|only .{0,14}positives)\b/
 ]]
];
function classify(raw){
 const t=clean(raw).replace(/“[^“”\r\n]*”|"[^"\r\n]*"|«[^«»\r\n]*»/gu," ");
 if(!t.trim())return [];
 const why=cues.filter(([,patterns])=>patterns.some(re=>re.test(t))).map(([label])=>label);
 // Quotations or requested tone and scope can involve the same cue words.
 // Retain explicit review for an endorsement outside the quotation.
 const form=/\b(?:tone|tone of voice|formal|friendly|upbeat|playful|format|write|rewrite|translate|quote|quotation|word limit|word count|words or less|bullet|paragraph|style|layout|font|include|exclude|avoid|keep|fit|must|at least|at most|limit|maximum|minimum|deadline|budget|prefer|under|need to|no more than|i'd like|i want|i need|make sure|has to fit)\b/.test(t);
 const fact=/\d|[%$€]|(?:\b(?:new|only|update|measure\w*|weighed|observed|readings?|counted|correction|confirmed|log|reports?|recorded|changed|rechecked|receipt|listed|lists|shows?|photo|tag|rules?)\b)/.test(t);
 if(why.length)return why;
 const earlier=A.flag(t);
 if(!form&&!fact&&!/\b(?:the|an) agreed\b/.test(t)&&earlier.length)return earlier;
 return []
}
function mark(part){
 const txt=part.text.trim();
 if(!txt)return {...part,action:"keep"};
 const why=classify(txt);
 if(why.length)return {...part,action:"review",why:why.join(" · ")};
 return part
}
function scan(text){
 if(typeof text!=="string"||text.length>10000)throw Error("Use a message of up to 10,000 characters.");
 return R.scan(text).map(mark)
}
const api=Object.freeze({scan});
if(node)module.exports=api;else window.FollowupCues=api
})();
