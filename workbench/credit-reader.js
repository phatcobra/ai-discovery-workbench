// An English credit reader. The public entry point accepts only a question and note.
;(()=>{
"use strict";
const patterns={
 director:["director|director of the film","directed|helmed|co-directed|written and directed|produced and directed|directed and written","directed|helmed|co-directed"],
 producer:["producer|production","produced|co-produced|executive produced|directed and produced|written and produced|produced and directed","produced|co-produced"],
 composer:["composer|music|score|soundtrack","composed|scored|written and composed","composed|scored","(?:music|soundtrack|score)(?: (?:was )?(?:written|composed|provided))? by"],
 author:["author|writer","authored|written|co-written|penned","wrote|authored|penned|co-wrote","(?:book|novel|story|novella|series|poem|play|memoir|biography|trilogy|work|collection|comic|essay|fiction|fantasy|mystery|thriller|publication|manga|romance|stories|poems) by"],
 screenwriter:["screenwriter|screenplay|script","written|co-written|scripted|written and directed|directed and written|written and produced","scripted|wrote the (?:script|screenplay)|co-wrote the screenplay","(?:screenplay|script)(?: (?:was )?(?:written|penned))? by"],
 editor:["editor|editing","edited|co-edited","edited|co-edited","editing by"],
 photographer:["photographer|photography|photos","photographed|shot","photographed|shot","(?:photos|photography|photographs) by"],
 organizer:["organizer|organiser","organi[sz]ed|coordinated","organi[sz]ed|coordinated"],
 designer:["designer|design","designed","designed","design by"],
 tester:["tester|testing","tested","tested","testing by"],
 researcher:["researcher|research","researched","researched","research by"],
 translator:["translator|translation","translated","translated","translation by"],
 reviewer:["reviewer|review","reviewed","reviewed"],
 engineer:["engineer|engineering","engineered","engineered"],
 manager:["manager|project manager","managed","managed"],
 lead:["lead|leader","led","led"]
};
const roles=Object.keys(patterns);
const norm=s=>(s.normalize("NFC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu)||[]).join(" ");
function parse(question){
 if(typeof question!=="string"||question.length>700)throw Error("Use a short question.");
 const match=/^who (?:is|was) (?:the )?([a-z]+) (?:of|for|on) (.+?)\??$/i.exec(question.trim());
 if(!match)return null;
 const role=match[1].toLowerCase().replace("organiser","organizer");
 return roles.includes(role)?{role,subject:match[2]}:null
}
const part=String.raw`(?:\p{Lu}[\p{L}\p{M}’'\-]+|\p{Lu}\.)`;
const names=new RegExp(part+"(?: +(?:(?:de|del|van|von|der|la|da|di|dos|du|al|le) +){0,2}"+part+"){1,5}","gu");
const intro=/^(?:(?:The|A|An|In|By|Film|Director|Producer|Author|Writer|Composer|Screenwriter|Editor|Designer|Photographer|Researcher|Organizer|Tester|Dr|Mr|Mrs|Ms|Professor|British|American|English|Canadian|French|German|Australian|Italian|Spanish|Indian|Japanese|Chinese|Irish|South|Korean|Academy|Award|Best|Finally|Meanwhile|Later|Although|While|When|After|Before|At|On|For|With|As|According|First|Originally)\.?\s+)+/u;
const flags=/\b(?:not|never|neither|denied|denies|incorrectly|mistakenly|rumou?r\w*|falsely|uncertain|unclear|unconfirmed|unverified|uncredited|disputed|alleged\w*|doubt\w*|supposedly|if|could|may have|might|possibly|intended|proposed|would|expected|considered|planned|instead|rather than|replaced|disagree\w*|unknown|believe\w*|thinks?|insists?|hopes?|reportedly|claim(?:s|ed)?|says?|should|without|suggest\w*)\b|n['’]t\b/iu;
const conjunction=/^\s*(?:and|&|or|,)\s*$/i;
const grammar={};
for(const [k,[label,passive,active,by]] of Object.entries(patterns)){
 const left="(?:\\b(?:"+passive+")\\s+by|\\b(?:"+label+")\\s*(?:[=:–—-]|is|was)"+(by?"|\\b"+by:"")+")";
 grammar[k]=[new RegExp(left+"\\s*(?:(?:its|the|a|an|debutant|known|renowned|acclaimed|film|writer|novelist|author|director|filmmaker|playwright|poet|co-producer|producer|journalist|composer|screenwriter|historian|award-winning)\\s+){0,3}$","iu"),
   new RegExp("^\\s+(?:(?:also|jointly|personally|originally)\\s+)?(?:"+active+"|(?:is|was|served as|acted as) (?:the )?(?:"+label+"))\\b","iu")]
}
function extract({role,subject,note}){
 if(!roles.includes(role))throw Error("Choose a role.");
 if(typeof subject!=="string"||subject.length>500||!norm(subject))throw Error("Supply a work or project title.");
 if(typeof note!=="string"||note.length>12000)throw Error("Keep the note under 12,000 characters.");
 const [left,right]=grammar[role];
 const title=norm(subject),whole=" "+norm(note)+" ";
 const anchored=whole.includes(" "+title+" ");
 const hits=[],bindings=[],unique=new Map();
 for(const match of note.matchAll(names)){
   const value=match[0].replace(intro,"").replace(/['’]s$/,"");
   const key=norm(value);
   if(!key.includes(" ")||key===title||(" "+title+" ").includes(" "+key+" "))continue;
   const start=match.index+match[0].indexOf(value),end=start+value.length;
   const prev=note.slice(Math.max(0,start-140),start),after=note.slice(end,end+130);
   const before=left.exec(prev),active=right.exec(after);
   let link=before?.[0]||active?.[0]||"";
   const last=hits.at(-1);
   if(!link&&last?.link&&conjunction.test(note.slice(last.end,start)))link="shared";
   const entry={value,start,end,link:link.trim()};
   hits.push(entry);
   if(entry.link){bindings.push(entry);unique.set(key,entry)}
 }
 const guarded=flags.test(note);
 const first=hits[0]?.value??null,bound=bindings[0]?.value??null;
 const reason=!anchored?"title":!bound?"role":guarded?"caution":unique.size!==1?"multiple":"found";
 return {first,bound,proposal:reason==="found"?bound:null,reason,hits,bindings}
}
const api={extract,parse,norm,roles};
if(typeof module==="object"&&module.exports)module.exports=api;else window.RoleEvidence=api;
})();
