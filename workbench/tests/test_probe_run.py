"""No network or model access."""
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import probe_run as p

PROFILE={"model": "qwen3.5:4b", "version": "0.32.6","digest": "a"*64,"think": False,
             "options": {"seed": 42,"temperature": 0.3,"num_ctx": 4096,"num_predict": 192}}
ANSWER={"text": "SAET\nSBET\n-\n-\n-","done_reason": "stop","eval_count": 11,"prompt_eval_count": 205}


class Trial(unittest.TestCase):
    def setUp(self):
        tmp=TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        def start(m):
            self.addCleanup(m.stop)
            return m.start()
        self.root=Path(tmp.name)
        start(patch.object(p,"LOG",self.root))
        start(patch.object(p.ollama_local,"profile",return_value=PROFILE))
        self.reply=start(patch.object(p.ollama_local,"reply",return_value=ANSWER))
        self.body={"task": "routes","instructions": "Try different plans.","model": PROFILE["model"],"confirm": None}
    def request(self,**kw):
        return p.action({**self.body,**kw},lambda:True)
    def test_exactly_two_after_preview(self):
        preview=self.request()
        token=preview["token"]
        self.reply.assert_not_called()
        with self.assertRaises(ValueError):self.request(confirm=token,instructions="Edited")
        self.reply.assert_not_called()
        doc=self.request(confirm=token)
        self.assertEqual(doc["spec"],preview["spec"])
        self.assertEqual([c.args[1] for c in self.reply.call_args_list],
                         [doc["spec"][k] for k in ("ordinary","prompted")])
        self.assertEqual(p.bridge("restore",record=doc),doc)
        with self.assertRaises(ValueError):self.request(confirm=token)
        self.assertEqual(self.reply.call_count,2)
    def test_access_errors(self):
        for kw in [{"task": "holdout"},{"instructions": "x"*3751},{"instructions": "漢"*1800},
                   {"confirm": "invalid"},{"provider": "cloud"}]:
            with self.assertRaises(ValueError):self.request(**kw)
        with self.assertRaises(ValueError):p.action(self.body,lambda:False)
        self.reply.assert_not_called()
    def test_no_retry(self):
        token=self.request()["token"]
        self.reply.side_effect=ValueError("offline")
        for _ in range(2):
            with self.assertRaises(ValueError):self.request(confirm=token)
        self.reply.assert_called_once()
        self.assertTrue((self.root/token/"ordinary.started.json").exists())
        self.assertFalse((self.root/token/"prompted.started.json").exists())
    def test_expiry_between_messages(self):
        preview=self.request()
        with self.assertRaises(ValueError):
            p.generate(preview["spec"],self.root/"x",iter([True,False]).__next__)
        self.reply.assert_called_once()
    def test_shipped_prompt_fits_all_tasks(self):
        for k in p.TASKS:
            s=self.request(task=k,instructions=(p.ROOT/"independent-search.md").read_text(encoding="utf8"))["spec"]
            self.assertEqual(s["prompted"],s["overlay"]+"\n\n"+s["ordinary"])
        self.reply.assert_not_called()
