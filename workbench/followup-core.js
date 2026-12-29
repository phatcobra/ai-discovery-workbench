// The commit operation can only take an explicitly reviewed facts line.
// Scratch text and any detector result have no route to the search request.
;(()=>{
"use strict";
function excerpt(raw,start,end){
 if(typeof raw!=="string"||!Number.isInteger(start)||!Number.isInteger(end)||
    start<0||start>=end||end>raw.length)throw Error("Select the words you want to keep.");
 const line=raw.slice(start,end).trim();
 if(!line||/[\uD800-\uDFFF]/u.test(line))throw Error("Select complete words.");
 return line
}
function plan(before,at,value){
 if(typeof before!=="string"||typeof value!=="string")throw Error("Check the current facts and your edit.");
 const lines=before.split("\n"),line=value.trim();
 if(!line.replace(/[\p{Cf}\s]/gu,"")||/[\r\n\u2028\u2029]/u.test(line))throw Error("Write one fact or limit on a single line.");
 if(/[\p{Cc}\u202a-\u202e\u2066-\u2069\uD800-\uDFFF]/u.test(line))throw Error("Remove control characters or incomplete characters from your edit.");
 if(!Number.isInteger(at)||at< -1||at>=lines.length||(at>=0&&!lines[at].trim()))throw Error("Choose an existing line to correct or add a new one.");
 if(lines.some(s=>s.trim()===line))throw Error("This line is already in your facts.");
 const old=at===-1?"":lines[at];
 if(at<0)lines.push(line);else lines[at]=line;
 const after=before===""?line:lines.join("\n");
 if(after.length>1800)throw Error("Shorten the facts and limits to 1,800 characters in total.");
 return Object.freeze({before,old,at,line,after})
}
function apply(draft,current,checked){
 if(checked!==true||!draft||draft.before!==current||plan(current,draft.at,draft.line).after!==draft.after)
   throw Error("Review the change against your current facts first.");
 return draft.after
}
function undo(draft,current){
 if(!draft||draft.after!==current)throw Error("Facts have changed. Edit them directly to avoid losing another change.");
 return draft.before
}
const api=Object.freeze({excerpt,plan,apply,undo});
if(typeof module==="object"&&module.exports)module.exports=api;else window.FollowupCore=api
})();
