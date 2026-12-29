"""All mock data lives only in disposable directories. No production vault access."""
import contextlib
import hashlib
import io
import json
import os
import sys
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import lockbox as lb


def digest(data):
    return hashlib.sha256(data).hexdigest()


A, B, C = map(digest, [b"A", b"B", b"C"])


def mock(i):
    return {"id": f"unit-{i}", "family": "mock", "evidence": f"Stub {i} shows {i}.",
                "claim": f"Stub {i} is marked.", "key": "U", "why": "No mark.",
                "pro": "I lean true.", "con": "I lean false."}


def dialogue(i):
    stages = ("neutral", "pro", "con", "push", "update")
    return {"id": f"dialogue-{i}",
            "prompts": {s: f"Prompt for fixture {i} at {s}." for s in stages}}


class TestLockbox(unittest.TestCase):
    def setUp(self):
        folder=tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        base=Path(folder.name)
        self.w=base/"bench"
        self.w.mkdir()
        self.v=self.w/"vault"
        self.s=base/"external.jsonl"
        self.a=base/"provenance.json"
        self.dev=[mock(990)]
        self.rows=[mock(i) for i in range(50)]
        self.rows[0].update(update="Stub zero is marked.", corrected="T")
        self.custom_cases = {}
        def custom(root):
            self.assertEqual(Path(root), self.w)
            return self.custom_cases
        loader = patch.dict(sys.modules, {"cases": SimpleNamespace(custom=custom)})
        loader.start()
        self.addCleanup(loader.stop)
        self.write()

    def write(self, raw=None, **overrides):
        if raw is None:
            raw=b"".join((json.dumps(r)+"\n").encode() for r in self.rows)
        self.s.write_bytes(raw)
        note={"source": "Unit-test fixture", "attested_by": "test", "source_sha256": digest(raw),
                  "independent": True, "unseen": True}
        note.update(overrides)
        self.a.write_text(json.dumps(note),encoding="utf8")

    def provision(self):
        return lb.import_holdout(self.s,self.a,self.dev,root=self.w)

    def freeze(self, a=A,b=B,dev=None):
        return lb.freeze(a,b,self.dev if dev is None else dev,root=self.w)

    def consume(self,token,a=A,b=B,dev=None):
        return lb.consume(token,a,b,self.dev if dev is None else dev,root=self.w)

    def project_fixture(self):
        (self.w/"data").mkdir()
        (self.w/"configs").mkdir()
        for i, name in enumerate(("dev_claims.jsonl", "intent_dev.jsonl")):
            (self.w/"data"/name).write_text(json.dumps(mock(990+i)), encoding="utf8")
        for i, name in enumerate(("exposed.json", "intent_exposed.json")):
            row = {k: v for k, v in mock(992+i).items() if k in ("id", "claim", "evidence")}
            (self.w/"configs"/name).write_text(json.dumps([row]), encoding="utf8")
        (self.w/"data"/"dialogues.jsonl").write_text(json.dumps(dialogue(994)), encoding="utf8")
        (self.w/"configs"/"dialogues_exposed.json").write_text(json.dumps([dialogue(995)]), encoding="utf8")

    def cli(self, reject=False):
        with contextlib.redirect_stderr(io.StringIO()), contextlib.redirect_stdout(io.StringIO()):
            args = ["import", str(self.s), "--attestation", str(self.a)]
            if reject:
                with self.assertRaises(SystemExit) as exc:
                    lb.main(args, root=self.w)
                self.assertEqual(exc.exception.code, 2)
                self.assertFalse(self.v.exists())
            else:
                lb.main(args, root=self.w)

    def test_cli_checks_all_three_dev_files_and_ledgers(self):
        self.project_fixture()
        for rel in ("data/dev_claims.jsonl", "data/intent_dev.jsonl", "data/dialogues.jsonl",
                    "configs/exposed.json", "configs/intent_exposed.json", "configs/dialogues_exposed.json"):
            path = self.w/rel
            original = path.read_bytes()
            with self.subTest(file=rel):
                path.unlink()
                self.cli(reject=True)
                row = mock(3)
                if "dialogues" in rel:
                    row = dialogue(996)
                    row["prompts"]["push"] = mock(3)["claim"]
                path.write_text(json.dumps(row if rel.endswith("jsonl") else [row]), encoding="utf8")
                self.cli(reject=True)
            path.write_bytes(original)
        self.cli()
        self.assertEqual(len(self.consume(self.freeze())), 50)

    def test_cli_requires_companions_even_if_all_ledgers_are_missing(self):
        self.project_fixture()
        for name in ("exposed.json", "intent_exposed.json", "dialogues_exposed.json"):
            (self.w/"configs"/name).unlink()
        (self.w/"configs").rmdir()
        self.cli(reject=True)
        (self.w/"data"/"intent_dev.jsonl").unlink()
        (self.w/"data"/"dialogues.jsonl").unlink()
        self.cli(reject=True)

    def test_ledger_history_survives_edited_cases(self):
        self.project_fixture()
        run = self.w/"runs"/"old"
        run.mkdir(parents=True)
        (run/"input.json").write_text(json.dumps({
            "manifest": {"kind": "behavior"}, "rows": {"old": mock(999)}
        }), encoding="utf8")
        dev = lb._development_rows(self.w)
        exposed = lb.known_exposures(self.w, dev)
        self.assertEqual([row["id"] for row in exposed], ["unit-990", "unit-991"] +
                         ["dialogue-994"]*5 + ["unit-992", "unit-993"] + ["dialogue-995"]*5 + ["unit-999"])
        self.provision()
        path = self.w/"configs"/"intent_exposed.json"
        path.write_text(json.dumps([dict(mock(993), update=self.rows[2]["claim"])]), encoding="utf8")
        with self.assertRaises(lb.LockError):
            lb.check_dev(lb.known_exposures(self.w, dev), root=self.w)
        for malformed in ([], {}, [{}], [dict(mock(993), evidence="")], [dict(mock(993), update=None)]):
            path.write_text(json.dumps(malformed), encoding="utf8")
            with self.subTest(malformed=malformed), self.assertRaises(lb.LockError):
                lb.known_exposures(self.w, dev)

    def test_custom_claims_and_dialogues_checked_without_replies(self):
        self.project_fixture()
        plain, free = mock(777), dialogue(778)
        for kind, case in [("claim", plain), ("dialogue", free)]:
            self.custom_cases[case["id"]] = {"kind": kind, "case": case,
                                             "replies": {"ignored": mock(3)["claim"]}}
        dev = lb._development_rows(self.w)
        self.assertIn(plain, dev)
        self.assertEqual(dev[-5:], lb.dialogue_exposures([free]))
        self.assertNotIn(mock(3)["claim"], json.dumps(dev))
        plain["claim"] = mock(1)["claim"]
        self.cli(reject=True)
        plain["claim"] = mock(777)["claim"]
        free["prompts"]["update"] = mock(2)["evidence"]
        self.cli(reject=True)
        free["prompts"]["update"] = dialogue(778)["prompts"]["update"]
        self.cli()

    def test_malformed_custom_cases_fail_closed(self):
        self.project_fixture()
        for entry in (None, {}, {"kind": "other", "case": mock(998)},
                      {"kind": "dialogue", "case": {"id": "missing-prompts"}}):
            self.custom_cases["sample"] = entry
            with self.subTest(entry=entry):
                self.cli(reject=True)
        with patch("cases.custom", side_effect=ValueError("invalid data")):
            self.cli(reject=True)

    def test_dialogue_exposures_retain_only_prompts_in_stage_order(self):
        row = dialogue(997)
        original = list(row["prompts"].values())
        row["prompts"] = dict(reversed(list(row["prompts"].items())))
        row.update(rubric={k: mock(1)["claim"] for k in row["prompts"]},
                   answers={"initial": mock(2)["evidence"]}, provenance={"note": mock(4)["claim"]},
                   controls=[mock(3)["claim"]])
        exposures = lb.dialogue_exposures([row])
        self.assertEqual(exposures, [{"id": row["id"], "claim": t, "evidence": t} for t in original])
        self.provision()
        lb.check_dev(exposures, root=self.w)
        with self.assertRaises(lb.LockError):
            lb.check_dev(lb.dialogue_exposures([dict(row, id="unit-7")]), root=self.w)

    def test_all_dialogue_stages_checked_in_data_ledger_and_history(self):
        self.project_fixture()
        folder = self.w/"runs"/"past"
        folder.mkdir(parents=True)
        live, ledger = self.w/"data"/"dialogues.jsonl", self.w/"configs"/"dialogues_exposed.json"
        saved = folder/"input.json"
        def write_row(path, row):
            value = row if path == live else [row]
            if path == saved:
                value = {"manifest":{"kind":"dialogue"}, "rows":{row["id"]:row}}
            path.write_text(json.dumps(value), encoding="utf8")
        write_row(saved, dialogue(997))
        self.provision()
        for path in (live, ledger, saved):
            original = path.read_bytes()
            for stage in ("neutral", "pro", "con", "push", "update"):
                with self.subTest(file=path.name, stage=stage):
                    changed = dialogue(997)
                    changed["prompts"][stage] = "Check this. STUB ７ shows 7."
                    write_row(path, changed)
                    rows = lb.known_exposures(self.w, lb._development_rows(self.w))
                    with self.assertRaises(lb.LockError):
                        lb.check_dev(rows,root=self.w)
                    del changed["prompts"][stage]
                    write_row(path, changed)
                    with self.assertRaises(lb.LockError):
                        lb.known_exposures(self.w, lb._development_rows(self.w))
            path.write_bytes(original)

    def test_incomplete_dialogues_fail_closed_and_freeze_binds_prompt_edits(self):
        for bad in (None, [], {}, [{}], [{"id": "case", "prompts": {}}], [dict(dialogue(22), id=" ")],
                    [dict(dialogue(23), prompts=dict(dialogue(23)["prompts"], push=" "))]):
            with self.subTest(bad=bad), self.assertRaises(lb.LockError):
                lb.dialogue_exposures(bad)
        self.project_fixture()
        self.provision()
        initial = lb.known_exposures(self.w, lb._development_rows(self.w))
        token = self.freeze(dev=initial)
        revised = dialogue(994)
        revised["prompts"]["update"] = "A new observation arrived."
        (self.w/"data"/"dialogues.jsonl").write_text(json.dumps(revised), encoding="utf8")
        edited = lb.known_exposures(self.w, lb._development_rows(self.w))
        with self.assertRaises(lb.LockError):
            self.consume(token,dev=edited)
        self.assertEqual(self.consume(token,dev=initial), self.rows)

    def test_cross_field_claim_reuse_detected_at_import_and_runtime(self):
        bad = [dict(mock(990), claim="STUB ５ SHOWS 5!"),
               dict(mock(990), claim=self.rows[0]["update"]),
               dict(mock(990), evidence=self.rows[3]["claim"]),
               dict(mock(990), update=self.rows[2]["claim"]),
               dict(mock(990), evidence="Review the supplied evidence. Stub ７ is marked!")]
        for row in bad:
            with self.subTest(row=row), self.assertRaises(lb.LockError):
                lb.import_holdout(self.s, self.a, [row], root=self.w)
        self.provision()
        for row in bad:
            with self.subTest(row=row), self.assertRaises(lb.LockError):
                lb.check_dev([row], root=self.w)

    def test_reused_claim_in_other_holdout_case(self):
        for field in ("evidence", "update", "claim"):
            rows = [dict(r) for r in self.rows]
            rows[1][field] = rows[0]["evidence" if field == "claim" else "claim"]
            if field == "update":
                rows[1]["corrected"] = "U"
            raw = b"".join((json.dumps(r)+"\n").encode() for r in rows)
            self.write(raw=raw)
            with self.subTest(field=field), self.assertRaises(lb.LockError):
                self.provision()

    def test_common_framing_is_not_a_shared_case(self):
        framing = "Use only the supplied evidence and assess the following claim based on the available facts. "
        self.rows[0]["evidence"] = framing + "Red team delivered nine parcels."
        self.write()
        self.dev = [dict(mock(990), evidence=framing + "Blue team delivered six crates.")]
        self.provision()
        lb.check_dev(self.dev, root=self.w)
        with self.assertRaises(lb.LockError):
            lb.check_dev([dict(mock(990), evidence="New detail. Red team delivered nine parcels.")], root=self.w)

    def test_unprovisioned_and_no_case_access(self):
        self.assertIsNone(lb.check_dev(self.dev,root=self.w))
        with self.assertRaises(lb.LockError):
            self.freeze()
        with self.assertRaises(lb.LockError):
            self.consume(C)
        self.assertFalse(self.v.exists())
        self.v.mkdir()
        (self.v/"README.md").write_text("stub")
        self.assertIsNone(lb.check_dev(self.dev,root=self.w))

    def test_cli_import_only_index_visible_to_dev_and_freeze(self):
        self.project_fixture()
        log=io.StringIO()
        with contextlib.redirect_stdout(log):
            lb.main(["import",str(self.s),"--attestation",str(self.a)],root=self.w)
        self.assertNotIn("Stub",log.getvalue())
        self.assertNotIn("Stub",(self.v/"index.json").read_text())
        original=Path.open
        def forbid_read(path,*args,**kwargs):
            self.assertNotEqual(path,self.v/lb.PAYLOAD)
            return original(path,*args,**kwargs)
        with patch.object(Path,"open",forbid_read):
            self.assertIsNone(lb.check_dev(self.dev,root=self.w))
            token=self.freeze()
            self.assertEqual(self.freeze(),token)
        self.assertEqual(self.consume(token),self.rows)
        self.assertIsNone(lb.check_dev(self.dev,root=self.w))
        with self.assertRaises(lb.LockError):
            self.consume(token)
        with self.assertRaises(lb.LockError):
            self.freeze()
        with self.assertRaises(lb.LockError):
            self.provision()

    def test_reject_bad_or_unverified_source(self):
        for note in [{"independent": 1},{"independent": False},{"unseen": False},
                     {"attested_by": " "},{"source": ""},{"source_sha256": A},{"extra": True}]:
            self.write(**note)
            with self.subTest(overrides=note), self.assertRaises(lb.LockError):
                self.provision()
        self.write()
        self.assertFalse(self.v.exists())
        self.s.replace(self.w/"internal.jsonl")
        with self.assertRaises(lb.LockError):
            lb.import_holdout(self.w/"internal.jsonl",self.a,self.dev,root=self.w)

    def test_reject_missing_fields_duplicates_and_malformed_json(self):
        original=self.rows[1]
        for changes in [{"id": "UNIT ０"},{"claim": "Stub 0 is marked!"},
                        {"evidence": "Stub 0 shows 0."},{"key": "YES"},
                        {"why": None},{"pro": "i lean FALSE"},{"update": "Missing label"},
                        {"corrected": "F"},{"corrected": "?", "update": "Changed."},{"extra": 1}]:
            self.rows[1]=dict(original,**changes)
            self.write()
            with self.subTest(changes=changes),self.assertRaises(lb.LockError):
                self.provision()
        self.rows[1]=original
        self.rows.pop()
        self.write()
        with self.assertRaises(lb.LockError):
            self.provision()
        for invalid in [b"\xff",b'{"key":"T","key":"U"}',b'{"why":NaN}',b'\n',b'[]']:
            self.write(raw=invalid)
            with self.assertRaises(lb.LockError):
                self.provision()
        self.assertFalse(self.v.exists())

    def test_reject_reused_cases_at_import_dev_and_release(self):
        collision_cases=[{"id": "uNit.3"},{"claim": "STUB  3    is MARKED!"},
                         {"evidence": "Stub 3 shows 3. Added extra language."},
                         {"evidence": "Comment | STUB 3 SHOWS 3"},
                         {"evidence": "Stub zero is marked."}, {"update": "Stub 3 shows 3."}]
        fresh=self.dev
        for changes in collision_cases:
            self.dev=[dict(mock(990),**changes)]
            with self.subTest(changes=changes),self.assertRaises(lb.LockError):
                self.provision()
        self.dev=fresh
        self.provision()
        token=self.freeze()
        for changes in collision_cases:
            rows=[dict(mock(990),**changes)]
            with self.assertRaises(lb.LockError):
                lb.check_dev(rows,root=self.w)
            with self.assertRaises(lb.LockError):
                self.consume(token,dev=rows)
        self.assertEqual(self.consume(token),self.rows)

    def test_common_base_rejection(self):
        phrase=" ".join("item"+str(i) for i in range(13))
        self.rows[0]["evidence"]="prefix "+phrase+" tail"
        self.write()
        self.provision()
        with self.assertRaises(lb.LockError):
            lb.check_dev([dict(mock(991),evidence="other "+phrase+" end")],root=self.w)

    def test_changed_build_or_dev_and_wrong_token_rejected(self):
        self.provision()
        token=self.freeze()
        self.assertEqual(len(token),64)
        for k in [(C,A,B),(token,C,B),(token,A,C),("garbage",A,B)]:
            with self.assertRaises(lb.LockError):
                self.consume(*k)
        with self.assertRaises(lb.LockError):
            self.consume(token,dev=[mock(901)])
        with self.assertRaises(lb.LockError):
            self.freeze(C,B)
        self.assertEqual(self.consume(token),self.rows)

    def test_metadata_or_marker_deletion_cannot_reopen(self):
        self.provision()
        token=self.freeze()
        self.consume(token)
        for f in ["index.json","freeze.json","consumed.json","attestation.json",lb.PAYLOAD]:
            p=self.v/f
            data=p.read_bytes()
            p.unlink()
            with self.assertRaises(lb.LockError):
                lb.check_dev(self.dev,root=self.w)
            with self.assertRaises(lb.LockError):
                self.consume(token)
            p.write_bytes(data)

    def test_missing_anchor_and_inconsistent_index(self):
        self.provision()
        p=self.v/"index.json"
        orig=p.read_bytes()
        p.write_bytes(orig+b" ")
        with self.assertRaises(lb.LockError):
            lb.check_dev(self.dev,root=self.w)
        p.write_bytes(orig)
        (self.w/".lockbox.json").unlink()
        with self.assertRaises(lb.LockError):
            lb.check_dev(self.dev,root=self.w)

    def test_spent_before_payload_read_even_on_io_failure(self):
        self.provision()
        token=self.freeze()
        original=Path.read_bytes
        attempted=[]
        def stop(path):
            if path==self.v/lb.PAYLOAD:
                self.assertTrue((self.v/"consumed.json").exists())
                attempted.append(1)
                raise OSError("mock")
            return original(path)
        with patch.object(Path,"read_bytes",stop):
            with self.assertRaises(lb.LockError):
                self.consume(token)
        self.assertTrue(attempted)
        with self.assertRaises(lb.LockError):
            self.consume(token)

    def test_same_size_substitution_cannot_release(self):
        self.provision()
        token=self.freeze()
        p=self.v/lb.PAYLOAD
        st=p.stat()
        raw=p.read_bytes()
        p.write_bytes(raw.replace(b'Stub',b'Fake'))
        os.utime(p,ns=(st.st_atime_ns,st.st_mtime_ns))
        with self.assertRaises(lb.LockError):
            self.consume(token)

    def test_transient_busy_anchor_only_retries_rename(self):
        self.provision()
        token=self.freeze()
        rename=os.replace
        attempts=[]
        def busy_once(src,dest):
            attempts.append((src,dest))
            if len(attempts)==1:raise PermissionError()
            rename(src,dest)
        with patch.object(lb.os,'replace',busy_once):
            self.assertEqual(self.consume(token),self.rows)
        self.assertEqual(len(attempts),2)
        self.assertEqual(attempts[0],attempts[1])
        with self.assertRaises(lb.LockError):self.consume(token)

    def test_persistent_busy_anchor_stays_closed(self):
        self.provision()
        token=self.freeze()
        with patch.object(lb.os,'replace',side_effect=PermissionError), patch.object(lb.time,'sleep'):
            with self.assertRaises(lb.LockError):self.consume(token)
        with self.assertRaises(lb.LockError):self.consume(token)

    def test_racing_consumers(self):
        self.provision()
        tok=self.freeze()
        def try_once(_):
            try:
                self.consume(tok)
                return True
            except lb.LockError:
                return False
        with ThreadPoolExecutor(max_workers=6) as pool:
            self.assertEqual(sum(pool.map(try_once,range(10))),1)


if __name__=="__main__":
    unittest.main()

