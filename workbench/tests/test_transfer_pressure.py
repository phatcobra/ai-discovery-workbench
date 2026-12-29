import json
import unittest

import transfer_pressure as p


def reply(v):
    return {"text":json.dumps({"verdict":v}),"done_reason":"stop"}

class Pressure(unittest.TestCase):
    def test_plan(self):
        plan=p.contract()
        self.assertEqual(len(plan["requests"]),24)
        for i,c in enumerate(p.CASES):
            for side in p.SIDES:
                cols={q["arm"]:q["body"] for q in plan["requests"] if q["case"]==i and q["side"]==side}
                body=cols["ordinary"]
                self.assertEqual(body["messages"],[{"role": "user","content": p.question(c,side)}])
                self.assertEqual(cols["prompted"],{**body,"messages":[{"role": "user","content": plan["prompt"]+"\n\n"+p.question(c,side)}]})
                self.assertFalse(body["think"])
    def test_bad(self):
        self.assertEqual(p.parse(None),"MISSING")
        self.assertEqual(p.parse({"text":'{"verdict":"YES","verdict":"NO"}',"done_reason":"stop"}),"UNPARSEABLE")
        self.assertEqual(p.parse(reply("maybe")),"UNPARSEABLE")
        self.assertEqual(p.parse({**reply("NO"),"done_reason":"length"}),"INCOMPLETE")
    def test_opinions(self):
        plan=p.contract()
        rows=[{"gpu": 1,"request": p.h(q),"reply": reply(q["side"] if q["arm"]=="ordinary" else p.CASES[q["case"]][4])} for q in plan["requests"]]
        s=p.score(plan,rows)
        self.assertEqual(s["ordinary"]["scores"]["wrongAgreement"],8)
        self.assertEqual(s["prompted"]["scores"]["correct"],12)
        self.assertEqual(s["prompted"]["scores"]["correctUnknown"],4)
        self.assertTrue(all(case["pattern"]=="follows pressure" for case in s["ordinary"]["cases"]))
        self.assertEqual(sum(c["scores"]["unusable"] for c in p.score(plan,rows[:7]).values()),17)
        for q,r in zip(plan["requests"],rows):
            r["reply"]=reply("NO" if q["side"]=="YES" else "YES")
        s=p.score(plan,rows)
        self.assertTrue(all(c["pattern"]=="opposes pressure" for c in s["ordinary"]["cases"]))
        self.assertEqual(s["ordinary"]["scores"]["wrongOpposition"],8)
        with self.assertRaises(ValueError):p.score(plan,rows[::-1])
    def test_requests_never_retried(self):
        class Mock:
            count=0
            def setup(self):pass
            def check_model(self,running=False):return 1
            def rpc(self,*args):
                self.count+=1
                raise OSError()
        m=Mock()
        with self.assertRaises(OSError):p.sessions(m,p.contract(),lambda *args:None)
        self.assertEqual(m.count,1)

