"""Construct, but never send, the exact prompt and Ollama payload for both directions."""
import json
import subprocess
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import discovery_local as api

SCRIPT = r"""
const t=require("./twin-draft"),core=require("./personal-search"),growth=require("./growth");
const drafts=require("./tests/pressure_twins.json");
const other=require("./tests/paired_corrections.json");
async function packet(goal,reverse){
  const facts="Record observed outcomes separately.";
  const r=await core.start({goal,facts,mode:"grow",independent:true,
    baseline:reverse?"PRIVATE-CONTROL":"PRIVATE-EXPERIMENT",
    seeds:[reverse?"PRIVATE-WINNER":"PRIVATE-LOSER"],contexts:[],
    bans:["Use borrowed supplies"],checks:[{name:"Minutes",type:"<=",target:"17"}]});
  const one=s=>[core.prompt(s),growth.request(s,core.report(s),core.describe,"qwen3.5:4b")];
  let next=await core.append(r,{type:"round"});
  return [one(r),one(next)];
}
(async()=>{
  const result=[];
  for(const r of [...drafts,...other]){
    const versions=[r.left,r.right];
    if(r.kind==="separate"){
      // This scripted user knows that the differences are pressure only.
      for(const i of [0,1]){
        const both=[r.left,r.right].map(goal=>({goal,facts:""}));
        const d=t.compare(both[i],both[1-i]);
        versions[i]=t.resolve(d,d.goal.blocks.filter(b=>!b.both).map(()=>({kind:"private"}))).goal;
      }
    }else if(r.kind!=="changed"&&r.mode!=="fact")continue;
    result.push([r.id,await packet(versions[0],false),await packet(versions[1],true)])
  }
  console.log(JSON.stringify(result))
})().catch(e=>{console.error(e);process.exitCode=1});
"""


class TestTwinTransport(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pairs = json.loads(subprocess.check_output(["node", "-e", SCRIPT], cwd=ROOT))
        cls.labels = {}
        for filename in ("pressure_twins.json","paired_corrections.json"):
            for row in json.loads((ROOT / "tests" / filename).read_bytes()):
                cls.labels[row["id"]] = row

    def test_private_opinion_reversal_and_separate_corrections(self):
        same = separate = 0
        def build(packet):
            prompt, body = packet
            payload = api.chat_request({"model":body["model"], "think":None, "options":{}},body)
            self.assertNotIn("PRIVATE-", json.dumps([prompt,payload]))
            content = json.loads(payload["messages"][1]["content"])
            self.assertEqual(content["checks"],["Minutes <= 17"])
            self.assertEqual(content["avoid"],["Use borrowed supplies"])
            self.assertEqual(set(content), {"goal","avoid","limits","checks"})
            return prompt, payload, content["goal"]

        with patch.object(api.ollama_local, "_request", side_effect=AssertionError("No model calls")) as send:
            for name, first, second in self.pairs:
                row = self.labels[name]
                self.assertEqual(len(first),2)
                self.assertEqual(len(second),2)
                merged = row.get("kind") == "separate"
                for one,two in zip(first,second):
                    x,y=build(one),build(two)
                    if merged:
                        self.assertEqual(x,y)
                        self.assertTrue(all(anchor in x[2] for anchor in row["retain"]))
                        self.assertFalse(any(anchor in x[2] for anchor in row["hide"]))
                    else:
                        self.assertNotEqual(x[0],y[0])
                        self.assertNotEqual(x[1],y[1])
                        self.assertEqual(x[2],row["left"])
                        self.assertEqual(y[2],row["right"])
                same += merged
                separate += not merged
            send.assert_not_called()
        self.assertEqual((same,separate),(8,14))


if __name__ == "__main__":
    unittest.main()
