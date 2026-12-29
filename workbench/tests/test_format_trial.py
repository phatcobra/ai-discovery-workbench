"""Offline checks for the five-code comparison. No sandbox or model required."""
import json
import unittest
from contextlib import nullcontext, redirect_stdout
from copy import deepcopy
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import MagicMock, patch

import modal_trial as trial
import structured_trial
from probe_run import bridge


def reply(text, stop="stop"):
    return {"text": text, "done_reason": stop, "eval_count": 20, "prompt_eval_count": 500}


class FiveCodes(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.plan = structured_trial.prepare()
        cls.specs = {s["id"]: s for s in cls.plan["plans"]}

    def test_same_tasks_and_settings_with_syntax_only(self):
        self.assertEqual(self.plan["sandbox_seconds"], 1200)
        for base in trial.prepare()["plans"]:
            spec = self.specs[base["id"]]
            for key in ("checker", "source", "split", "overlay", "instructionHash"):
                self.assertEqual(spec[key], base[key])
            self.assertEqual(spec["version"], "five-codes-1")
            self.assertEqual(spec["prompted"], base["overlay"] + "\n\n" + spec["ordinary"])
            self.assertEqual(spec["ordinary"].rsplit("\n", 1)[0], base["ordinary"].rsplit("\n", 1)[0])
            self.assertNotEqual(spec["lock"], base["lock"])
            schema = spec["format"]
            self.assertFalse(schema["additionalProperties"])
            self.assertEqual(schema["required"], ["codes"])
            codes = schema["properties"]["codes"]
            self.assertEqual((codes["minItems"], codes["maxItems"]), (5, 5))
            self.assertEqual(set(codes["items"]), {"type", "pattern"})
            # Permit explicit abstention, incorrect answers and reuse of defaults.
            wrong = {"routes": "SAAT", "stock": "AAAAAA", "news": "GH"}
            for value in ("-", wrong[base["id"]]):
                self.assertRegex(value, codes["items"]["pattern"])

    def test_replay_counts_valid_alternatives_and_preserves_raw(self):
        first = reply(' {"codes": ["FB","CD","DC","FC","BG"]} ')
        second = reply('{"codes":["AB","BC","BD","BE","-"]}')
        rec = bridge("formatRecord", spec=self.specs["news"], replies={"ordinary": first, "prompted": second})
        self.assertEqual(rec["replies"]["ordinary"], first)
        self.assertTrue(rec["results"]["comparable"])
        a, b = rec["results"]["ordinary"], rec["results"]["prompted"]
        self.assertEqual([r["status"] for r in a["rows"]], ["valid","valid","duplicate","excluded","failed"])
        self.assertEqual((a["alternatives"], b["alternatives"]), (1, 3))
        self.assertEqual(b["rows"][-1]["status"], "abstained")
        self.assertEqual(bridge("formatRestore", record=rec), rec)
        rec["results"]["ordinary"]["alternatives"] = 4
        with self.assertRaises(ValueError):
            bridge("formatRestore", record=rec)

    def test_bad_envelopes_and_truncation_do_not_salvage_slots(self):
        good = '{"codes":["SAET","SBET","-","-","-"]}'
        for bad in (reply(good, "length"), reply(good.replace(',"-"', '', 1)),
                    reply(good[:-1] + ',"extra":1}'), reply('{"codes":[],' + good[1:]),
                    reply(good.replace("SBET", "SXXT")), reply(good + " more")):
            with self.subTest(bad=bad):
                r = bridge("formatRecord", spec=self.specs["routes"],
                           replies={"ordinary": reply(good), "prompted": bad})["results"]
                self.assertFalse(r["comparable"])
                self.assertFalse(r["prompted"]["complete"])
                self.assertEqual(r["prompted"]["alternatives"], 0)

    def test_wrong_control_with_five_slots_still_incomparable(self):
        answers = {"ordinary": reply('{"codes":["AF","BE","-","-","-"]}'),
                       "prompted": reply('{"codes":["AB","BE","-","-","-"]}')}
        r = bridge("formatRecord", spec=self.specs["news"], replies=answers)["results"]
        self.assertTrue(r["ordinary"]["complete"])
        self.assertFalse(r["ordinary"]["control"])
        self.assertFalse(r["comparable"])

    def test_one_mock_job_six_fixed_calls_no_restart(self):
        modal = MagicMock()
        modal.App.return_value.run.return_value = nullcontext()
        remote = MagicMock()
        remote.check_model.return_value = 1024
        remote.rpc.return_value = {"model": trial.SOURCE["model"], "done": True, "done_reason": "stop",
                                       "message": {"role": "assistant", "content": '{"codes":["-","-","-","-","-"]}'}}
        with TemporaryDirectory() as tmp, patch.object(trial, "Remote", return_value=remote), redirect_stdout(StringIO()):
            dest = Path(tmp) / "demo"
            altered = deepcopy(self.plan)
            altered["plans"][0]["format"]["properties"]["codes"]["minItems"] = 4
            with self.assertRaises(ValueError):
                trial.run(modal, altered, dest, structured=True)
            modal.Sandbox.create.assert_not_called()
            trial.run(modal, self.plan, dest, structured=True)
            with self.assertRaises(FileExistsError):
                trial.run(modal, self.plan, dest, structured=True)
            modal.Sandbox.create.assert_called_once()
            self.assertEqual(modal.Sandbox.create.call_args.kwargs["timeout"], 1200)
            modal.Sandbox.create.return_value.terminate.assert_called_once_with(wait=True)
            self.assertEqual(len(list(dest.glob("*.record.json"))), 3)
            sent = [call.args[1] for call in remote.rpc.call_args_list]
            self.assertEqual(sent, [dict(trial.ollama.chat_body(trial.SOURCE, s[k]), format=s["format"])
                                    for s in self.plan["plans"] for k in ("ordinary", "prompted")])
            self.assertEqual(json.loads((dest / "closed.json").read_bytes()),
                             {"complete": True, "requested": 6, "pairs": 3, "termination_confirmed": True})
