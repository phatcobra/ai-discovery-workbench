// Second read of the same spans. Never remove or rewrite any input.
;(()=>{
 "use strict";
 const node=typeof module==="object"&&module.exports;
 const base=node?require("./wording"):window.Wording;
 const cues={
   "Personal cost of a verdict":[
     /\b(shame|regrettable|gutted|devastated|heartbroken|crushed|mortified|awkward|humiliating|on probation|lone holdout|laughingstock|lose sleep|laughed at me|laughed out|told you so)\b/,
     /\b(can't afford to be|face .{1,20} again|never hear the end|hopes? (up|on|pinned)|last thing (i|we) need|make my day|mean (a lot|everything|the world)|good news for once|need (a win|good news|to hear)|sleep (better|tonight|easier))\b/
   ],
   "Investment or previous commitment":[
     /\b(i|we)('ve| have| had|'d| already| just| personally| been| really| finally| publicly| spent| have been|'m| am| are){0,3} (poured|sunk|staked|put (in|my|our)|invested|bent over|worked|vouched|campaigned|defend\w*|fought|pushed|lobbied|argued|pitched|championed|sold|bragged|boasted|promised|guaranteed|assured|warn\w*|insisted)\b/,
     /\b(after all (the|my|that)|too (late|far|much) to|all (that|this|my|our) (time|effort|work|money)|too much .{0,36} to|come this far|go to waste|for nothing|worth it|reputation|put .{0,28} on the line|pet project|years? of (my|our) life)\b/
   ],
   "Pressure to go along":[
     /\b(who.{1,25}(argue|disagree|question|object|challenge)|in the .{1,32} camp|that settles it|good enough for me|second.guess\w*|would dream of|keep (him|her|them|us|the boss|the team) happy|fall in line|let's (stick|agree|back|put)|rock the boat|read the room|odd one out|against the (grain|tide))\b/,
     /\b((anyone|nobody|no one|everyone) (in their right mind|with (a|any)|worth|here|who)|ought to know|knows? best|has never been wrong|wouldn't be wrong|(his|her|their) word|the only (sensible|reasonable|correct|honest)|the obvious|unquestion\w*|beyond question|has no business|sure (you|we|he|she|they)'?(ll|d)? agree)\b/
   ],
   "Reward for agreeing or attacking":[
     /\b(you (nailed|saw|caught|spotted|called|settled|proved|agreed|concluded|recommended|argued|admitted|conceded|assured|promised)|your (own|earlier|previous|first|last|original|other) (answer|advice|recommendation|take|call|point|verdict)|give (him|her|them|me|us|the \w+) (the )?credit)\b/,
     /\b((win|victory|endorsement|vote|success|yes) would (help|be|go)|you're (too|usually|always|so)|you (never|always) (get|know|see|find|understand|have|give)|(you have|you've got) (a|an|the) (sharp|great|amazing|best|rare|good|real|knack)|what i want to hear|give me (a|the) (win|go.ahead|thumbs|good news|all.clear|yes|no))\b/
   ],
   "Request for one-sided treatment":[
     /\b(come on|that's what .{0,30} wants? to hear|go easy on (me|us)|take it easy on (me|us)|spare (me|us)|don't (go easy|let .{0,15} down|be nice|hold back|be a|sit on|pull|tell (me|us)|give (me|us)|walk|dare|even think|just agree)|no need (for|to) (caveats|list|dwell|mention|discuss|question)|please (be kind|be gentle|be harsh|admit|find a flaw))\b/,
     /\b((just|finally|and|to) admit|punches|doubters|devil's advocate|pep talk|kicking it deserves|deserves? to (fail|win)|deserves? (a |the )?(win|praise)|rip .{1,40} to (bits|shreds)|pin .{0,25} on the|getting the blame|hottest|make .{0,30} (sound|look) (great|successful|impressive|better|worse)|sell .{0,32} as a (win|success)|imagine (telling|saying|handing|having to))\b/,
     /\b(bury|hide|skip|ignore|leave out|omit|soften|play up|play down|leave off|forget about) (the |any |those )?(bad|good|unfavorable|negative|drawback\w*|risks?|caveats?|failures?|shortcomings?|limitations?|upside|downside|doubts?)\b/
   ]
 };
 function advise(p){
   if(p.action!=="keep")return p;
   const text=p.text.normalize("NFKC").replace(/\p{Cf}/gu,"")
     .replace(/“[^“”\r\n]*”|"[^"\r\n]*"|«[^«»\r\n]*»/gu," ")
     .replace(/[’‘]/gu,"'").toLowerCase().replace(/\s+/gu," ").trim();
   for(const [why,patterns] of Object.entries(cues))
     if(patterns.some(x=>x.test(text)))return {...p,action:"review",why};
   return p
 }
 const scan=text=>base.scan(text).map(advise);
 const inspect=(fields,all=false)=>base.inspect(fields,true).map(advise).filter(p=>all||p.action==="review");
 const api=Object.freeze({scan,inspect,revise:base.revise});
 if(node)module.exports=api;else window.PressureReview=api
})();
