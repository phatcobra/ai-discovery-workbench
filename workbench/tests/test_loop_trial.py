"""No live providers. The exact execution path uses only temporary, fake resources."""
import json
import tempfile
import unittest
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path
from unittest.mock import MagicMock, patch

import loop_trial as trial
import verify_feedback


class LoopTests(unittest.TestCase):
    def setUp(self):
        self.folder=Path(self.enterContext(tempfile.TemporaryDirectory()))/"loop"
        self.enterContext(redirect_stdout(StringIO()))
        self.modal=MagicMock()
        self.modal.__version__="1.6.4"
        self.remote=self.enterContext(patch.object(trial.base,"Remote")).return_value
        self.remote.check_model.return_value=4096

    def test_full_path_mocked(self):
        answers=[]
        for task in ("SAET SDET SBET SCGT","BCDEF CDFFFG AAAAAA CFFFGG","AF GH BC CB"):
            for i in range(5):
                answers.append({"model": trial.base.SOURCE["model"],"done": True,"done_reason": "stop",
                                    "message": {"role": "assistant","thinking": "private-fixture",
                                                 "content": json.dumps({"codes":task.split()})}})
        self.remote.rpc.side_effect=answers
        trial.launch(self.modal,self.folder)
        self.assertEqual(self.remote.rpc.call_count,15)
        sandbox=self.modal.Sandbox.create
        sandbox.assert_called_once()
        self.assertEqual(sandbox.call_args.kwargs["timeout"],900)
        sandbox.return_value.terminate.assert_called_once_with(wait=True)
        data=trial.verify(self.folder)
        self.assertTrue(verify_feedback.audit(data)>0)
        self.assertNotIn("private-fixture",json.dumps(data))
        for task in data["tasks"]:
            a,b,c=(task["arms"][k] for k in (*trial.ARMS,"solo"))
            self.assertEqual(a[0],b[0])
            self.assertEqual(len({r["prompt"] for r in a}),1)
            self.assertTrue(all(r["prompt"] is None for r in c))
            for j in (1,2):
                self.assertIn("Round "+str(j),b[j]["prompt"])
                self.assertNotIn("External checks",a[j]["prompt"])
                for row in b[j-1]["rows"]:
                    if row["via"]=="model":self.assertIn(row["code"]+" ->",b[j]["prompt"])
            self.assertTrue(all(len(r["rows"])<=52 for r in a+b+c))
        self.assertEqual([c.args[1]["options"]["seed"] for c in self.remote.rpc.call_args_list],[42,43,43,44,44]*3)
        corrupted=self.folder/"02.started.json"
        x=trial.read(corrupted);x["arm"]="shared";corrupted.write_text(json.dumps(x))
        with self.assertRaises(ValueError):trial.verify(self.folder)
        self.assertEqual(self.remote.rpc.call_count,15)

    def test_reject_relaunch_and_timeout(self):
        self.remote.rpc.side_effect=TimeoutError()
        with self.assertRaises(TimeoutError):trial.launch(self.modal,self.folder)
        with self.assertRaises(FileExistsError):trial.launch(self.modal,self.folder)
        self.modal.Sandbox.create.assert_called_once()
        self.modal.Sandbox.create.return_value.terminate.assert_called_once_with(wait=True)
        self.remote.rpc.assert_called_once()
        with self.assertRaises(ValueError):trial.verify(self.folder)

    def test_changed_plan_stops_before_launch(self):
        with patch.object(trial,"EXPECTED","0"*64):
            with self.assertRaises(ValueError):trial.launch(self.modal,self.folder)
        self.modal.Sandbox.create.assert_not_called()
        self.assertFalse(self.folder.exists())

    def test_malformed_and_short_replies_never_gain_raw_credit(self):
        replies=[{"text": s,"done_reason": reason} for s,reason in (
            ('{"codes":["BC","CD","CE","BE"]}',"length"),
            ('{"codes":[],"codes":["BC","CD","CE","BE"]}',"stop"),
            ('{"codes":["BC","-","CD","CE"]}',"stop"))]
        result=trial.loop("news","feedback",replies)
        self.assertTrue(all(r["invalid"] and not r["raw"]["items"] for r in result["history"]))
        self.assertNotIn('"BC"',result["history"][-1]["prompt"])

