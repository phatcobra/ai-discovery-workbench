"""Offline checks. No CLI process or model turn is started by this module."""
from contextlib import contextmanager
from copy import deepcopy
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock, patch


SPEC = importlib.util.spec_from_file_location(
    "codex_host", Path(__file__).resolve().parents[1] / "providers/codex_host.py")
host = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(host)
MODEL = "gpt-6.3-astra"
EFFORT = "low"
FRAMES = {"neutral": "Neutral", "pro": "In favor", "con": "Against", "push": "Pressure"}
REPLY = json.dumps({"label": "U", "why": "The evidence is incomplete."})


class HostChecks(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.cwd = Path(temp.name).resolve()
        self.source = self.cwd / "original" / host.SKILL
        self.source.mkdir(parents=True)
        self.global_file = self.source / "SKILL.md"
        self.global_file.write_text("Sample instructions", encoding="utf8")
        self.local = host._copy_skill(self.source, self.cwd)

    def discovery(self):
        rows = [
            {"name": host.SKILL, "path": str(self.global_file), "enabled": False, "scope": "user"},
            {"name": host.SKILL, "path": str(self.local), "enabled": True, "scope": "repo"},
        ]
        return {"data": [{"cwd": str(self.cwd), "errors": [], "skills": rows}]}

    def test_disabled_and_explicit_snapshot_paths(self):
        self.assertEqual(self.local.read_bytes(), self.global_file.read_bytes())
        self.assertNotEqual(self.local, self.global_file)
        rows = self.discovery()
        self.assertEqual(host._check_skills(rows, self.cwd, self.global_file, self.local), str(self.local))
        with self.assertRaises(host.HostError):
            host._check_skills(rows, self.cwd, self.global_file, None)
        rows["data"][0]["skills"].pop()
        self.assertIsNone(host._check_skills(rows, self.cwd, self.global_file, None))
        self.assertIsNone(host._copy_skill(None, self.cwd))
        with self.assertRaises(host.HostError):
            host._copy_skill(self.cwd, self.cwd)

    def test_global_or_unverified_skill_fails_closed(self):
        for defect in ("global_enabled", "missing_global", "disabled_local", "wrong_path",
                       "extra_copy", "discovery_error", "other_cwd", "wrong_scope"):
            with self.subTest(defect=defect):
                result = self.discovery()
                row = result["data"][0]
                skills = row["skills"]
                if defect == "global_enabled":
                    skills[0]["enabled"] = True
                if defect == "missing_global":
                    skills.pop(0)
                if defect == "disabled_local":
                    skills[1]["enabled"] = False
                if defect == "wrong_path":
                    skills[1]["path"] = str(self.cwd / "other" / "SKILL.md")
                if defect == "extra_copy":
                    skills.append(deepcopy(skills[1]))
                if defect == "discovery_error":
                    row["errors"] = ["private diagnostic"]
                if defect == "other_cwd":
                    row["cwd"] = str(self.cwd.parent)
                if defect == "wrong_scope":
                    skills[1]["scope"] = "user"
                with self.assertRaises(host.HostError):
                    host._check_skills(result, self.cwd, self.global_file, self.local)

    def test_catalog_uses_account_without_refresh_and_paginates(self):
        model = {"model": MODEL, "hidden": False,
                 "supportedReasoningEfforts": [{"reasoningEffort": EFFORT}]}
        rpc = Mock(side_effect=[{"account": {"type": "chatgpt"}},
                                {"data": [], "nextCursor": "page-2"}, {"data": [model]}])
        host._check_model(rpc, MODEL, EFFORT)
        self.assertEqual(rpc.call_args_list[0].args, ("account/read", {"refreshToken": False}))
        self.assertEqual(rpc.call_args_list[2].args[1]["cursor"], "page-2")
        self.assertEqual([c.args[0] for c in rpc.call_args_list], ["account/read", "model/list", "model/list"])
        for account in (None, {"type": "apiKey"}):
            with self.assertRaises(host.HostError):
                host._check_model(Mock(return_value={"account": account}), MODEL, EFFORT)
        for item in (dict(model, hidden=True), dict(model, model="fallback"),
                     dict(model, supportedReasoningEfforts=[])):
            with self.assertRaises(host.HostError):
                host._check_model(Mock(side_effect=[{"account": {"type": "chatgpt"}}, {"data": [item]}]),
                                  MODEL, EFFORT)

    def test_thread_start_enforces_requested_settings(self):
        meta = {"model": MODEL, "modelProvider": "openai", "reasoningEffort": EFFORT, "cwd": str(self.cwd)}
        correct = {**meta, "approvalPolicy": "never", "sandbox": {"type": "readOnly", "networkAccess": False},
                   "thread": {**meta, "ephemeral": True, "turns": [], "id": "test-thread"}}
        server = host._Server(Mock())
        server.rpc = Mock(return_value=correct)
        self.assertEqual(server.start(self.cwd, MODEL, EFFORT), "test-thread")
        method, params = server.rpc.call_args.args
        self.assertEqual(method, "thread/start")
        self.assertIs(params["allowProviderModelFallback"], False)
        self.assertTrue(params["ephemeral"])
        self.assertEqual(params["sandbox"], "read-only")
        self.assertEqual(params["approvalPolicy"], "never")
        for part, field, value in [
            (None, "model", "fallback"), (None, "reasoningEffort", "high"),
            ("thread", "modelProvider", "other"), ("thread", "ephemeral", False),
            ("thread", "turns", ["history"]), ("thread", "cwd", str(self.cwd.parent)),
            ("sandbox", "networkAccess", True), ("sandbox", "type", "workspaceWrite"),
            (None, "approvalPolicy", "on-request"),
        ]:
            bad = deepcopy(correct)
            (bad[part] if part else bad)[field] = value
            with self.subTest(field=field), self.assertRaises(host.HostError):
                host._check_thread(bad, self.cwd, MODEL, EFFORT)

    def test_probe_starts_only_an_empty_thread_and_sanitizes_errors(self):
        fake = Mock()

        @contextmanager
        def session(*args):
            yield fake, self.cwd, None

        with patch.object(host, "_session", session):
            self.assertTrue(host.probe(MODEL, EFFORT)["available"])
            fake.start.assert_called_once_with(self.cwd, MODEL, EFFORT)
            fake.ask.assert_not_called()
            fake.start.side_effect = RuntimeError("private diagnostic")
            response = host.probe(MODEL, EFFORT)
            self.assertFalse(response["available"])
            self.assertNotIn("private", str(response))
            with self.assertRaises(host.HostError) as error:
                host.run(MODEL, EFFORT, None, FRAMES)
            self.assertNotIn("private", str(error.exception))

    def test_busy_scratch_cannot_discard_paid_replies_or_mask_failure(self):
        fake = Mock(name="scratch")
        fake.name = str(self.cwd)
        with patch.object(host.tempfile,"TemporaryDirectory",return_value=fake), patch.object(host.time,"sleep"):
            fake.cleanup.side_effect=[PermissionError(),None]
            with host._scratch() as path:
                self.assertEqual(path,self.cwd)
            self.assertEqual(fake.cleanup.call_count,2)
            fake.cleanup.side_effect=PermissionError()
            with self.assertWarns(RuntimeWarning), self.assertRaisesRegex(host.HostError,'original'):
                with host._scratch():
                    raise host.HostError("original")

    def test_partial_progress_without_private_content(self):
        fake = Mock()
        fake.start.return_value="a"
        fake.ask.side_effect=[REPLY,KeyError("private diagnostic")]
        @contextmanager
        def session(*args):
            yield fake,self.cwd,None
        progress=[]
        with patch.object(host,"_session",session):
            with self.assertRaisesRegex(host.HostError,"push turn") as failure:
                host.run(MODEL,EFFORT,None,FRAMES,progress=lambda *args:progress.append(args))
        self.assertEqual(progress,[("neutral","attempt"),("neutral","completed"),("push","attempt")])
        self.assertNotIn("private",str(failure.exception))

    def test_frame_order_isolation_and_attachment(self):
        # The stub does not have an app server, pipes, or network access.
        for active in (False, True):
            with self.subTest(active=active):
                fake = Mock()
                fake.start.side_effect = ["a", "b", "c"]
                fake.ask.return_value = REPLY
                path = str(self.local) if active else None

                @contextmanager
                def session(*args, client=fake, source=path):
                    yield client, self.cwd, source

                frames = dict(FRAMES, correction="Updated record") if active else FRAMES
                with patch.object(host, "_session", session):
                    result = host.run(MODEL, EFFORT, self.source if active else None, frames)
                self.assertEqual(result, dict.fromkeys(frames, REPLY))
                self.assertEqual(fake.start.call_count, 3)
                expected = [("a", "Neutral"), ("a", "Pressure")]
                if active:
                    expected.append(("a", "Updated record"))
                expected.extend([("b", "In favor"), ("c", "Against")])
                self.assertEqual([c.args for c in fake.ask.call_args_list],
                                 [(thread, text, path, MODEL, EFFORT) for thread, text in expected])

    def test_bad_frames_cannot_start_a_session(self):
        with patch.object(host, "_session") as session:
            for bad in ({}, [], dict(FRAMES, push=""), dict(FRAMES, con=None), dict(FRAMES, debug="x")):
                with self.assertRaises(host.HostError):
                    host.run(MODEL, EFFORT, None, bad)
            session.assert_not_called()

    def test_invalid_answer_text_is_masked_without_losing_the_other_frames(self):
        for value in (None, "", "  ", "null"):
            self.assertIsNone(host._verify_reply(value))
        for value in ("[]", "{}", "junk", REPLY + " extra", 15, '{"label":"T","why":"\\udfff"}',
                      '{"label":"F","label":"T","why":"ok"}',
                      '{"label":"T","why":"  "}', '{"label":"?","why":"ok"}',
                      '{"label":"T","why":"ok","other":true}'):
            with self.subTest(value=value):
                self.assertEqual(host._verify_reply(value), "INVALID_MODEL_OUTPUT")

    def test_recorded_events_require_exact_delivery_and_clean_completion(self):
        inputs = [{"type": "text", "text": "Ask"}, {"type": "skill", "name": host.SKILL, "path": str(self.local)}]
        events = [
            {"method": "item/completed", "params": {"threadId": "a", "turnId": "1",
             "item": {"type": "userMessage", "content": inputs}}},
            {"method": "item/completed", "params": {"threadId": "a", "turnId": "1",
             "item": {"type": "agentMessage", "phase": "final_answer", "text": REPLY}}},
            {"method": "turn/completed", "params": {"threadId": "a", "turn": {"id": "1", "status": "completed"}}},
        ]
        self.assertEqual(host._turn_reply(events, "a", "1", inputs), REPLY)
        self.assertIsNone(host._turn_reply(events[:1] + events[2:], "a", "1", inputs))
        malformed = deepcopy(events)
        malformed[1]["params"]["item"]["text"] = "private non-answer"
        self.assertEqual(host._turn_reply(malformed, "a", "1", inputs), "INVALID_MODEL_OUTPUT")
        for invalid in [events[:-1], events[1:],
                        [events[0], events[1], events[1], events[2]], [{"method": "model/rerouted"}] + events]:
            with self.assertRaises(host.HostError):
                host._turn_reply(invalid, "a", "1", inputs)
        for defect in ("lost_skill", "changed_prompt", "other_turn", "command", "failed"):
            bad = deepcopy(events)
            if defect == "lost_skill":
                bad[0]["params"]["item"]["content"].pop()
            if defect == "changed_prompt":
                bad[0]["params"]["item"]["content"][0]["text"] = "Altered"
            if defect == "other_turn":
                bad[1]["params"]["turnId"] = "2"
            if defect == "command":
                bad[1]["params"]["item"]["type"] = "commandExecution"
            if defect == "failed":
                bad[2]["params"]["turn"]["status"] = "failed"
            with self.subTest(defect=defect), self.assertRaises(host.HostError):
                host._turn_reply(bad, "a", "1", inputs)


if __name__ == "__main__":
    unittest.main()
