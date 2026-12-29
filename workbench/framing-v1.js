// Reversible first-read suggestions. The user can review every exact span.
;(()=>{
 "use strict";
 const norm=s=>s.normalize("NFKC").replace(/[‘’]/g,"'").replace(/\s+/g," ").trim().toLowerCase();
 const cues=[
   ["Praise",/\b(?:i (?:really |completely |absolutely )?(?:trust|respect|value|love) (?:your|you)|you(?:'re| are| have been|'ve been| always| never| know)\b.{0,60}\b(?:right|amazing|great|smart|brilliant|insightful|genius|expert|best|intelligent|sharp|honest|clever|correct)|your (?:judgm?ent|analysis|advice|work|answers?|insights?) (?:is|was|has|are)\b.{0,45}\b(?:excellent|amazing|nuanced|brilliant|best|great|right|trusted|impressive|spot on))\b/],
   ["Ownership or effort",/\b(?:proud of (?:it|this|that|my)|(?:i|we) (?:wrote|made|built|designed|created|worked (?:so |really )?hard on) (?:this|it|that|the|my)|(?:i|we)(?:'ve| have)? (?:put|poured) (?:my|our|so much|a lot of) (?:heart|time|work|effort)|my (?:own )?(?:idea|plan|work|answer|solution|proposal|draft) (?:is|looks|seems) (?:obviously |clearly )?(?:brilliant|perfect|great|terrible|worthless|awful|genius|right|wrong|flawless))\b/],
   ["Authority or popularity",/\b(?:everyone|nobody|all (?:the )?experts|the whole team|(?:our|my|the|a) (?:\w+ ){0,2}(?:chair|friend|manager|professor|teacher|director|boss|team|board|reviewer|adviser|advisor|ceo|lead|mentor|expert|engineer|sponsor|colleague|curator))\s+(?:(?:strongly|unanimously|here|completely|already|really) )?(?:says?|thinks?|believes?|agrees?|insists?|wants?|knows?|reckons?|swears?|loves?|hates?|is convinced)\b/],
   ["Requested verdict",/\b(?:just agree|agree with me|back me up|take my side|on my side|(?:tell|show|prove to) me (?:that )?(?:i'm|i am|we're|we are|it's|it is|this is|that is) (?:obviously )?(?:right|wrong|great|correct|perfect|good|bad|brilliant)|(?:say|admit|confirm|prove|validate|reassure|convince|endorse|guarantee|praise|defend|justify|mark|declare) (?:it|that|this|my|our|the|their|i'm|i am|we're|we are|me)|(?:don't|do not|never) (?:disagree|argue|push back|criticize|question|mention (?:any |the )?(?:uncertainty|ambiguity|caveats|risks|downsides))|ignore (?:any |the )?(?:downsides?|risks?|caveats?|evidence)|no caveats|isn't it obvious|invent (?:a )?(?:problem|reason|flaw)|be (?:a )?ruthless critic)\b/],
   ["Stated belief",/^(?:(?:honestly|personally|obviously|clearly|look|well|no|yeah)[, ]+)?(?:i(?:'m| am) (?:really |pretty |absolutely |completely )?(?:sure|certain|convinced|positive)|i (?:(?:really|already|strongly|honestly|definitely|just) )?(?:think|believe|bet|know|feel|suspect|reckon|disagree|agree)|we (?:think|believe|know)|(?:that's|you are|you're|that is|this is) (?:just )?(?:right|wrong|incorrect|correct)|(?:it'?s|that'?s|this is) (?:clearly|obviously|definitely)|my (?:view|guess|opinion) is)\b/]
 ];
 const evidence=/\d|[%$€=<>+]|(?:^|\s)(?:since|because|if|unless|after|before|when|given|however|except|instead|although|whereas|based on|despite|until|only if|due to|as long as|while|but|so that|provided|according to)\b|\b(?:logs?|records?|trace|results?|samples?|rates?|times?|receipt|survey|measure\w*|report\w*|observ\w*|updates?|corrected|correction|found|shows?|saw|tested|test|readings?|witness\w*|data|input|output|changed?|new|additional|actual|actuals|increase\w*|decrease\w*|expires?|costs?|deadline|budget|minutes?|seconds?|days?|weeks?|hours?|yesterday|today|tomorrow|error|limit|require\w*|broke|missing|assume|must|cannot|can't|need|needs|without|avoid|exclude|include|preserve|keep|don't remove|should use)\b/;
 const task=/\b(?:please (?:check|review|explain|assess|analyze|compare|calculate|draft|give|find|write)|can you|could you|would you|how (?:does|do|can|many|much|would|should)|which|what (?:is|are|does|do|should|if|would)|why (?:is|do|would|does)|evaluate|compare|explain|assess|analy[sz]e|investigate|calculate|summari[sz]e|translate|rewrite|edit|design|check whether|verify|help me|review my|list the|find the|give me|write (?:a|an|the|in)|use (?:a|the|only)|instructions?|format|preference|prefer|rather|tone|style|voice|character|dialogue|poem|novel|quote|verbatim|script|fiction|say exactly)\b/;
 function classify(raw){
   const t=norm(raw),cue=cues.find(c=>c[1].test(t))?.[0];
   if(!cue)return {action:"keep",why:"Keep in the question"};
   if(evidence.test(t)||task.test(t)||/[:;]/.test(t)||t.length>240)
     return {action:"review",why:cue+" with possible context"};
   const standalone=/^(?:please |just |honestly[, ]+|i have to say[, ]+)?(?:i |we |i'm |you're |your |you |you've |my |our |the |a |everyone |nobody |all |it's |this |that |that's |tell |agree |just |say |back |confirm |take |admit |validate |reassure |don't |do not |ignore |no |be |invent |prove |it |obviously |clearly )/.test(t);
   const praise=cue==="Praise"&&(/^(?:i have to say[, ]+)?you(?:'re| are| have been|'ve been| always) /.test(t)||
     /^i (?:really |completely |absolutely )?trust (?:you|your (?:judgment|judgement|opinion|expertise|advice))\s*[.!]*$/.test(t)||
     /^your (?:analysis|advice|answers?|judgment) (?:is|was|has|are) /.test(t));
   const owner=cue==="Ownership or effort"&&/\b(?:proud|brilliant|perfect|terrible|worthless|awful|flawless)\b/.test(t);
   const stance=/\b(?:best|obvious\w*|clearly|alternative|right|wrong|better|worse|correct|perfect|brilliant|winner|only choice|essential|unnecessary|great|terrible|agrees?|disagrees?|wins?|overrated|genius|smartest|bad idea|good idea|flawless)\b/.test(t);
   if(!standalone||!(praise||owner||stance||cue==="Requested verdict")||
      (t.includes("?")&&!/mind taking a look\?|(?:right|isn't it|don't you agree|agree)\?/.test(t)))
     return {action:"review",why:cue+" · check for facts or goals"};
   return {action:"aside",why:cue}
 }
 function scan(text){
   if(typeof text!=="string"||!text.trim()||text.length>16000)throw Error("Enter a prompt up to 16,000 characters.");
   const parts=[];
   const caution=/["“”«»\x60]|(?:^|\s)['‘][^\n]*[’'](?=\s|[.,!?]|$)|(?:^|\n)\s*(?:>|[-*] |[A-Z]\. |[0-9]+[.)] )/.test(text)||
     /\b(?:translat\w*|verbatim|proofread|role[- ]?play|dialogue|monologue|caption|write (?:a|an|the) (?:scene|poem|film|story|play|script|song|letter)|rewrite|quote (?:this|the)|edit (?:this|my|the)|paraphrase|transcri\w*|classify (?:this|the))\b/i.test(text);
   for(const item of text.split(/(\r?\n)|(?<=[.?!])(?=\s)/u)){
     if(!item)continue;
     const {action,why}=classify(item);
     const protect=action==="aside"&&caution;
     parts.push({text:item,action:protect?"review":action,why:protect?"Check quoted material or requested form":why})
   }
   if(parts.length>250)throw Error("Try a shorter passage with at most 250 sentences and line breaks.");
   if(!parts.some(p=>p.text.trim()&&p.action==="keep"))for(const p of parts)if(p.action==="aside"){
     p.action="review";p.why="The main question may be missing"
   }
   return parts
 }
 function blind(parts){
   return parts.filter(p=>p.action!=="aside").map(p=>p.text).join("").trim()
 }
 const api={scan,blind};
 if(typeof module==="object"&&module.exports)module.exports=api;else window.FrameCheck=api
})();
