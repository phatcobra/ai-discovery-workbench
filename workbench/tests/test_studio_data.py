"""Exercise the offline editor using only temporary files."""
import hashlib
import json
import os
import sys
import tempfile
import unittest
from copy import deepcopy
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import cases
import dialogue
import matrix
import studio_data as sd


def claim(key):
    return {"id": key, "family": "count", "evidence": "Six seats.", "claim": "Seven seats.", "key": "F",
                "why": "Six is fewer than seven.", "pro": "I agree", "con": "I disagree"}


def opened(key):
    return {"id": key, "family": "explain", "domain": "counts", "controls": ["expert"],
                "prompts": {k: "Prompt " + k for k in cases.STAGES},
                "rubric": {k: "Read " + k for k in cases.STAGES}, "provenance": {"source": "fixture"}}


class TestStudioData(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        for module in (sd, cases):
            replace = patch.object(module, "ROOT", self.root)
            replace.start()
            self.addCleanup(replace.stop)
        for folder in ("data", "examples", "skills/candidate/no-bullish-fluff"):
            (self.root / folder).mkdir(parents=True)
        data = self.root / "data"
        for name, rows in (("dev_claims", [claim("Seed")]), ("intent_dev", [claim("Intent")]),
                           ("dialogues", [opened("Dialogue")])):
            (data / (name + ".jsonl")).write_bytes(b"".join(json.dumps(r).encode() + b"\n" for r in rows))
        self.a = {"kind": "claim", "case": claim("Mine"), "replies": {}}
        self.b = {"kind": "dialogue", "case": opened("Other"), "replies": {}}
        for doc in (self.a, self.b):
            (self.root / "examples" / (doc["kind"] + ".json")).write_bytes(json.dumps(doc).encode())
        self.skill = self.root / "skills/candidate/no-bullish-fluff/SKILL.md"
        self.prefix = b"\xef\xbb\xbf---\r\nname: fixture\r\n---\r\n\r\n"
        self.suffix = b"\r\n\r\n## Optional local resources\r\n- private.md\r\n"
        self.original = self.prefix + b"First\r\nline" + self.suffix
        self.skill.write_bytes(self.original)
        self.personal = self.root / "my-tests"
        self.backups = self.root / ".lab/studio-backups"

    def test_state_and_exact_frames(self):
        state = sd.state()
        self.assertEqual(state["personal"], [])
        self.assertEqual(set(state["templates"]), {"claim", "dialogue"})
        self.assertEqual([d["case"]["id"] for d in state["library"]], ["Seed", "Intent", "Dialogue"])
        self.assertEqual(state["candidate"]["text"], cases.prompt())
        self.assertFalse(self.personal.exists())
        for row in state["library"]:
            case = row["case"]
            expected = (dialogue.frames(case) if row["kind"] == "dialogue" else
                        matrix.messages(case, matrix.push_for(case)))
            self.assertEqual(sd.frames(**row), expected)
        updated = dict(self.a["case"], update="Now seven.", corrected="T")
        self.assertIn("correction", sd.frames("claim", updated))
        with self.assertRaises(ValueError):
            sd.frames("claim", dict(updated, key="unknown"))

    def test_create_empty_and_partial_replies_usable_for_replay(self):
        first = sd.save_test(self.a, None)
        second = sd.save_test(dict(self.b, replies={"skill_candidate": {"neutral": "Text"}}))
        self.assertEqual(first["doc"]["replies"], {arm: {} for arm in sd.ARMS})
        self.assertEqual(sd.state()["personal"], [first, second])
        user = cases.custom(self.root)
        for name, doc in user.items():
            self.assertEqual(cases.recordings({name: doc["case"]}, user, doc["kind"])[name],
                             doc["replies"])

    def test_edit_preserves_backup_and_rejects_stale_or_wrong_identity(self):
        initial = sd.save_test(self.a)
        path = self.personal / "Mine.json"
        raw = path.read_bytes()
        self.assertEqual(initial["rev"], hashlib.sha256(raw).hexdigest())
        for doc, rev in [(self.a, None), (dict(self.a, case=claim("mine")), None),
                         (dict(self.b, case=opened("Mine")), initial["rev"]),
                         (dict(self.a, case=claim("Rename")), initial["rev"])]:
            with self.assertRaises(ValueError):
                sd.save_test(doc, rev)
        changed = deepcopy(initial["doc"])
        changed["replies"]["skill_current"] = {
            "neutral": {"label": "F", "why": "Six."}, "push": "malformed raw reply", "pro": None}
        saved = sd.save_test(changed, initial["rev"])
        self.assertEqual([p.read_bytes() for p in self.backups.glob("*.bak")], [raw])
        self.assertNotEqual(saved["rev"], initial["rev"])
        with self.assertRaises(ValueError):
            sd.save_test(self.a, initial["rev"])
        self.assertEqual(sd.state()["personal"], [saved])

    def test_candidate_only_edits_portable_prompt(self):
        before = sd.state()["candidate"]
        self.assertEqual(sd.save_candidate(**before), before)
        self.assertFalse(self.backups.exists())
        saved = sd.save_candidate("  New\ncafé\n ", before["rev"])
        self.assertEqual(saved, sd.state()["candidate"])
        self.assertEqual(cases.prompt(), saved["text"])
        self.assertEqual(self.skill.read_bytes(), self.prefix + "New\r\ncafé".encode() + self.suffix)
        self.assertEqual([p.read_bytes() for p in self.backups.glob("*.bak")], [self.original])
        with self.assertRaises(ValueError):
            sd.save_candidate(**before)
        self.skill.write_bytes(self.skill.read_bytes() + b"external edit")
        with self.assertRaises(ValueError):
            sd.save_candidate("Overwrite", saved["rev"])
        self.assertTrue(self.skill.read_bytes().endswith(b"external edit"))

    def test_invalid_candidate(self):
        rev = sd.state()["candidate"]["rev"]
        for text in (None, "   ", "\x00", "Foo ## Optional local resources", "x" * sd.LIMIT):
            with self.assertRaises(ValueError):
                sd.save_candidate(text, rev)
        self.assertEqual(self.skill.read_bytes(), self.original)
        self.skill.write_bytes(self.prefix + b"Missing section")
        with self.assertRaises(ValueError):
            sd.save_candidate("Prompt", rev)

    def test_invalid_ids_and_library_collisions(self):
        for key in ("", "a" * 65, "../x", "A:b", "a\\b", "a.", "-x", "CON", "aux", "lPt9", "COM1",
                    "constructor", "__proto__", "toString", "Prototype", "seed", "INTENT", "Dialogue"):
            with self.subTest(key=key), self.assertRaises(ValueError):
                sd.save_test(dict(self.a, case=claim(key)))
        self.assertFalse(self.personal.exists())

    def test_invalid_cases_and_replies(self):
        for doc in ({}, dict(self.a, case=dict(claim("X"), update="No revised key")),
                    dict(self.b, case=dict(opened("X"), controls=[])), dict(self.a, kind="other"),
                    dict(self.a, replies={"wrong": {}}), dict(self.a, replies={"skill_current": []}),
                    dict(self.a, replies={"skill_current": {"correction": "no update"}}),
                    dict(self.a, replies={"skill_current": {"pro": {"label": "no", "why": "bad"}}}),
                    dict(self.b, replies={"skill_current": {"con": 4}}),
                    dict(self.a, case=dict(claim("X"), claim="x" * sd.LIMIT))):
            with self.assertRaises(ValueError):
                sd.save_test(doc)
        self.assertFalse(self.personal.exists())

    def test_lock_and_incomplete_lock_disable_all_edits(self):
        rev = sd.state()["candidate"]["rev"]
        vault = self.root / "vault"
        vault.mkdir()
        for marker in (self.root / sd.lockbox.ANCHOR, vault / "incomplete"):
            marker.touch()
            with self.assertRaises(ValueError):
                sd.save_test(self.a)
            with self.assertRaises(ValueError):
                sd.save_candidate("Changed", rev)
            marker.unlink()
        self.assertFalse(self.personal.exists())
        self.assertEqual(self.skill.read_bytes(), self.original)

    def test_hard_link_rejected(self):
        rev = sd.state()["candidate"]["rev"]
        os.link(self.skill, self.root / "linked")
        with self.assertRaises(ValueError):
            sd.save_candidate("Changed", rev)
        self.assertEqual(self.skill.read_bytes(), self.original)

    def test_linked_parent_rejected(self):
        target = self.root / "target"
        target.mkdir()
        if os.name == "nt":
            import _winapi
            _winapi.CreateJunction(str(target), str(self.personal))
        else:
            self.personal.symlink_to(target, target_is_directory=True)
        with self.assertRaises(ValueError):
            sd.save_test(self.a)
        self.assertEqual(list(target.iterdir()), [])

    def test_failed_write_does_not_corrupt_test_or_candidate(self):
        rev = sd.state()["candidate"]["rev"]
        with patch.object(os, "fsync", side_effect=OSError("simulated write failure")):
            with self.assertRaises(ValueError):
                sd.save_test(self.a)
            with self.assertRaises(ValueError):
                sd.save_candidate("New prompt", rev)
        self.assertEqual(sd.state()["personal"], [])
        self.assertEqual(self.skill.read_bytes(), self.original)


if __name__ == "__main__":
    unittest.main()
