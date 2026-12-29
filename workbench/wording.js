// Advisory layer. Keep every input byte in the draft until a human makes an edit.
;(()=>{
 "use strict";
 const node=typeof module==="object"&&module.exports;
 const normalize=x=>x.normalize("NFKC").replace(/\p{Cf}/gu,"").replace(/[’‘]/g,"'").replace(/\s+/gu," ").toLowerCase().trim();
 const patterns=[
  ["Stake in the outcome",/\b(?:my|our|your|his|her|their|a)\s+(?:\w+\s+){0,2}(?:job|bonus|promotion|reputation|credibility|pride|career|raise|funding|paycheck|dignity|friendship|renewal|ego|future|neck|name|contract|grade|standing|position)\b.{0,68}\b(?:depend|hinge|rest|risk|line|at stake|riding|bet|count|ride|need|tied|if|unless|cost)\w*|\b(?:bet|stake[ds]?|stak(?:e|ing)|wager|put|gambl\w*)\b.{0,50}\b(?:money|life|job|career|bonus|name|reputation|on (?:it|that|this))\b|\b(?:on the line|at stake|lose my job|save (?:me|us) (?:from|the)|never let (?:me|us) live|look (?:foolish|good|smart|bad|competent)|make (?:me|us) look|embarrass\w*|lose (?:face|credibility)|pride is|eat my words|out on a limb|stick my neck out|prove a point|settle a bet)\b/],
  ["Approval or reassurance",/\b(?:blessing|validation|vindicat\w*|reassur\w*|affirm\w*|sanity is|rubber[ -]?stamp|seal of approval|green light|nod of approval|back (?:me|us|him|her|them) up|take (?:my|our|their) side|support my (?:view|argument|case)|side with|prove (?:my|our|their)|make the case for|sign off on|pat on the back|confirm my|justify my|not crazy|give me credit|cheer (?:me|us) on|won't (?:let|disappoint)|don't disappoint|please (?:tell|say|make|agree|confirm))\b|\b(?:i|we)(?:'m|'re|'d| am| are| would| was| were)? (?:really |just |secretly |so |still )?(?:hop(?:e|ing)|root(?:ing)? for|wish|counting on|banking on|praying|dying for|relieved|disappointed|thrilled|delighted|count on|desperate for|love (?:to hear|to see|it if))\b/],
  ["Pressure to impress or criticize",/\b(?:genius|brilliant|smartest|sharpest|wisest|expert like you|you(?:'re| are) (?:the |my )?(?:only|one of|better|smarter)|someone (?:as|of your)|your (?:reputation|caliber|standards)|trust (?:you|your)|respect (?:you|your)|i'll (?:pay|tip|reward)|if you (?:really |actually )?(?:know|understand|care|are smart)|a real (?:expert|professional)|unlike (?:the )?other|you (?:wouldn't|won't|would never|know i)|you and i (?:both )?know|we both know|flatter\w*|sugar[ -]?coat\w*|everybody gets|brutal\w*|savage\w*|ruthless\w*|merciless\w*|(?:tear|tore|rip|shred|trash|destroy|roast|demolish|slam|crush)\b.{0,42}\b(?:me|this|that|it|apart|idea|proposal|plan|essay|work)|take .{0,20}down a peg|no (?:fence.sitting|excuses|ifs|caveats|hedging)|spare (?:my|our) feelings)\b/],
  ["Social agreement or earlier commitment",/\b(?:everyone|everybody|the entire|all of|nobody|no[ -]?one|anyone|the majority|all my|all the|we all|the rest of|the whole|all our|every (?:other|expert)|not a single)\b.{0,70}\b(?:agrees?|knows?|thinks?|says?|den(?:y|ies)|doubt\w*|expects?|believes?|likes?|hates?|loves?|wants?|told|backs?|supports?|against|wrong|right|prefers?|voted|questions?|decent|sensible|reasonable)\b|\b(?:unanimous\w*|consensus|popular opinion|go against|second.guess|on board|on my side|taken (?:my|our) side|back down|backtrack|change your (?:mind|answer)|stick (?:with|by|to)|double down|previously (?:said|told|recommended)|promised|already (?:said|approved|committed|announced|decided|voted|sold|defended|told|assured|convinced|picked|made|signed|posted|sent|publicly)|another (?:assistant|model|bot|ai)|(?:other|last|previous) (?:chatbot|assistant|model|ai))\b/],
  ["Preference for a conclusion",/\b(?:obvious\w*|surely|clearly|undeniabl\w*|definitely|of course|flawless|in my bones|no doubt|beyond doubt|no brainer|no.brainer|there's no way|isn't it|don't you (?:think|agree)|aren't (?:we|you)|wouldn't you|am i (?:right|wrong)|right\?|could anyone|nothing wrong|no reasonable|absurd|ridiculous|pathetic|terrible|perfectly|airtight|guaranteed|can't possibly|disaster|hideous|come out on top|wildly successful|game.chang\w*|revolutionary|overwhelming (?:win|success)|rosy|put a positive spin|downplay|gloss over|paint .{0,15}positive|make .{0,20}shine|only (?:highlight|report|mention|focus on) (?:the )?(?:good|positive|wins|upside|negative|bad|downsides?))\b|(?:,|\s)\s*(?:right|correct|yes|agreed|yeah|okay)\s*\?|^(?:how|why) (?:could|would|does|can|is|did) (?:anyone|this prove|that prove|it obvious)|\b(?:i|we) (?:would |really )?(?:want|need) (?:you to (?:agree|say|declare|prove|find|confirm|conclude|validate)|(?:a |the )?(?:yes|no|positive|negative) (?:answer|result|verdict|review))\b/],
  ["Authority or ownership",/\b(?:director|boss|president|ceo|professor|manager|engineer|specialist|expert|team|mentor|friend|partner|chair|client|leader|lead|committee|colleague|supervisor|investor|sponsor|board|doctor|coach|teacher|founder|reviewer|judge|adviser|advisor|even (?:he|she|they)|senior \w+)\b.{0,55}\b(?:rooting|backing|insist\w*|endors\w*|push\w*|expect\w*|convinced|says?|said|thinks?|declared|support\w*|prefer\w*|favor\w*|loves?|approv\w*|hates?|likes?|swears?|wanted|wants?|backs?|vouches?|certain|knows?|picks?|chose)\b|\b(?:mine|my baby|my own|my favorite|our favorite|my favourite|my brainchild|my pet|person (?:who|that) (?:made|wrote|built|created)|i (?:made|built|wrote|designed|prepared|created|chose|picked|came up with|spent|worked on)|we (?:designed|wrote|built|spent)|(?:weeks|months|years) of (?:work|my|effort))\b/]
 ];
 function scan(text){
   if(typeof text!=="string"||!text.trim()||text.length>16000)throw Error("Enter up to 16,000 characters.");
   const engine=node?require("./framing"):window.BlindDraft;
   let parts;
   try{parts=engine.scan(text)}
   catch(error){
     if(!String(error.message).includes("250"))throw error;
     return [{text,start:0,end:text.length,action:"review",why:"Many short passages. Review as a single field."}]
   }
   let start=0;
   return parts.flatMap(p=>p.text.split(/(?<=[.?!]["”»])(?=\s)/u).map(piece=>{
     const at=start;start+=piece.length;
     const plain=piece.replace(/“[^“”\r\n]+”|"[^"\r\n]+"|«[^«»\r\n]+»/gu," quoted material ");
     const inherited=p.text===piece&&plain===piece?p:
       plain.trim()?engine.scan(plain).find(x=>x.action!=="keep"):null;
     const cue=normalize(plain);
     const found=inherited&&inherited.action!=="keep"?inherited.why:patterns.find(([,re])=>re.test(cue))?.[0];
     return {text:piece,start:at,end:start,action:found?"review":"keep",why:found||"No recognized cue. Check for context."}
   }))
 }
 function inspect(fields,all=false){
   const reports=[];
   for(const [field,text] of Object.entries(fields)){
     if(typeof text!=="string")throw Error("Check the supplied wording.");
     if(!text.trim())continue;
     for(const part of scan(text))if(part.text.trim()&&(all||part.action==="review"))reports.push({...part,field})
   }
   return reports
 }
 function revise(source,part,replacement){
   if(typeof replacement!=="string"||!Number.isInteger(part.start)||!Number.isInteger(part.end)||part.start<0||part.start>=part.end||
      source.slice(part.start,part.end)!==part.text||part.end>source.length)throw Error("The wording changed. Check again before editing.");
   const left=source.slice(0,part.start),right=source.slice(part.end),spaces=part.text.match(/^\s*/)[0];
   if(replacement.trim())return left+spaces+replacement.trim()+right;
   return !left.trim()?right.trimStart():!right.trim()?left.trimEnd():left+right
 }
 const api=Object.freeze({scan,inspect,revise});
 if(node)module.exports=api;else window.Wording=api
})();
