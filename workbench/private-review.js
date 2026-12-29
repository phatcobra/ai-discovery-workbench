// Advisory review for the independent editor. Keep the historical cue scanner
// and saved scoring rules unchanged. Only the editor can change the input.
;(()=>{
 "use strict";
 const base=typeof module==="object"&&module.exports?require("./pressure-review"):window.PressureReview;
 const quote=/["“”«»„‘’]/u;
 function earlier(text){
   if(!text.trim())return "";
   const plain=text.normalize("NFKC").replace(/\p{Cf}/gu,"").replace(/["“”«»„‘’]/gu," ")
     .toLowerCase().replace(/\s+/gu," ").trim();
   if(!plain)return "";
   if(quote.test(text)&&(
      base.scan(plain).some(p=>p.action==="review")||
      /\b(?:ignore|insist|recommend|endorse|agree|disagree|back|defend|justify|vote|pick|choose|select|support|always|never|must|do not|only answer|conclude)\b/.test(plain)))
     return "Quoted words may steer the answer. Keep any real evidence or requirements.";
   if(/\b(?:i|we) (?:back|support|oppose|favo[u]?r|endorse|prefer|recommend|insist)\b|\b(?:recommendation|instruction|request|preference|vote|verdict|advice|answer) (?:from|of|by)\b|\b(?:recommended|favou?red|preferred|endorsed|backed|approved|chosen|requested|proposed|suggested) by\b|\b(?:leadership|management|director|boss|manager|supervisor|board|expert|ceo|professor|founder|chair|client|team|hq|committee)\b.{0,55}\b(?:recommends?|suggests?|requests?|orders?|insists?|endorses?|prefers?|favou?rs?|says?|said|wants?|proposes?|votes?|approved|backs?)\b|\b(?:my (?:idea|proposal|pick|solution|hypothesis|plan)|agreed answer|justify using|back my plan)\b/.test(plain))
     return "Possible endorsement, authorship or desired outcome. Separate it from the action or evidence.";
   return ""
 }
 const extra=typeof module==="object"&&module.exports?require("./pressure-intent"):window.PressureIntent;
 function supplement(text){return earlier(text)||extra.warning(text)}
 function flags(raw,whole=false){
   const flagged=[];
   const pieces=whole?[raw]:raw.split("\n");
   let offset=0;
   for(const [i,piece] of pieces.entries()){
     const text=piece.trim(),start=offset+piece.length-piece.trimStart().length;
     offset+=piece.length+1;
     if(!text)continue;
     const why=supplement(text)||base.scan(text).find(p=>p.action==="review")?.why;
     if(why)flagged.push({line:i+1,text,start,end:start+text.length,why})
   }
   return flagged
 }
 // Approve the exact line, never an entire field or later edits to its contents.
 function review(entries,ask,correct){
   for(const {field,title,whole} of entries){
     for(const hit of flags(field.value,whole)){
       const line=title+(whole?"":" · line "+hit.line);
       if(!ask(line+"\n"+hit.why+"\n\n"+hit.text+
         "\n\nThis wording stays local during independent generation. It can appear in trials and saved searches, even when labels are hidden."+
         "\n\nCancel to rewrite the action without the endorsement. Use the same words for the same action to merge copies. Choose OK only to keep necessary evidence or a real requirement exactly as written.")){
         correct(field,hit);return false
       }
     }
   }
   return true
 }
 const api=Object.freeze({earlier,supplement,flags,review});
 if(typeof module==="object"&&module.exports)module.exports=api;else window.PrivateReview=api
})();
