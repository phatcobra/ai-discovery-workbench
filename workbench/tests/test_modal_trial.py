"""Offline tests only. Stubs never contact providers or instantiate real sandboxes."""
import json
import unittest
from contextlib import nullcontext, redirect_stdout
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import MagicMock, patch

import modal_trial as trial


class RemoteFixture:
    def __init__(self,fail_at=0):
        self.sent=[]
        self.fail_at=fail_at
    def setup(self):pass
    def check_model(self,running=False):
        return 2048
    def rpc(self,path,body):
        assert path=="/api/chat"
        self.sent.append(body)
        if len(self.sent)==self.fail_at:raise ValueError("simulated failure")
        return {"model":trial.SOURCE["model"],"done":True,"done_reason":"stop",
                "message":{"role":"assistant","content":"-\n-\n-\n-\n-","thinking":"not saved"}}


class TestCloud(unittest.TestCase):
    def setUp(self):
        self.enterContext(redirect_stdout(StringIO()))
        tmp=self.enterContext(TemporaryDirectory())
        self.folder=Path(tmp)/"run"
        self.plan=trial.prepare()
        self.modal=MagicMock()
        self.modal.App.return_value.run.return_value=nullcontext()
        self.box=self.modal.Sandbox.create.return_value

    def test_six_fixed_prompts_only(self):
        provider=RemoteFixture()
        with patch.object(trial,"Remote",return_value=provider):
            trial.run(self.modal,self.plan,self.folder)
        self.assertEqual([x["messages"][0]["content"] for x in provider.sent],
          [p[a] for p in self.plan["plans"] for a in ["ordinary","prompted"]])
        for r in provider.sent:
            self.assertEqual(set(r),{"model","messages","options","stream","think"})
            self.assertEqual(r["model"],"qwen3.5:4b")
            self.assertEqual(r["options"],trial.SOURCE["options"])
            self.assertEqual(len(r["messages"]),1)
            self.assertFalse(r["stream"] or r["think"])
        for item in self.folder.glob("*.json"):
            self.assertNotIn("not saved",item.read_text(encoding="utf8"))
        self.assertEqual(len(list(self.folder.glob("*.record.json"))),3)
        self.assertEqual(json.loads((self.folder/"closed.json").read_bytes()),
                         {"complete": True,"requested": 6,"pairs": 3,"termination_confirmed": True})
        self.box.terminate.assert_called_once_with(wait=True)
        params=self.modal.Sandbox.create.call_args.kwargs
        self.assertEqual((params["gpu"],params["timeout"]),("L4",300))
        self.assertFalse(set(params)&{"secrets","volumes","encrypted_ports","unencrypted_ports","proxy"})
        with self.assertRaises(FileExistsError):trial.run(self.modal,self.plan,self.folder)
        self.modal.Sandbox.create.assert_called_once()

    def test_stop_on_error_and_no_resubmit(self):
        provider=RemoteFixture(2)
        with patch.object(trial,"Remote",return_value=provider):
            with self.assertRaises(ValueError):trial.run(self.modal,self.plan,self.folder)
        self.box.terminate.assert_called_once_with(wait=True)
        self.assertEqual(len(provider.sent),2)
        self.assertEqual(len(list(self.folder.glob("*.record.json"))),0)
        self.assertFalse(json.loads((self.folder/"closed.json").read_bytes())["complete"])

    def test_refuse_model_or_instructions_change(self):
        self.plan["plans"][1]["ordinary"]="extra content"
        with self.assertRaises(ValueError):trial.run(self.modal,self.plan,self.folder)
        self.modal.Sandbox.create.assert_not_called()
        provider=trial.Remote(self.box)
        item={"name":trial.SOURCE["model"],"digest":trial.SOURCE["digest"],"size_vram":500}
        for change in ({"remote_host":"cloud"},{"digest":"b"*64},{"size_vram":0}):
            with patch.object(provider,"rpc",return_value={"models":[{**item,**change}]}):
                with self.assertRaises(ValueError):provider.check_model(True)

    def test_fixed_command_and_untrusted_bytes(self):
        raw=trial.http_bytes("/api/chat",{"text":"line\n💡 $(id) \u0000"})
        self.assertEqual(json.loads(raw.split(b"\r\n\r\n")[1])["text"],"line\n💡 $(id) \u0000")
        proc=self.box.exec.return_value
        proc.wait.return_value=0
        proc.stdout.read.return_value=b'HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n2\r\n{}\r\n0\r\n\r\n'
        self.assertEqual(trial.Remote(self.box).rpc("/api/chat",{"text":"line\n💡 $(id) \u0000"}),{})
        proc.stdin.write.assert_called_once_with(raw)
        self.assertEqual(self.box.exec.call_args.kwargs["timeout"],300)
        self.assertNotIn("$(id)",repr(self.box.exec.call_args))
        for bad in (b"HTTP/1.1 302 Found\r\n\r\n",b'HTTP/1.1 200 OK\r\n\r\n{"error":"abc"}'):
            with self.assertRaises(ValueError):trial.response(bad)
        with self.assertRaises(ValueError):trial.http_bytes("/api/unknown")

    def test_cold_start_uses_existing_sandbox_deadline_without_retry(self):
        proc=self.box.exec.return_value
        proc.wait.return_value=124
        proc.stdout.read.return_value=b""
        remote=trial.Remote(self.box)
        with self.assertRaisesRegex(ValueError,"status 124"):
            remote.rpc("/api/chat",{"text":"fixture only"})
        self.box.exec.assert_called_once()
        self.assertEqual(self.box.exec.call_args.kwargs["timeout"],trial.TIMEOUT)
        with self.assertRaises(ValueError):remote.rpc("/api/version")
        self.assertEqual(self.box.exec.call_args.kwargs["timeout"],85)
