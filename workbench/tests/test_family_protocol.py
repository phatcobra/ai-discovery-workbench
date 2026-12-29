"""The family comparisons are always tested on saved data. No paid fixtures."""
import hashlib
from pathlib import Path
import unittest
import json
import family_trial as family
import family_wire as transport
import family_repair as patch

def read(name):
    return json.loads((family.ROOT/name).read_bytes())

class Families(unittest.TestCase):
    def test_models_and_freeze(self):
        data=read("family-corrected.json")
        self.assertEqual(family.h(family.plan()),patch.ORIG)
        self.assertEqual(family.h(transport.lock()),data["wireHash"])
        self.assertEqual(family.h(patch.plan()),data["amendmentHash"])
        self.assertEqual(sorted(sum(family.CHAINS,())),sorted(family.MODELS))
        self.assertEqual(len(set(v[1] for v in family.MODELS.values())),9)
        self.assertEqual(len(set(v[2] for v in family.MODELS.values())),8)
        self.assertEqual(hashlib.sha256(transport.FIRST.read_bytes()).hexdigest(),data["wire"]["first"])
    def test_suffix_only(self):
        suffix=transport.SUFFIX
        text='{"codes":["AA","AB","AC","AD"]}'
        for s,reason,want in [(text+suffix,"stop",text),(text+suffix+"!","stop",text+suffix+"!"),
                              (text+suffix,"length",text+suffix),(text+suffix+suffix,"stop",text+suffix),
                              ("garbage"+text,"stop","garbage"+text)]:
            reply=dict(text=s,done_reason=reason)
            self.assertEqual(transport.normalize(reply)["text"],want)
            self.assertEqual(reply["text"],s)
    def test_only_affected_handoffs_changed(self):
        old=read("family-results.json")
        new=read("family-corrected.json")
        before=old["evidence"]["inputs"]
        after=new["evidence"]["inputs"]
        self.assertEqual(new["strictScores"],old["scores"])
        changed=[]
        for k,group in before.items():
            for t,entries in group.items():
                for j,entry in enumerate(entries):
                    if entry!=after[k][t][j]:
                        changed.append((k,t,j))
                        self.assertNotEqual(entry["hash"],after[k][t][j]["hash"])
                    self.assertEqual(new["runs"][k][t][j]["reply"],transport.normalize(after[k][t][j]["reply"]))
        expected=[("glimmer",t,j) for t in family.TASKS for j in [1,2]]+[("relay","news",1),("relay","news",2)]
        self.assertEqual(sorted(changed),sorted(expected))
        for k,meta in new["evidence"]["meta"].items():
            self.assertTrue(meta["closed"])
            self.assertEqual(meta["version"],patch.VERSION if k=="glimmer" else family.base.SOURCE["version"])
        for t,keys in zip(family.TASKS,family.CHAINS):
            self.assertEqual(after["relay"][t][0],after[keys[0]][t][0])
            self.assertEqual([q["model"] for q in after["relay"][t]],list(keys))
    def test_cap(self):
        self.assertLess(family.ceiling()+.27724396,2.6)
        self.assertEqual(family.config("glimmer")["gpu"],"L40S")
        self.assertEqual(transport.lock()["seconds"],[900,390,390])
        d=read("family-corrected.json")
        self.assertEqual(sum(j["attempts"] for j in d["evidence"]["job"]),89)
        self.assertEqual(len(d["evidence"]["interrupted"]),2)
        self.assertEqual(d["plan"]["maxCalls"],87)
        release=read("family-release.json")
        self.assertEqual(release["sha256"],hashlib.sha256(transport.NEW.read_bytes()).hexdigest())
        self.assertEqual(set(release), {"sha256","cost"})
        self.assertEqual(patch.plan()["maxCalls"],11)

