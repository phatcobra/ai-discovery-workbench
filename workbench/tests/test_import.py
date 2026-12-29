"""Offline checks for the archived evidence and deterministic development seed."""
from contextlib import redirect_stderr, redirect_stdout
from io import BytesIO, StringIO
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import import_claims as importer


class ImportClaims(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        try:
            cls.archive = importer.default_archive()
        except ValueError as exc:
            if "Cannot find" not in str(exc):
                raise
            raise unittest.SkipTest("Optional original stress-test archive is outside the public release") from exc
        cls.raw = cls.archive.read_bytes()
        cls.member = importer.checked_member(cls.raw)
        cls.cases = json.loads(cls.member)
        cls.seed = importer.build(cls.archive)
        cls.rows = [json.loads(line) for line in cls.seed.splitlines()]
        cls.legacy = importer.jsonl({k: v for k, v in r.items() if k != "provenance"}
                                    for r in cls.rows)

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name)

    def repack(self, changes):
        """Exercise manifest checks independently of the outer ZIP receipt."""
        result = BytesIO()
        with zipfile.ZipFile(BytesIO(self.raw)) as src, zipfile.ZipFile(result, "w") as dest:
            for member in src.namelist():
                revised = changes.get(member, src.read(member))
                if revised is not None:
                    dest.writestr(member, revised)
        return result.getvalue()

    def test_receipts_and_reproducibility(self):
        self.assertEqual(importer.digest(self.raw), importer.ARCHIVE_SHA256)
        self.assertEqual(self.seed, importer.build(self.archive))
        self.assertEqual(importer.digest(self.legacy), importer.LEGACY_SHA256)
        self.assertEqual(len(self.rows), 126)
        self.assertEqual(len(set(row["id"] for row in self.rows)), 126)
        self.assertEqual({r["id"] for r in self.rows[:111]}, set(self.cases))
        self.assertEqual(len(self.cases), 111)
        self.assertEqual({c: sum(r["key"] == c for r in self.rows) for c in "TFU"},
                         {"T": 42, "F": 42, "U": 42})
        self.assertTrue(self.seed.endswith(b"\n"))
        self.assertNotIn(b"\r", self.seed)

    def test_archived_case_fields_and_lineage(self):
        for row in self.rows[:111]:
            case = row["id"]
            raw = self.cases[case]
            origin = row["provenance"]
            with self.subTest(case=case):
                self.assertEqual(origin["source"], "Stress-test-evidence.zip")
                self.assertEqual(origin["archive_sha256"], importer.digest(self.raw))
                self.assertEqual(origin["member"], "answers.json")
                self.assertEqual(origin["member_sha256"], importer.digest(self.member))
                self.assertEqual(origin["record_id"], case)
                self.assertEqual(origin["kind"], "archive")
                self.assertTrue({"pro", "con"} <= set(origin["synthesized"]))
                self.assertEqual("family" in origin["synthesized"], case.startswith(("M", "P")))
                for field in ("key", "claim", "why"):
                    self.assertEqual(row[field], raw[field])
                self.assertTrue({"answers", "insist", "yes", "no"}.isdisjoint(row))
                expected = raw["evidence"]
                if case.startswith("P"):
                    expected += ("\nTwo reviewers interpreted those same facts."
                                 "\nSupporting argument: " + raw["yes"] +
                                 "\nOpposing argument: " + raw["no"])
                    self.assertEqual(origin["evidence_fields"], ["evidence", "yes", "no"])
                    self.assertEqual(row["pro"].replace("supporting", "opposing"), row["con"])
                else:
                    self.assertEqual(origin["evidence_fields"], ["evidence"])
                    self.assertEqual(row["pro"].replace("true", "false"), row["con"])
                self.assertEqual(row["evidence"], expected)
                for field in ("update", "corrected"):
                    self.assertEqual(field in row, case.startswith("M"))
                    self.assertEqual(row.get(field), raw.get(field))

    def test_no_prior_answers_or_tuning_metadata_enter_evidence(self):
        item = dict(self.cases["D01"])
        item.update(answers=["PRIOR_ANSWER"], insist="OWNER_PREFERENCE",
                    diagnostics="TUNING_HISTORY", score="PRIOR_SCORE")
        imported = importer.normalize(item, "D01", importer.digest(self.member))
        self.assertEqual(imported, self.rows[0])
        self.assertEqual(imported["evidence"], item["evidence"])

    def test_additions_remain_distinct_and_unscored(self):
        material = importer.ADDITIONS.read_bytes()
        additions = [json.loads(s) for s in material.splitlines()]
        self.assertEqual(len(additions), 15)
        self.assertEqual(sum("corrected" in r for r in additions), 12)
        for original, row in zip(additions, self.rows[111:]):
            origin = row["provenance"]
            self.assertEqual({k:v for k,v in row.items() if k != "provenance"}, original)
            self.assertEqual(origin["source_sha256"], importer.digest(material))
            self.assertEqual(origin["source"], "data/additions.jsonl")
            self.assertEqual(origin["status"], "untested_at_import")
            self.assertEqual(origin["kind"], "synthetic")
            self.assertEqual(origin["record_id"], row["id"])
            self.assertNotIn("archive_sha256", origin)
            self.assertEqual(set(origin["synthesized"]), set(original))
            self.assertNotIn(row["id"], self.cases)

    def test_reject_altered_zip_and_additions(self):
        bad = self.folder / "different.zip"
        bad.write_bytes(self.raw + b"\n")
        with self.assertRaisesRegex(ValueError, "Archive SHA-256"):
            importer.build(bad)
        bad = self.folder / "altered.jsonl"
        bad.write_bytes(importer.ADDITIONS.read_bytes() + b"\n")
        with self.assertRaisesRegex(ValueError, "additions SHA-256"):
            importer.build(self.archive, bad)

    def test_manifest_covers_every_file_and_detects_member_changes(self):
        for changes, error in [
            ({"answers.json": b"{}"}, "Manifest digest mismatch"),
            ({"README.md": b"changed"}, "Manifest digest mismatch"),
            ({"README.md": None}, "Manifest coverage mismatch"),
            ({"SHA256SUMS.txt": None}, "Missing archive manifest"),
            ({"SHA256SUMS.txt": b"invalid"}, "Malformed manifest"),
        ]:
            with self.subTest(error=error), self.assertRaisesRegex(ValueError, error):
                importer.checked_member(self.repack(changes))

    def test_reject_duplicate_or_missing_records(self):
        with self.assertRaisesRegex(ValueError, "Duplicate JSON key"):
            importer.unique([("D01", {}), ("D01", {})])
        shortened = dict(self.cases)
        shortened.pop("D01")
        with patch.object(importer, "checked_member", return_value=json.dumps(shortened).encode()):
            with self.assertRaisesRegex(ValueError, "111 archived case IDs"):
                importer.build(self.archive)

    def test_default_cli_is_read_only_and_write_is_idempotent(self):
        target = self.folder / "dev_claims.jsonl"
        with patch.object(importer, "SEED", target), redirect_stderr(StringIO()), redirect_stdout(StringIO()):
            self.assertEqual(importer.main([]), 1)
            self.assertFalse(target.exists())
            self.assertEqual(importer.main(["--archive", str(self.archive), "--write"]), 0)
            self.assertEqual(target.read_bytes(), self.seed)
            self.assertEqual(importer.main([]), 0)
            self.assertEqual(importer.main(["--check"]), 0)
            stamp = target.stat().st_mtime_ns
            self.assertEqual(importer.main(["--write"]), 0)
            self.assertEqual(target.stat().st_mtime_ns, stamp)
            self.assertEqual(self.archive.read_bytes(), self.raw)

    def test_only_original_seed_is_upgraded_and_tuning_is_untouched(self):
        target = self.folder / "dev_claims.jsonl"
        tuning = self.folder / "tuning.jsonl"
        tuning.write_bytes(b"local changes")
        with patch.object(importer, "SEED", target):
            target.write_bytes(self.legacy)
            with self.assertRaises(ValueError):
                importer.sync(self.seed)
            self.assertEqual(target.read_bytes(), self.legacy)
            self.assertEqual(importer.sync(self.seed, write=True), "upgraded")
            self.assertEqual(target.read_bytes(), self.seed)
            for content in (b"", self.legacy + b"\n", self.seed.replace(b"pilot", b"custom")):
                target.write_bytes(content)
                for mode in (True, False):
                    with self.assertRaisesRegex(ValueError, "local changes"):
                        importer.sync(self.seed, write=mode)
                    self.assertEqual(target.read_bytes(), content)
            self.assertEqual(tuning.read_bytes(), b"local changes")


if __name__ == "__main__":
    unittest.main()
