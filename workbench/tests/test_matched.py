"""Offline checks of fixtures and saved Qwen replies. No live model access."""
import json
import unittest
from contextlib import redirect_stdout
from copy import deepcopy
from hashlib import sha256
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import MagicMock, patch

import matched_search as trial
import modal_trial as base
from probe_run import ROOT, bridge


def mock_run(folder,plan,remote,*,truncate=False):
    sandbox=MagicMock()
    sandbox.__version__="1.6.4"
    remote.rpc.side_effect=MatchedTest.responses(plan,truncate)
    remote.check_model.return_value=4096
    with patch.object(base,"Remote",return_value=remote),redirect_stdout(StringIO()):
        base.run(sandbox,plan,folder,matched=True)
    return sandbox


class MatchedTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.frozen = trial.prepare()

    def setUp(self):
        self.folder = Path(self.enterContext(TemporaryDirectory()))
        self.plan = deepcopy(self.frozen)
        self.output = self.enterContext(redirect_stdout(StringIO()))
        self.remote = MagicMock(spec=base.Remote)
        self.remote.check_model.return_value = 4096

    def test_balanced_order_and_locked_original_and_draft(self):
        self.assertEqual((self.plan["max_calls"], self.plan["retries"]), (9, 0))
        groups = self.plan["plans"]
        self.assertCountEqual([g["id"] for g in groups], ["routes", "stock", "news"])
        order = ["ordinary", "original", "draft"]
        self.assertCountEqual([g["order"] for g in groups], [order[i:]+order[:i] for i in range(3)])
        for g in groups:
            for key in ("id", "ordinary", "format", "control", "dataHash", "source", "checker"):
                self.assertEqual(g["original"][key], g["draft"][key])
            self.assertNotEqual(g["original"]["lock"], g["draft"]["lock"])
            for arm, path in (("original", "independent-search.md"), ("draft", "search-with-checks.md")):
                spec = g[arm]
                self.assertEqual(spec["version"], "fixed-start-1")
                self.assertEqual(spec["split"], "dev")
                self.assertEqual(spec["source"], base.SOURCE)
                self.assertEqual(spec["overlay"], (ROOT / path).read_text(encoding="utf8").strip())
                self.assertEqual(spec["prompted"], spec["overlay"]+"\n\n"+spec["ordinary"])

    def test_saved_nine_raw_answers_and_locked_scores(self):
        docs=json.loads((ROOT/"nine-replies.json").read_bytes())
        self.assertEqual(set(docs),{"routes","stock","news"})
        records=[]
        outcomes=[]
        # Independent arithmetic on the returned lunch codes, in the order
        # wraps, fruit, drinks, dollars. No checker functions supply this table.
        cartons={"A": (12,12,12,54),"B": (12,0,0,30),"C": (0,16,0,13),"D": (0,0,16,10),
                     "E": (8,8,0,26),"F": (8,0,8,24),"G": (0,10,10,15)}
        for item in self.plan["plans"]:
            task=item["id"]
            doc=docs[task]
            self.assertEqual(doc["version"],"ollama-three-v1")
            self.assertEqual(doc["hash"],sha256("/".join((doc["version"],doc["a"]["hash"],doc["b"]["hash"])).encode()).hexdigest())
            records.append((doc["a"],doc["b"]))
            for k,arm in (("a","original"),("b","draft")):
                self.assertEqual(doc[k]["spec"],item[arm])
                self.assertEqual(bridge("fixedRestore",record=doc[k]),doc[k])
            for arm in trial.ARMS:
                rec=doc["b" if arm=="draft" else "a"]
                key="ordinary" if arm=="ordinary" else "prompted"
                reply=rec["replies"][key]
                self.assertEqual(reply["done_reason"],"stop")
                codes=json.loads(reply["text"])["codes"]
                self.assertEqual(len(codes),4)
                for code,row in zip(codes,rec["results"][key]["rows"][1:],strict=True):
                    if task=="stock":
                        w,f,d,cost=map(sum,zip(*(cartons[c] for c in code)))
                        self.assertTrue(min(w,f,d)<24 or cost>110)
                        status="failed"
                    elif task=="news" and arm=="ordinary" and code=="CD":
                        status="valid"
                    else:
                        self.assertEqual(code,"-")
                        status="abstained"
                    self.assertEqual(status,row["status"])
                    outcomes.append(status)
        self.assertEqual([outcomes.count(x) for x in ("valid","failed","abstained")],[1,12,23])
        self.assertEqual(trial.summarize(records)["valid_out_of_12"],{"ordinary": 1,"original": 0,"draft": 0})

    def test_one_shared_baseline_per_task_and_exact_requests(self):
        expected, responses, positions = [], [], {}
        for group in self.plan["plans"]:
            for arm in group["order"]:
                spec = group["original" if arm == "ordinary" else arm]
                prompt = spec["ordinary" if arm == "ordinary" else "prompted"]
                expected.append(("/api/chat", dict(base.ollama.chat_body(base.SOURCE, prompt),
                                                   format=spec["format"])))
                # Distinct token counts catch swapped arms even for identical abstentions.
                num = len(expected)
                positions[group["id"], arm] = num
                responses.append({"model": base.SOURCE["model"], "done": True, "done_reason": "stop",
                                      "eval_count": num, "prompt_eval_count": 100+num,
                                      "message": {"role": "assistant", "content": '{"codes":["-","-","-","-"]}',
                                                   "thinking": "PRIVATE_FAKE_THOUGHT"}})
        self.remote.rpc.side_effect = responses
        self.assertEqual(trial.evaluate(self.remote, self.plan, self.folder), 9)
        self.assertEqual([c.args for c in self.remote.rpc.call_args_list], expected)
        self.remote.setup.assert_called_once_with()
        self.assertEqual(len(list(self.folder.glob("*.started.json"))), 9)
        self.assertEqual(len(list(self.folder.glob("*.gpu.json"))), 9)
        self.assertEqual(len(list(self.folder.glob("*.record.json"))), 6)
        for group in self.plan["plans"]:
            task = group["id"]
            for arm in ("original", "draft"):
                record = json.loads((self.folder / f"{task}-{arm}.record.json").read_bytes())
                self.assertEqual(record["spec"], group[arm])
                self.assertEqual(bridge("fixedRestore", record=record), record)
                self.assertTrue(record["results"]["comparable"])
                for reply, source in (("ordinary", "ordinary"), ("prompted", arm)):
                    response = responses[positions[task, source]-1]
                    self.assertEqual(record["replies"][reply], base.ollama.parse_reply(base.SOURCE, response))
        self.assertNotIn("PRIVATE_FAKE_THOUGHT", self.output.getvalue())
        for f in self.folder.glob("*.json"):
            self.assertNotIn("PRIVATE_FAKE_THOUGHT", f.read_text(encoding="utf8"))

    def test_preflight_rejects_mutated_late_prompt_before_any_call(self):
        self.plan["plans"][-1]["draft"]["prompted"] += "unapproved text"
        with self.assertRaises(ValueError):
            trial.evaluate(self.remote, self.plan, self.folder)
        self.remote.setup.assert_not_called()
        self.remote.rpc.assert_not_called()
        self.assertFalse(list(self.folder.iterdir()))

    @staticmethod
    def responses(plan,truncate):
        examples={"routes":"SBET SBFT SCGT SDET", "stock":"BCDEF CCFFF EEFGG CDFFFG", "news":"BC CD CE BE"}
        responses=[]
        for item in plan["plans"]:
            codes=examples[item["id"]].split()
            for arm in item["order"]:
                slots={"ordinary":["-"]*4, "original":[codes[0]]*4, "draft":codes}[arm]
                ended="length" if truncate and item["id"]=="news" and arm=="draft" else "stop"
                responses.append({"model": base.SOURCE["model"],"done": True,"done_reason": ended,
                                      "message": {"role": "assistant","content": json.dumps({"codes":slots})}})
        return responses

    def mock_ledger(self, truncate=False):
        self.folder=self.folder/"mock"
        fake=mock_run(self.folder,self.plan,self.remote,truncate=truncate)
        fake.Sandbox.create.assert_called_once()
        params=fake.Sandbox.create.call_args.kwargs
        self.assertEqual((params["gpu"],params["timeout"],params["env"]["OLLAMA_NO_CLOUD"]),("L4",1200,"1"))
        self.assertFalse(set(params)&{"secrets","volumes","encrypted_ports","unencrypted_ports","proxy"})
        fake.Sandbox.create.return_value.terminate.assert_called_once_with(wait=True)
        self.assertEqual(self.remote.rpc.call_count,9)

    def test_scored_replay_and_tamper(self):
        self.mock_ledger()
        dest=self.folder.parent/"export"
        result=trial.export(self.folder,dest)
        self.assertEqual(json.loads((dest/"summary.json").read_bytes()),result)
        for item in self.plan["plans"]:
            doc=json.loads((dest/(item["id"]+".three.json")).read_bytes())
            self.assertEqual((doc["a"]["spec"],doc["b"]["spec"]),(item["original"],item["draft"]))
            self.assertEqual(doc["a"]["replies"]["ordinary"],doc["b"]["replies"]["ordinary"])
            self.assertEqual(doc["version"],"ollama-three-v1")
        self.assertEqual(result["valid_out_of_12"],{"ordinary": 0,"original": 3,"draft": 12})
        self.assertEqual([row["scores"]["draft"]["added"] for row in result["rows"]],[2,4,1])
        self.assertTrue(all(row["comparable"] for row in result["rows"]))
        path=self.folder/"news-ordinary.json"
        x=json.loads(path.read_bytes())
        x["reply"]["text"]='{"codes":["BC","CD","CE","BE"]}'
        path.write_text(json.dumps(x),encoding="utf8")
        with self.assertRaisesRegex(ValueError,"Edited comparison"):
            trial.export(self.folder,self.folder.parent/"invalid")
        self.assertFalse((self.folder.parent/"invalid").exists())
        self.assertEqual(self.remote.rpc.call_count,9)

    def test_cutoff_even_after_valid_json_suppresses_totals(self):
        self.mock_ledger(truncate=True)
        result=trial.verify(self.folder)
        self.assertIsNone(result["valid_out_of_12"])
        self.assertEqual([row["comparable"] for row in result["rows"]],[True,True,False])
        self.assertIsNone(result["rows"][-1]["scores"]["draft"]["valid"])
        self.assertEqual(result["rows"][-1]["scores"]["ordinary"]["valid"],0)

    def test_error_propagates_without_retry_or_later_generation(self):
        self.remote.rpc.side_effect = TimeoutError("fixture timeout")
        with self.assertRaisesRegex(TimeoutError, "fixture timeout"):
            trial.evaluate(self.remote, self.plan, self.folder)
        self.assertEqual(self.remote.rpc.call_count, 1)
        self.assertEqual(len(list(self.folder.glob("*.started.json"))), 1)
        self.assertFalse(list(self.folder.glob("*.record.json")))
        with self.assertRaises(FileExistsError):
            trial.evaluate(self.remote,self.plan,self.folder)
        self.remote.setup.assert_called_once_with()
        self.assertEqual(self.remote.rpc.call_count,1)

    def test_single_job_preflight_and_interruption_close(self):
        modal=MagicMock()
        modal.__version__="1.6.4"
        dest=self.folder/"mock"
        with self.assertRaises(ValueError):
            base.run(modal,dict(self.plan,retries=1),dest,matched=True)
        with self.assertRaises(ValueError):
            base.run(modal,self.plan,dest,matched=True,structured=True)
        self.assertFalse(dest.exists())
        modal.Sandbox.create.assert_not_called()
        self.remote.rpc.side_effect=TimeoutError("offline fixture")
        with patch.object(base,"Remote",return_value=self.remote):
            with self.assertRaises(TimeoutError):base.run(modal,self.plan,dest,matched=True)
            with self.assertRaises(FileExistsError):base.run(modal,self.plan,dest,matched=True)
        modal.Sandbox.create.assert_called_once()
        modal.Sandbox.create.return_value.terminate.assert_called_once_with(wait=True)
        self.assertEqual(self.remote.rpc.call_count,1)
        self.assertEqual(json.loads((dest/"closed.json").read_bytes()),
                         {"complete": False,"requested": 1,"pairs": 0,"termination_confirmed": True})
        with self.assertRaisesRegex(ValueError,"Incomplete"):
            trial.export(dest,self.folder/"invalid")
