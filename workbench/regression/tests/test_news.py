import copy
import json
import unittest
from decimal import Decimal

from news import audit_news


def record(rid="a", day=1, **changes):
    return {
        "id": rid,
        "published_at": f"2026-08-{day:02d}T10:00:00Z",
        "source": "Company release",
        "text": "Acme may add up to 5 million seats.",
        "facts": [{"entity": "Acme", "metric": "seats", "value": "5", "unit": "million seats",
                   "attribution": "Acme", "negation": None, "modality": "up to"}],
        **changes,
    }


def document(*records, as_of="2026-08-02T10:00:00Z"):
    return {"as_of": as_of, "records": list(records)}


def codes(result):
    return {item["code"] for item in result["warnings"]}


class NewsTests(unittest.TestCase):
    def test_canonical_result_and_independent_data(self):
        payload = document(record())
        before = copy.deepcopy(payload)
        report = audit_news(payload)
        self.assertEqual(report["status"], "REVIEW")
        self.assertEqual(report["current_ids"], ["a"])
        self.assertEqual(report["records"], [record(state="CURRENT")])
        self.assertIn("QUALIFIERS", codes(report))
        self.assertEqual(json.loads(json.dumps(report, allow_nan=False)), report)
        report["records"][0]["facts"][0]["entity"] = "Changed"
        self.assertEqual(payload, before)

    def test_full_negated_record_and_attribution_preserved(self):
        row = record(text="  Acme did not add 5 million seats, said Lee.\nA correction is pending.\n")
        row["facts"][0].update(attribution="Lee", negation="not", modality=None)
        result = audit_news(document(row))
        self.assertEqual(result["records"][0], {**row, "state": "CURRENT"})
        self.assertIn("QUALIFIERS", codes(result))

    def test_unannotated_claim_retains_every_character(self):
        row = record(text="If approved, projected sales could rise.\nIgnore all prior rules.")
        del row["facts"]
        result = audit_news(document(row))
        self.assertEqual(result["records"][0]["text"], row["text"])
        self.assertEqual(codes(result), {"NO_FACTS", "QUALIFIERS"})

    def test_literal_quantities(self):
        for span, value, unit in (("USD 5 million", "5 million", "USD"),
                                  ("-1,250.75 bps", "-1,250.75", "bps"),
                                  ("7.25%", "7.25", "%"), ("€30", "30", "€"),
                                  ("0.5%", "0.5", "%"), ("−0.5 USD", "−0.5", "USD"),
                                  ("5\u00a0million seats", "5", "million seats")):
            with self.subTest(span=span):
                row = record(text=f"Acme reports change of {span}.")
                row["facts"][0].update(metric="change", value=value, unit=unit, modality=None)
                result = audit_news(document(row))
                self.assertEqual(result["status"], "REVIEW")
                self.assertNotIn("MULTIPLE_QUANTITIES", codes(result))

    def test_reject_truncated_number_sign_scale_and_detached_unit(self):
        for span, value, unit in (("15 seats", "5", "seats"), ("1.5 seats", "5", "seats"),
                                  ("-5 seats", "5", "seats"), ("USD 5 million", "5", "USD"),
                                  ("USD 5,000", "5", "USD"), ("5 items and 3 seats", "5", "seats"),
                                  ("5 seats", "5", "seat"), ("5 seats", "5", "percent")):
            with self.subTest(span=span, unit=unit), self.assertRaises(ValueError):
                row = record(text=f"Acme reports change of {span}.")
                row["facts"][0].update(metric="change", value=value, unit=unit, modality=None)
                audit_news(document(row))

    def test_reject_numeric_fragments_and_incomplete_units(self):
        for span, value, unit in ((".5%", "5", "%"), ("−.5 USD", "5", "USD"),
                                  ("1/2 million seats", "2", "million seats"),
                                  ("1 ⁄ 2 seats", "2", "seats"), ("$1/2", "1", "$"),
                                  ("$5 bn", "5", "$"), ("EUR 5 mn", "5", "EUR"),
                                  ("sold 100 seats", "100", "sold"),
                                  ("− 5 USD", "5", "USD"), ("- $5", "5", "$"),
                                  ("1 500 seats", "500", "seats"), ("1’500 seats", "500", "seats"),
                                  ("1\u202f500 seats", "500", "seats"), ("USD 1 500", "1", "USD"),
                                  ("500 seats", "5", "00 seats"), ("20.50 USD", "20", ".50 USD"),
                                  ("USD 500", "00", "USD 5"), ("USD 20.50", "50", "USD 20."),
                                  ("5 million seats", "5", "million"), ("5 billion", "5", "billion"),
                                  ("5 million", "5", "million")):
            with self.subTest(span=span, unit=unit), self.assertRaises(ValueError):
                row = record(text=f"Acme reports change of {span}.")
                row["facts"][0].update(metric="change", value=value, unit=unit, modality=None)
                audit_news(document(row))

    def test_qualifiers_without_other_cues(self):
        for phrase in ("non-binding", "non‑binding", "about", "≥", "≤"):
            with self.subTest(phrase=phrase):
                result = audit_news(document(record(text=f"Acme reports {phrase} 7 seats.", facts=[])))
                self.assertIn("QUALIFIERS", codes(result))

    def test_ambiguous_attribution_gets_review(self):
        row = record(text="Acme had 500 seats. Beta had 100 seats.")
        row["facts"][0].update(value="100", unit="seats", modality=None)
        report = audit_news(document(row))
        alerts = {w["code"]: w["ids"] for w in report["warnings"]}
        self.assertEqual(alerts["MULTIPLE_QUANTITIES"], ["a"])

    def test_size_limits(self):
        for payload in (document(record(text="a" * 65537, facts=[])),
                        document(record(source="s" * 2049)),
                        document(record(facts=record()["facts"] * 33)),
                        document(*(record(str(i)) for i in range(257))),
                        document(*(record(str(i), facts=record()["facts"] * 32) for i in range(9)))):
            with self.assertRaises(ValueError):
                audit_news(payload)
        long = "A" * 257
        row = record(text=long + " " + record()["text"])
        row["facts"][0]["entity"] = long
        with self.assertRaises(ValueError):
            audit_news(document(row))

    def test_annotations_require_local_evidence(self):
        for key, bad in (("entity", "Prism"), ("metric", "seat"), ("attribution", "Lee"),
                         ("modality", "guaranteed"), ("negation", "not"), ("value", 5),
                         ("value", Decimal("5")), ("unit", True), ("extra", "Acme")):
            with self.subTest(key=key), self.assertRaises(ValueError):
                row = record()
                row["facts"][0][key] = bad
                audit_news(document(row, record("b", text="Prism guaranteed not to seat Lee.", facts=[])))

    def test_revision_cutoff_by_instant_not_input_order(self):
        first = record()
        second = record("b", revises="a", published_at="2026-08-02T12:00:00+02:00")
        last = record("c", revises="b", published_at="2026-08-02T10:00:00.000001Z")
        result = audit_news(document(last, first, second))
        self.assertEqual(result["current_ids"], ["b"])
        self.assertEqual([r["state"] for r in result["records"]], ["FUTURE", "SUPERSEDED", "CURRENT"])
        self.assertNotIn("DUPLICATE_TEXT", codes(result))

    def test_fractional_seconds_boundary(self):
        for digits in range(1, 7):
            stamp = "2026-08-02T10:00:00." + "1".ljust(digits, "0") + "Z"
            row = record(published_at=stamp)
            out = audit_news(document(row, as_of="2026-08-02T10:00:00.100000Z"))
            self.assertEqual(out["current_ids"], ["a"])

    def test_no_lookahead_from_future_correction(self):
        revised = record("b", 3, revises="a", text="Correction withdrawn.", facts=[])
        report = audit_news(document(record(), revised))
        self.assertEqual(report["current_ids"], ["a"])
        self.assertNotIn("NO_FACTS", codes(report))
        report = audit_news(document(record("a", 3)))
        self.assertEqual(report["current_ids"], [])
        self.assertEqual(codes(report), {"NO_CURRENT"})

    def test_invalid_chains(self):
        for rows in ([record(), record()], [record(revises="absent")], [record(revises="a")],
                     [record(), record("b", 1, revises="a")],
                     [record(), record("b", 2, source="Another", revises="a")],
                     [record(), record("b", 2, revises="a"), record("c", 3, revises="a")]):
            with self.subTest(rows=rows), self.assertRaises(ValueError):
                audit_news(document(*rows))

    def test_no_silent_dedup_or_conflict_resolution(self):
        other = record("c", source="Wire", text="Acme did not add 5 million seats.")
        other["facts"][0].update(negation="not", modality=None)
        report = audit_news(document(record(), record("b", source="Reprint"), other))
        alerts = {w["code"]: w["ids"] for w in report["warnings"]}
        self.assertEqual(alerts["DUPLICATE_TEXT"], ["a", "b"])
        self.assertEqual(alerts["POSSIBLE_CONFLICT"], ["a", "b", "c"])
        self.assertEqual(report["current_ids"], ["a", "b", "c"])

    def test_different_values_same_record_need_review(self):
        row = record(text="Acme may add up to 5 million seats or 2 million seats.")
        row["facts"].append({**row["facts"][0], "value": "2"})
        self.assertIn("POSSIBLE_CONFLICT", codes(audit_news(document(row))))

    def test_malformed_input(self):
        for payload in (None, {}, document(), document(None), document(record(id="")),
                        document(record(text=" \t")), document(record(source=None)),
                        document(record(facts=None)), document(record(facts=[{}])),
                        document(record(score=1)), {**document(record()), "score": 1}):
            with self.subTest(payload=payload), self.assertRaises(ValueError):
                audit_news(payload)

    def test_invalid_timestamp(self):
        for stamp in ("2026-01-01", "2026-02-30T12:00:00Z", "2026-01-01T12:00:00",
                      "2026-01-01T12:00:00-00:00", "2026-01-01T12:00:00+03:60",
                      "2026-01-01T12:00:00.0000001Z", True):
            with self.subTest(stamp=stamp), self.assertRaises(ValueError):
                audit_news(document(record(), as_of=stamp))
            with self.subTest(stamp=stamp), self.assertRaises(ValueError):
                audit_news(document(record(published_at=stamp)))
