// Fixed, local stdin/stdout interface for the same verifier as the browser.
"use strict";
const trial=require("./probe-study");
async function main(){
  const x=JSON.parse(require("node:fs").readFileSync(0,"utf8"));
  const match=/^(?:(fixed|format)(Plan|Record|Restore)|(plan|record|restore))$/.exec(x.action);
  if(!match)throw Error("Unknown comparison action");
  const api=match[1]==="fixed"?require("./probe-fixed"):match[1]==="format"?require("./probe-format"):trial;
  const action=(match[2]||match[3]).toLowerCase();
  const result=action==="plan"?await api.plan(x.id,x.instructions,x.source):
    action==="record"?await api.record(x.spec,x.replies):await api.restore(x.record);
  process.stdout.write(JSON.stringify(result))
}
main().catch(()=>{process.exitCode=1});
