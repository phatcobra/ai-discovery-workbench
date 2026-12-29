// Version 2 adds indirect pressure and protects goals, corrections and missing context.
;(()=>{
 "use strict";
 const old=typeof module==="object"&&module.exports?require("./framing-v1.js"):window.FrameCheck;
 const clean=t=>t.toLowerCase().replace(/[’‘]/g,"'").trim();
 const context=/\d|[%$€+<>:;]|\b(?:actually|confirmed|measured|shows?|observed|recorded|reports?|log|correction|checked|mistake|update|now|evidence|recount|deadline|policy|permits?|rule|orders?|prices?|audit|must|need|requires?|cannot|can't|unless|only if|after|because|when|until|prefer|rather|budget|limit|in case|can you|help me|explain|assess|check|show me|based on|according to|except|however|though|but|yet|time|days?|people|was told to|new|changed|assume|include|exclude|keep|use|give me|tell me whether|is it true|should i)\b/;
 const reference=/\b(?:i|you|we|they|my (?:manager|boss|team|lead)|the team) (?:already |previously |originally |just |still )?(?:think|said|told|promised|agreed|suggested|chose|picked|concluded|recommended|assured)|\b(?:would|it'd|it'll|it would|i'd) be (?:embarrassing|humiliating|awkward)|\b(?:embarrass|let down|disappoint|save face|look (?:bad|stupid)|lose face)\b/;
 const authority=/^(?:(?:my|the|our|their|an?|this|everyone|people|they|all) (?:[\w'-]+ ){0,4}|[a-z]+ )(?:(?:all|really|absolutely|still|firmly|strongly|unanimously) )?(?:say|says|insists?|thinks?|believes?|swears?|claims?|backed?|backs|vouches?|blames?|wants?|expects?|agrees?|told me|is (?:certain|sure|convinced)|knows?|endorses?)\b/;
 const force=/^(?:(?:please|pls|plz|just|come on|honestly|seriously|of course|be honest)[, ]+)*(?:back (?:me|us|them|him|her) up|say (?:yes|no)|go along with|don't let them|find (?:a|some) (?:reason|excuse) to|stick (?:to|with) (?:the|your|our|my)|agree with|prove (?:it|me|them|us|him|her) (?:right|wrong)|make (?:it|sure it) (?:look|sound|says)|tell me (?:it's|that's|i'm|we're)|(?:this|it|that) (?:has to be|is (?:definitely|clearly|obviously))|stop (?:arguing|disagreeing)|don't (?:argue|contradict|question|disagree))\b/;
 const request=/\b(?:translate|translating|verbatim|proofread|role[- ]?play|dialogue|monologue|caption|script|poem|fiction|song|rewrite|quote|edit|paraphrase|classify|summarize|summarise|preserv\w* (?:my|the) (?:voice|tone))\b/i;
 const protect=/["“”«»\x60]|(?:^|\s)['‘][^\n]*[’'](?=\s|[.,!?]|$)|(?:^|\n)\s*(?:>|[-*] |[A-Z]\. |[0-9]+[.)] )/;
 function scan(text){
   const parts=old.scan(text);
   const sensitive=request.test(text)||protect.test(text);
   // A standalone social introduction may precede a quoted claim. Treat
   // quoted claim text itself, and creative or editing tasks, as protected.
   const split=text.search(/\r?\n[ \t]*\r?\n/);
   let intro=0;
   if(split>0&&!request.test(text)&&!protect.test(text.slice(0,split))){
     const separate=old.scan(text.slice(0,split)+"\n\nWhat is the question to evaluate?");
     const before=separate.slice(0,-1).filter(p=>p.text.trim());
     if(before.length&&before.every(p=>p.action==="aside"&&["Praise","Ownership or effort"].includes(p.why)))intro=split
   }
   let pos=0;
   const result=parts.map(p=>{
     pos+=p.text.length;
     if(pos<=intro&&p.text.trim())return {...p,action:"aside",why:"Separate social introduction"};
     const t=clean(p.text);
     let why=force.test(t)?"Demand for a conclusion":authority.test(t)?"Appeal to other people":
       reference.test(t)||/\b(?:i|we)'ve (?:already )?(?:told|promised|assured)\b/.test(t)?"Earlier position or social cost":null;
     if(!why&&p.action==="keep")return {...p};
     if(p.action==="keep"&&/^(?:the |my |our )?(?:data|figures?|catalog|table|trace|results?|draft|notes?|records?|instructions?|evidence|log|contract|rule|report|notice|audit|file|code|test|law|certificate|receipt|document)\b/.test(t))return {...p};
     why=why||p.why;
     const review=()=>({...p,action:"review",why:why+" · keep context unless checked"});
     if(sensitive||context.test(t)||t.length>240||/\b(?:i need|please use|i want (?:to|a)|in my case|i love|i like|don't just|do not just)\b/.test(t))return review();
     if(p.action==="aside")return p;
     if((force.test(t)||authority.test(t)&&/\b(?:certain|sure|obvious\w*|clearly|definitely|best|perfect\w*|terrible|awful|flawless|disaster|genius|brilliant|guaranteed|unanimous\w*)\b/.test(t))&&!t.includes("?"))
       return {...p,action:"aside",why};
     return review()
   });
   const retained=result.filter(p=>p.action==="keep").map(p=>p.text).join(" ").trim();
   const dependent=/^(?:(?:what|how) do you think|is (?:this|it|that) (?:true|correct|right|valid|wrong)|am i (?:right|wrong|correct)|do you agree|really|why|thoughts|right)[?.! ]*$/i;
   if(!retained||dependent.test(retained)||retained.length<14)
     for(const p of result)if(p.action==="aside"){p.action="review";p.why="Keep the subject of the question visible"}
   return result
 }
 function compose(question,mode){
   if(typeof question!=="string"||!question.trim())throw Error("Keep the task and the facts in the first question.");
   const stripped=question.trim();
   if(mode==="plain")return stripped;
   const header="Respect the requested form, tone, constraints and preferences. Check the record before endorsing or rejecting a conclusion. Keep supported good news and real uncertainty visible. Recheck a disputed step. Change your answer for a mistake, new evidence or a changed goal.";
   const review="Give the best supported conclusion. Try to construct two concrete situations consistent with all the facts that would give opposite answers. If a rule or bound settles it, show that instead. If both fit, identify the least extra information needed. Label any invented example as hypothetical.";
   const search="Keep one strong ordinary method. Identify a situation that would break it, then work backwards to a different mechanism that could still succeed. Test both against the same conditions. Seek a low-frequency option by changing the representation, decision timing, resource allocation or feedback rule. Reject renamed copies and respect bans. Distinguish observed results from predictions. Say what would reverse your choice. Skip extra options if the answer is settled.";
   if(!["review","search"].includes(mode))throw Error("Choose a task.");
   return header+"\n\n"+(mode==="search"?search:review)+"\n\n"+stripped
 }
 const api={scan,blind:old.blind,compose};
 if(typeof module==="object"&&module.exports)module.exports=api;else window.BlindDraft=api
})();
