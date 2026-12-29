"""Exercise the real local request builder with synthetic data and no transport."""
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import discovery_local as api


class Packets(unittest.TestCase):
    def setUp(self):
        self.data = {"model": "qwen3.5:4b", "goal": "Count seats", "limits": "No extra chairs",
                         "tried": [], "failures": [], "checks": ["Count >= 5"], "avoid": ["Rent a truck"],
                         "confirm": True, "stage": "first", "round": 1}

    def test_reject_bad_stage_or_history_before_any_transport(self):
        with patch.object(api.ollama_local, "_request") as send:
            for delta in ({"stage": []}, {"stage": "free"}, {"stage": "challenge"},
                          {"failures": ["old"]}, {"tried": ["Start here"]},
                          {"stage": "first", "round": 2},
                          {"stage": "challenge", "round": 2, "tried": ["Prior example"]},
                          {"stage": "challenge", "round": 3, "failures": ["miss on check 1 · <one pass>"]},
                          {"stage": "challenge", "round": 4, "tried": [], "author": "Authority"},
                          {"stage": "challenge", "round": 4, "votes": [5]},
                          {"stage": "challenge", "round": 4, "failures": {}},
                          {"opinion": "Agree with me"}, {"temperature": 2}):
                with self.subTest(delta=delta), self.assertRaises(api.DiscoveryError):
                    api.propose({**self.data, **delta}, lambda: True)
            send.assert_not_called()

    def test_stage_and_contract_survive_packaging(self):
        followup = None
        for n in range(1, 13):
            d = dict(self.data, round=n, stage="first" if n == 1 else "challenge")
            with patch.object(api.ollama_local, "chat_body", side_effect=lambda s,p: {"messages":[{"content":p}] }):
                payload = api.chat_request({"model": d["model"], "options": {}}, d)
            system, message = payload["messages"]
            self.assertNotIn("Count seats", system["content"])
            self.assertIn("Start from" if n == 1 else "fresh independent pass", system["content"])
            self.assertNotIn("previous plans", system["content"])
            self.assertNotIn("Use failures", system["content"])
            parsed = json.loads(message["content"])
            self.assertEqual(list(parsed), ["goal", "avoid", "limits", "checks"])
            self.assertEqual(parsed, {k:d[k] for k in ("goal", "avoid", "limits", "checks")})
            self.assertEqual(payload["options"]["seed"], 41+n)
            if n == 2:
                followup = payload["messages"]
            if n > 2:
                self.assertEqual(followup, payload["messages"])

    def test_nothing_silently_truncated(self):
        with self.assertRaises(api.DiscoveryError):
            api._problem(dict(self.data, limits="界"*1700))
        legacy = {k:v for k,v in self.data.items() if k!="stage"}
        self.assertEqual(api._instructions(legacy), api._SYSTEM)
        self.assertEqual(list(json.loads(api._problem(legacy))),
                         ["round", "goal", "limits", "checks", "avoid", "tried", "failures"])


if __name__=="__main__":
    unittest.main()
