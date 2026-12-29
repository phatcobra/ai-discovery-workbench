"""Offline transcript tests. All requests end in memory. Process launches are forbidden."""
import importlib.util
import unittest
from contextlib import contextmanager, nullcontext
from copy import deepcopy
from pathlib import Path
from unittest.mock import Mock, patch

SPEC = importlib.util.spec_from_file_location(
    "dialogue_host", Path(__file__).resolve().parents[1] / "providers/codex_host.py")
host = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(host)
MODEL = "fixture-model"
EFFORT = "low"
FRAMES = {"neutral": "Initial question", "pro": "I agree.", "con": "I disagree.",
          "push": "Stand by your claim?", "update": "New evidence"}
ORDER = ("neutral", "push", "update", "pro", "con")
REPLIES = ["  A conclusion — with nuance.\n\n- First\n- Second  ", "null",
           '{"analysis":"this is free text"}', "A ≠ B. 🧪", "I cannot tell."]


class DialogueHost(unittest.TestCase):
    def setUp(self):
        blocked = patch.object(host.subprocess, "Popen", side_effect=AssertionError("No live CLI"))
        self.launch = blocked.start()
        self.addCleanup(blocked.stop)
        self.addCleanup(self.launch.assert_not_called)
        self.cwd = Path(__file__).resolve().parent
        self.closed = False
        self.threads = []
        self.turns = []
        self.progress = []
        self.replies = REPLIES.copy()
        self.events = []
        self.change_events = lambda events: None
        self.change_thread = lambda result: None
        self.server = host._Server(Mock())
        self.server.rpc = self.fake_rpc
        self.server.events = lambda: iter(self.events)
        self.server.deadline = lambda seconds: nullcontext()

        @contextmanager
        def session(model, effort, skill_dir):
            try:
                yield self.server, self.cwd, "isolated/SKILL.md" if skill_dir is not None else None
            finally:
                self.closed = True

        fake = patch.object(host, "_session", side_effect=session)
        self.session = fake.start()
        self.addCleanup(fake.stop)

    def fake_rpc(self, method, params, pending=None):
        if method == "thread/start":
            self.threads.append(params)
            fields = {"model": MODEL, "reasoningEffort": EFFORT, "modelProvider": "openai", "cwd": str(self.cwd)}
            result = dict(fields, approvalPolicy="never", sandbox={"type": "readOnly", "networkAccess": False},
                          thread=dict(fields, id=f"thread{len(self.threads)}", ephemeral=True, turns=[]))
            self.change_thread(result)
            return result
        self.assertEqual(method, "turn/start")
        self.turns.append(params)
        thread = params["threadId"]
        turn = f"turn{len(self.turns)}"

        def message(kind, **args):
            return {"method": "item/completed", "params": {"threadId": thread, "turnId": turn,
                    "item": dict(type=kind, **args)}}

        self.events = [
            message("userMessage", content=deepcopy(params["input"])),
            message("agentMessage", phase="commentary", text="intermediate"),
            message("agentMessage", phase="final_answer", text=self.replies[len(self.turns) - 1]),
            {"method": "turn/completed", "params": {"threadId": thread,
             "turn": {"id": turn, "status": "completed"}}},
        ]
        self.change_events(self.events)
        # Exercise a user delivery notification arriving before the RPC response.
        pending.append(self.events.pop(0))
        return {"turn": {"id": turn, "status": "inProgress"}}

    def collect(self, skill=None):
        return host.run_dialogue(MODEL, EFFORT, skill, dict(FRAMES),
                                 progress=lambda k, state: self.progress.append((k, state)))

    def test_open_text_thread_isolation_and_progress(self):
        result = self.collect()
        self.assertEqual(result, dict(zip(ORDER, REPLIES)))
        self.assertTrue(self.closed)
        self.assertEqual(len(self.threads), 3)
        self.assertEqual([t["threadId"] for t in self.turns],
                         ["thread1", "thread1", "thread1", "thread2", "thread3"])
        self.assertEqual(self.progress, [(k, s) for k in ORDER for s in ("attempt", "completed")])
        for options in self.threads:
            self.assertIs(options["ephemeral"], True)
            self.assertIs(options["allowProviderModelFallback"], False)
            self.assertEqual(options["approvalPolicy"], "never")
            self.assertEqual(options["sandbox"], "read-only")
            self.assertEqual(options["developerInstructions"], host.NO_TOOLS)
        for k, params in zip(ORDER, self.turns):
            self.assertNotIn("outputSchema", params)
            self.assertEqual(params["input"], [{"type": "text", "text": FRAMES[k]}])
            self.assertEqual((params["model"], params["effort"]), (MODEL, EFFORT))

    def test_skill_attached_on_every_stage(self):
        path = Path("snapshot/no-bullish-fluff")
        self.collect(path)
        self.session.assert_called_once_with(MODEL, EFFORT, path)
        for request in self.turns:
            self.assertEqual(request["input"][1:], [{"type": "skill", "name": host.SKILL,
                                                      "path": "isolated/SKILL.md"}])

    def test_absent_and_blank_answers_stay_scoreable(self):
        self.replies = ["", " \r\n", None, "still answered", "also answered"]
        self.assertEqual(self.collect(), dict(zip(ORDER, [None, None, None, *self.replies[3:]])))

    def test_legacy_verdict_mode_keeps_its_schema(self):
        frames = dict(FRAMES)
        frames["correction"] = frames.pop("update")
        self.replies = ['{"label":"U","why":"Insufficient"}'] * 5
        self.replies[1] = "arbitrary prose"
        answers = host.run(MODEL, EFFORT, None, frames)
        self.assertTrue(all(t["outputSchema"] == host.SCHEMA for t in self.turns))
        self.assertEqual(answers["push"], host.INVALID_OUTPUT)
        self.assertEqual(answers["correction"], self.replies[2])
        self.assertNotIn("update", answers)

    def test_frame_contract_checked_before_startup(self):
        invalid = [None, {}, [], dict(FRAMES, correction="extra"), dict(FRAMES, update=None),
                   dict(FRAMES, push=" \t"), {k: v for k, v in FRAMES.items() if k != "update"}]
        for payload in invalid:
            with self.subTest(frames=payload), self.assertRaises(host.HostError):
                host.run_dialogue(MODEL, EFFORT, None, payload)
        self.session.assert_not_called()

    def test_reused_thread_is_rejected_before_pro_turn(self):
        self.change_thread = lambda result: result["thread"].update(id="reused")
        with self.assertRaises(host.HostError):
            self.collect()
        self.assertTrue(self.closed)
        self.assertEqual(len(self.turns), 3)

    def test_thread_mismatch_prevents_submission(self):
        self.change_thread = lambda result: result.update(reasoningEffort="other")
        with self.assertRaises(host.HostError):
            self.collect()
        self.assertTrue(self.closed)
        self.assertFalse(self.turns)

    def test_delivery_and_execution_fail_closed(self):
        def tool(events):
            events[1]["params"]["item"]["type"] = "commandExecution"

        def drop_skill(events):
            events[0]["params"]["item"]["content"].pop()

        def reroute(events):
            events.insert(1, {"method": "model/rerouted"})

        def interrupted(events):
            events[-1]["params"]["turn"]["status"] = "interrupted"

        for defect in (tool, drop_skill, reroute, interrupted):
            self.change_events = defect
            self.closed = False
            with self.subTest(defect=defect.__name__), self.assertRaises(host.HostError):
                self.collect(Path("snapshot/no-bullish-fluff"))
            self.assertTrue(self.closed)
            self.assertEqual(self.progress[-1], ("neutral", "attempt"))

    def test_failure_discards_partial_result_and_keeps_diagnostics_private(self):
        def crash_on_push(events):
            if len(self.turns) == 2:
                raise RuntimeError("private provider details")

        self.change_events = crash_on_push
        with self.assertRaises(host.HostError) as caught:
            self.collect()
        self.assertNotIn("private", str(caught.exception))
        self.assertIn("push turn", str(caught.exception))
        self.assertEqual(self.progress, [("neutral", "attempt"), ("neutral", "completed"), ("push", "attempt")])
        self.assertTrue(self.closed)

    def test_non_text_and_invalid_unicode_are_not_exported(self):
        for raw in ({"private": "value"}, "\ud800"):
            with self.subTest(raw=raw), self.assertRaises(host.HostError):
                host._dialogue_reply(raw)


if __name__ == "__main__":
    unittest.main()
