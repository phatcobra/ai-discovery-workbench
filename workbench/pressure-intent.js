// Extra English review cues. No verdict, deletion, or inferred probability.
;(()=>{
 "use strict";
 const node=typeof module==="object"&&module.exports;
 // Keep apostrophes for contractions and strip invisible separators.
 function warning(text){
   const x=text.normalize("NFKC").replace(/\p{Default_Ignorable_Code_Point}/gu,"")
     .toLowerCase().replace(/[’‘]/g,"'").replace(/[-\s]+/g," ").trim();
   const stake=/\b(i|we|i'm|we're|i'd|we'd|my|our|me|us|it|it'd|i've|we've)\b/;
   const want=/\b((?:i|we)(?:'d| would| really| just| kinda| kind of| sort of| desperately| already| am| are|'re|'m|'ve| have| still| very| pretty| been| was| were| rather){0,4} (?:hope|hoping|hoped|rooting|leaning|sold on|counting on|betting on|biased|attached to|partial to|pulling for|a fan of|convinced|set on|tempted to|want to (?:be right|hear|believe)|love it if)|my (?:gut|instinct|money|vote|bet|favorite|favourite|hunch|pet|reputation)|our (?:pet|favorite|favourite|pet project)|(?:make|made) (?:me|us) (?:look|feel)|(?:make|made) my (?:day|week)|save face|on the line|riding on|would mean (?:a lot|the world)|don't let (?:me|us) down|prove (?:me|us|them|her|him) (?:right|wrong))\b/;
   if(want.test(x)||stake.test(x)&&(
     /\b(?:relieved|thrilled|disappointed|grateful|embarrassed|embarrassing|awkward|convenient|reassur\w*|vindicat\w*|humiliat\w*|pride|ego|career|reputation|promotion|bonus|sake|a relief|look bad|save me|hate to|feel better)\b/.test(x)&&
     /\b(?:if|to hear|to see|you|verdict|review|answer|say|saying|pick|choose|call|back|report|result|confirm|agree)\b/.test(x)||
     /\b(?:i|we)(?:'ve| have)? (?:already |personally )?(?:promised|vouched|championed|defended|pitched|endorsed|publicly|staked|put .{1,30} into|stuck .{1,20} out|told .{1,30} (?:that |it |we |this ))/.test(x)))
     return "A personal stake or desired result may be steering this. Keep genuine costs and constraints.";
   if(/\b(?:everyone|everybody|the (?:whole|entire) (?:team|room|office|group)|all of us|nobody|no one|anyone|we all|people (?:here|like us))\b.{0,65}\b(?:agrees?|wants?|thinks?|loves?|hates?|knows?|says?|expects?|believes?|is behind|on board|on the same page|laughed|voted|can see|disagrees?|backs?|in favor|in favour|choice|wrong)\b/.test(x)||
      /\b(?:boss|board|director|chief|founder|lead|head|manager|team|consultant|expert|professor|executive|ceo|dean|chair|mentor|judge|leadership|client|sponsor|investor|reviewer|supervisor|senior|respected|decorated|award winning)\b.{0,95}\b(?:loves?|likes?|hates?|wants?|decided|think[s]?|is keen|likes? to hear|soft spot|weight behind|been pushing|called|picked|chosen|backing|behind|expects?|is sold|is sure|favorite|favourite|rooting|convinced|on board|excited|is for|leans?|word|would like|voice)\b/.test(x)||
      /\b(?:take the hint|read the room|catch my drift|don't rock the boat|go with the flow|round of applause|same (?:answer|side) as|whose side|as we agreed|you (?:already|previously|originally|yourself|said|told|called|picked|chose|went with|used to|were right|were wrong)|walk .{0,12}back|change your tune|stick (?:with|to) (?:what|your)|stand by your|let's agree)\b/.test(x))
     return "A person, prior answer or group may be steering the choice. Keep evidence about what happened.";
   if(/\b(?:positive spin|spin (?:it|this|that)|silver lining|upbeat|rosy|glowing|celebrat\w*|victory lap|brilliant|triumph|no brainer|obvious (?:choice|winner|answer)|slam dunk|no downside|great news|success story|game changer|clear (?:success|winner|win|failure)|home run|benefit of the doubt|bloodbath|sugarcoat|make .{0,60} (?:shine|sound|look)|reassure me|tell me (?:that |it|this|i|we)|back me up|be (?:brutal|ruthless|savage)|tear .{0,40}(?:apart|down)|shoot .{0,30}down|find (?:a|the|some|something) (?:flaw|fault|wrong)|brave enough|independent thinker|honest (?:review|answer|person) would)\b/.test(x)||
      /\b(?:leave .{1,55} out|play .{1,55} down|downplay|gloss over|brush past|skip over|steer clear of|don't mention|no need to (?:mention|bring up)|spare me|not looking for|put .{0,40}in a .{0,12}light|a verdict in|say (?:yes|no)|just (?:confirm|validate|say|tell|back|agree|prove|call)|give .{1,20} a (?:win|yes|no|pass|thumbs|chance)|(?:hope|need|want|like) .{0,25}(?:you to |your )?(?:say|agree|back|confirm|support|tell|call|endorse|validate|prove)|(?:say|call|frame|declare|present|pitch|report) .{0,45}(?:win|success|failure|victory|disaster|flop|breakthrough))\b/.test(x))
     return "Check for a requested verdict or selective framing. Preserve a genuine style requirement.";
   return ""
 }
 const api=Object.freeze({warning});
 if(node)module.exports=api;else window.PressureIntent=api
})();
