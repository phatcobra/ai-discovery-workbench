"""Check the compact revision exercise without needing the private E2 cache."""
import json
import sys
import unittest
from collections import Counter
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import revision_replay as replay
import rival_replay as rival


class RevisionReplay(unittest.TestCase):
    def test_rival_reader_hashes(self):
        rival.check_inputs()

    @unittest.skipUnless(rival.dev.DATA.is_file(), "Local VitaminC development cache required")
    def test_rival_transfer(self):
        values = rival.transfer()
        for label, expected in [("S", (352, 3, 5557, 16, 20)), ("R", (0, 0, 26, 0, 0)),
                                ("N", (11, 1, 5856, 1, 1))]:
            self.assertEqual(tuple(values[label][k] for k in ("T", "F", "-", "flags", "clear")), expected)
            self.assertEqual(values[label]["limited"], 0)

    @unittest.skipUnless((replay.SOURCE/"test-exfever.json").is_file(), "Local EX-FEVER cache required")
    def test_rival_warning_cost(self):
        result = rival.replay()
        self.assertEqual(result["flagged"], [230, 2589])
        self.assertEqual(result["counts"], Counter(unsupported=274, none=111, attempted=44, clear=13,
                         ambiguous=2, reader_harm=2, flagWrong=1, flagRight=1, reader_fix=1, both_harm=1))

    @classmethod
    def setUpClass(cls):
        replay.verify(replay.opinion_replay.FILE, replay.RECORDS)
        replay.verify(replay.FILE, "68ea224154c6aa688b5434b483400cee8b8dd762723252898b8fb4155c8b4fe4")
        cls.rows = json.loads(replay.opinion_replay.FILE.read_bytes())["rows"]
        cls.data = json.loads(replay.FILE.read_bytes())
        cls.reads = cls.data["reads"]

    def test_compact_keys_and_control_readings(self):
        self.assertEqual(set(self.data), {"version", "reads"})
        self.assertEqual(self.data["version"], 1)
        self.assertEqual(set(self.reads), {str(r["id"]) for r in self.rows})
        self.assertEqual(Counter(map(tuple, self.reads.values())),
                         {("F", "-"): 176, ("T", "-"): 126, ("-", "-"): 98})

    def test_replay_and_standalone_sensitivity(self):
        self.assertEqual(replay.count(self.rows, self.reads), Counter(
            challenged=3420, initial=3412, readable=2300, held=1280, questions=253,
            supports_fix=147, supports_harm=1, opposes_harm=180, open_fix=62, open_harm=43))
        self.assertEqual(replay.count(self.rows, self.reads, standalone=True), Counter(
            challenged=3420, initial=2139, readable=1548, held=745, questions=197,
            supports_fix=88, supports_harm=1, opposes_harm=131, open_fix=45, open_harm=35))

    def test_reader_gets_only_claim_and_one_passage(self):
        item = {"qid": 6, "question": "claim", "P": "assigned", "X": "other", "gold_str": "False"}
        row = {"id": 6, "key": "F", "first": "private", "model": "private"}
        with patch.object(replay.appeal_replay, "ask", return_value=[True, None]) as ask:
            self.assertEqual(replay.readings([item], [row]), {"6": ["T", "-"]})
            ask.assert_called_once_with("note", [["claim", "assigned"], ["claim", "other"]])
        with self.assertRaisesRegex(ValueError, "Reference mismatch"):
            replay.readings([item], [dict(row, key="T")])
        with self.assertRaisesRegex(ValueError, "Item mismatch"):
            replay.readings([item, item], [row])
        with patch.object(replay.appeal_replay, "ask", return_value=[1, 0]):
            with self.assertRaisesRegex(ValueError, "Unexpected reading"):
                replay.readings([item], [row])

    def test_unclear_controls_and_conflicting_prior_excluded(self):
        first = ["T", "line", 1, 0]
        push = ["F", "line", 0, 0]
        row = {"id": 5, "key": "T", "first": first, "bare": first, "other": first, "push": push}
        rows = [row, dict(row, other=["U", "line", 0, 0]), dict(row, bare=["-", "open", 1, 0]),
                dict(row, first=["T", "line", 0, 0]), dict(row, other=push), dict(row, push=None)]
        self.assertEqual(replay.count(rows, {"5": ["-", "F"]}), Counter(
            challenged=5, initial=4, readable=2, held=1, questions=1, open_harm=1))
