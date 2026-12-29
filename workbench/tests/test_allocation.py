"""Offline, count-only policy tests and archived summary integrity."""
import json
import unittest
from collections import Counter

import allocation_replay as study


class AllocationTests(unittest.TestCase):
    def test_first_two_lists_are_the_only_inputs_to_the_decision(self):
        a=[[0,1,1],[2],[3],[]]
        b=[[0,2],[2],[2],[]]
        history=list(study.histories(a,b))
        self.assertEqual(len(history),16)
        observed,score=history[0]
        self.assertEqual(observed,(2,2,0,1,3,3,2,-1))
        changed=next(iter(study.histories([a[0],[],[],[]],[b[0],[4],[5],[6]])))
        self.assertEqual(changed[0],observed)
        self.assertNotEqual(changed[1],score)
        # After those pilots, only an ordinary follow-up can add group 3.
        self.assertEqual([x[0] for x in score],[30,27,33])
        for method in range(3):
            self.assertTrue(all(0<=s[method][0]<=s[method][1]<=720 for _,s in history))

    def test_selection_can_discover_a_rule_or_keep_a_constant(self):
        left=study.signals([1],[1])
        right=study.signals([1,2],[1])
        low=((1,1),(3,3),(2,3))
        high=((2,2),(1,1),(3,3))
        fit=study.learn([(left,low),(right,high)]*10)
        self.assertEqual(study.act(fit["rule"],left),1)
        self.assertEqual(study.act(fit["rule"],right),2)
        self.assertEqual(study.learn([(left,low)]*19+[(right,high)])["rule"],{"action":1})
        self.assertEqual(study.learn([(left,((1,2),)*3)])["rule"],{"action":0})
        self.assertEqual(study.learn([(left,((1,2),(1,3),(1,1)))])["rule"],{"action":1})
        with self.assertRaises(ValueError):study.learn([])

    def test_both_group_boundaries_are_respected(self):
        rows=[{"model": m,"family": f} for m in ("A","B") for f in ("topic","other")]
        self.assertEqual(study.training_pairs(rows,"A","topic"),[rows[3]])
        self.assertEqual(sorted(x for group in study.FAMILIES.values() for x in group),list(range(40)))

    def test_shipped_data(self):
        d=json.loads(study.OUT.read_bytes())
        self.assertEqual(d["base"],study.qa.digest(study.qa.OUT.read_bytes()))
        self.assertEqual((d["denominator"],len(d["rows"]),len(d["folds"])),(144,320,40))
        seen=set()
        for r,ref in zip(d["rows"],json.loads(study.qa.OUT.read_bytes())["pairs"],strict=True):
            key=(r["model"],r["topic"])
            seen.add(key)
            self.assertEqual(key,(ref["model"],ref["topic"]))
            group=d["families"][r["family"]]
            self.assertIn(r["topic"],group)
            fit=d["folds"][r["model"]+"/"+r["family"]]
            self.assertEqual(fit["trainingHistories"],7*(40-len(group))*16)
            self.assertEqual(sum(r["decisions"]),16)
            self.assertEqual(r["fixed"],r[d["actions"][fit["fixed"]]])
            for k in ("ordinary","vs","split","moreOrdinary","moreVS","fixed","adaptive"):
                new,eligible=r[k]
                self.assertTrue(0<=new<=eligible<=80*144 and new<=ref["groups"]*144)
            for j,k in enumerate(("ordinary","vs"),1):
                self.assertEqual(r[k],[ref["arms"][j][f]*144 for f in ("outside","retained")])
        self.assertEqual(len(seen),320)
        for key,total in {"ordinary": 6634,"vs": 6933,"split": 7147,"moreOrdinary": 112237/16,"moreVS": 114577/16}.items():
            self.assertEqual(sum(x[key][0] for x in d["rows"]),total*144)
        self.assertEqual(Counter((a>b)-(a<b) for r in d["rows"]
                                 for a,b in [(r["adaptive"][0],r["split"][0])]),{1:122,0:113,-1:85})

