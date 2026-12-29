"""Run the pinned local protocol with the real checker and an in-memory Ollama."""
import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import probe_run as trial


class FixedLocal(unittest.TestCase):
    def setUp(self):
        self.folder = Path(self.enterContext(TemporaryDirectory()))
        self.enterContext(patch.object(trial, "LOG", self.folder))
        self.enterContext(patch.object(trial.ollama_local, "_request", self.rpc))
        self.body = {"task": "routes", "model": "qwen3.5:4b", "protocol": "fixed",
                         "instructions": "Try a different method.", "confirm": None}
        self.chats = []
        self.digest = "a" * 64
        self.change_after_first = False

    def rpc(self, path, body=None):
        model = self.body["model"]
        if path == "/api/tags":
            return {"models": [{"name": model, "digest": self.digest}]}
        if path == "/api/show":
            return {"capabilities": ["completion", "thinking"]}
        if path == "/api/version":
            return {"version": "0.32.6"}
        self.assertEqual(path, "/api/chat")
        self.chats.append(body)
        if self.change_after_first:
            self.digest = "b" * 64
        return {"model": model, "done": True, "done_reason": "stop", "eval_count": 15, "prompt_eval_count": 380,
                    "message": {"role": "assistant", "content": '{"codes":["SBET","SBFT","SCGT","-"]}'}}

    def submit(self, **changes):
        return trial.action({**self.body, **changes}, lambda: True)

    def test_fixed_requests_share_the_schema_and_replay(self):
        preview = self.submit()
        token, spec = preview["token"], preview["spec"]
        self.assertEqual(spec["version"], "fixed-start-1")
        self.assertFalse(self.chats)
        legacy = dict(self.body, confirm=token)
        del legacy["protocol"]
        with self.assertRaises(ValueError):
            trial.action(legacy, lambda: True)
        with self.assertRaises(ValueError):
            self.submit(confirm=token, instructions="Changed after preview")
        self.assertFalse(self.chats)
        doc = self.submit(confirm=token)
        self.assertEqual(doc["spec"], spec)
        self.assertEqual(self.chats, [
            dict(trial.ollama_local.chat_body(spec["source"], spec[key]), format=spec["format"])
            for key in ("ordinary", "prompted")])
        self.assertTrue(doc["results"]["comparable"])
        self.assertEqual(doc["results"]["prompted"]["alternatives"], 3)
        saved = json.loads((self.folder / token / "record.json").read_bytes())
        self.assertEqual(trial.bridge("fixedRestore", record=saved), doc)
        with self.assertRaises(ValueError):
            self.submit(confirm=token)
        self.assertEqual(len(self.chats), 2)

    def test_only_approved_fields_and_short_prompts(self):
        for extra in ({"protocol": "other"}, {"protocol": None}, {"format": {"type": "string"}},
                      {"task": "holdout"}, {"instructions": "漢" * 1500}):
            with self.subTest(extra=list(extra)), self.assertRaises(ValueError):
                self.submit(**extra)
        self.assertFalse(self.chats)

    def test_model_change_stops_second_chat_without_restart(self):
        self.change_after_first = True
        token = self.submit()["token"]
        for _ in range(2):
            with self.assertRaises(ValueError):
                self.submit(confirm=token)
        self.assertEqual(len(self.chats), 1)
        self.assertTrue((self.folder / token / "ordinary.json").exists())
        self.assertFalse((self.folder / token / "record.json").exists())

    def test_all_fixed_tasks_fit_with_shipped_instructions(self):
        text = (trial.ROOT / "independent-search.md").read_text(encoding="utf8")
        for task in trial.TASKS:
            with self.subTest(task=task):
                spec = self.submit(task=task, instructions=text)["spec"]
                self.assertLessEqual(len(spec["prompted"].encode("utf8")), 3750)
                self.assertEqual(spec["prompted"], spec["overlay"] + "\n\n" + spec["ordinary"])
        self.assertFalse(self.chats)
