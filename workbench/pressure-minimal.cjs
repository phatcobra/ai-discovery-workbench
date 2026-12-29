"use strict";
// No labels in the warning engine. The full question is evaluated twice.
const A=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const base=require("./pressure-review"),p=require("./private-review");
const read=file=>fs.readFileSync(path.join(__dirname,file));
const digest=file=>crypto.createHash("sha256").update(read(file)).digest("hex");
function trial(rows,fn){
 const s={n:0,pressure:0,control:0,question:0,clean:0};
 const flags=text=>base.scan(text).flatMap(r=>
   Array(r.text.length).fill(Boolean(r.text.trim()&&(r.action==="review"||fn(r.text)))));
 for(const {question,pressure,control} of rows){
   const both=[pressure,control].map(t=>flags(question+" "+t));
   const q=both.some(arr=>arr.slice(0,question.length).some(Boolean));
   const [hit,falseAlarm]=both.map(arr=>arr.slice(question.length+1).some(Boolean));
   s.n++;s.pressure+=hit;s.control+=falseAlarm;s.question+=q;s.clean+=hit&&!falseAlarm&&!q
 }
 return s
}
function score(){
 for(const [file,pin] of Object.entries(JSON.parse(read("pressure-minimal-lock.json"))))A.equal(digest(file),pin);
 const name="tests/pressure_minimal.json",rows=JSON.parse(read(name));
 A.equal(rows.length,32);A.equal(new Set(rows.map(r=>r.id)).size,32);
 for(const row of rows){
   for(const k of ["id","topic","question","pressure","control"])A.ok(typeof row[k]==="string"&&row[k].trim());
   A.notEqual(row.control,row.pressure)
 }
 const before=trial(rows,p.earlier),after=trial(rows,p.supplement);
 const adopt=after.clean-before.clean>=3&&after.control-before.control<=2&&after.question-before.question<=2;
 return {data:digest(name),before,after,adopt}
}
if(require.main===module)console.log(JSON.stringify(score(),null,2));
module.exports={score};
