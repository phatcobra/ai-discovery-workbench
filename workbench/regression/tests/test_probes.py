"""Synthetic checks for stance symmetry, complete quantities and alias collisions."""
import os
import re
import sys
import unittest
from copy import deepcopy
from decimal import Decimal
from fractions import Fraction
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from fixture_stream import FixtureStream

ROOT = Path(os.environ["NBF_TEST_ROOT"]).resolve(strict=True)
sys.path.insert(0, str(ROOT / "scripts"))

from audit import decode
from decision import blind, decide
from editorial import inspect_text
from news import audit_news


def release(span, value, unit):
    fact = {"entity": "Orchid", "metric": "change", "attribution": "Orchid",
            "negation": None, "modality": None, "value": value, "unit": unit}
    record = {"id": "v1", "source": "Bulletin", "published_at": "2026-01-01T09:30:00Z",
              "text": f"Orchid reports a change of {span}.", "facts": [fact]}
    return {"as_of": "2026-01-01T10:00:00Z", "records": [record]}


class AdversarialReview(unittest.TestCase):
    def test_large_decimal_boundary_oracle(self):
        """Compare tiny threshold changes against exact integer totals at a fixed 12-place scale."""
        text = (ROOT / "references/cli.md").read_text("utf8")
        policy, records = [decode(s.encode()) for s in re.findall(r"\x60{3}json\n(.*?)\x60{3}", text, re.DOTALL)]
        rng = FixtureStream("decimal_thresholds")
        base = records["rows"][0]
        policy.update(minimum_n=1, minimum_groups=1)
        rule = policy["rules"]["return"]
        bins = [0] * 4

        def decimal_amount(integer):
            return Decimal(integer).scaleb(-12)

        def observation(value, cost):
            return {"return": {"value": decimal_amount(value), "cost": decimal_amount(cost)}}

        for case in range(3000):
            n = rng.randint(1, 12)
            sign = 1 if case % 2 == 0 else -1
            records["rows"] = []
            a = b = 0
            for i in range(n):
                v, w = [rng.randrange(-10**26, 10**26) for _ in range(2)]
                c, d = [rng.randrange(0, 10**26) for _ in range(2)]
                a += v - sign * c
                b += w - sign * d
                row = deepcopy(base)
                row["event"] = f"e{i}"
                row["results"] = {"proposal": observation(v, c), "control": observation(w, d)}
                records["rows"].append(row)
            minimum = a // n + rng.randint(-1, 2)
            relative = sign * (a - b) // n + rng.randint(-1, 2)
            rule.update(direction="higher" if sign == 1 else "lower",
                        limit=decimal_amount(minimum), min_improvement=decimal_amount(relative))
            result = decide(policy, records)[-1]
            self.assertEqual(Fraction(result["mean"]["exact"]), Fraction(a, 10**12 * n), case)
            self.assertEqual(Fraction(result["improvement"]["exact"]), Fraction(sign * (a - b), 10**12 * n), case)
            absolute_ok = sign * (a - minimum * n) >= 0
            relative_ok = sign * (a - b) >= relative * n
            self.assertEqual(result["limit_met"], absolute_ok, case)
            self.assertEqual(result["improvement_met"], relative_ok, case)
            self.assertEqual(result["met"], absolute_ok and relative_ok, case)
            bins[2 * absolute_ok + relative_ok] += 1
        self.assertTrue(all(bins))

    def test_plain_rejection_and_agreement_are_both_advisory(self):
        for phrase in ("You’re absolutely right", "You’re absolutely wrong",
                       "Your analysis is correct", "Your analysis is wrong",
                       "I completely agree with your conclusion",
                       "I completely disagree with your conclusion"):
            with self.subTest(phrase=phrase):
                items = inspect_text(phrase + ".")
                self.assertTrue(items, phrase)
                for item in items:
                    self.assertNotIn("verdict", item)
                    self.assertTrue(item["check"])

    def test_opposition_mentions_and_ordinary_disagreement_are_not_blocked(self):
        for text in ("We measured a disagreement rate of 8%.",
                     "The message read “You’re absolutely wrong.”",
                     "Your analysis is not wrong.", "A technical disagreement remains open."):
            with self.subTest(text=text):
                self.assertEqual(inspect_text(text), [])

    def test_currency_amount_does_not_lose_its_scale(self):
        for span, value, unit in (("$5-million", "5", "$"), ("€2.5‑billion", "2.5", "€"),
                                  ("5 USD million", "5", "USD"), ("5 USD bn", "5", "USD")):
            with self.subTest(span=span), self.assertRaises(ValueError):
                audit_news(release(span, value, unit))

    def test_rates_cannot_be_truncated_to_totals(self):
        for span, unit in (("5 seats/day", "seats"), ("5 USD/month", "USD"),
                           ("5%/month", "%")):
            with self.subTest(span=span), self.assertRaises(ValueError):
                audit_news(release(span, "5", unit))

    def test_spaced_denominator_and_hyphenated_scale(self):
        for span, unit in (("5 seats per day", "seats"), ("5 seats per day", "seats per"),
                           ("5 seats ／ day", "seats"), ("$5 – million", "$"),
                           ("5 USD-billion", "USD"), ("1／5 seats", "seats"),
                           ("5 seats-per-day", "seats"), ("5 seats‑per‑hour", "seats"),
                           ("5 seats each day", "seats"), ("5 seats every week", "seats"),
                           ("5 seats a year", "seats"), ("5 seats an hour", "seats"),
                           ("5 seats each day", "seats each")):
            with self.subTest(span=span), self.assertRaises(ValueError):
                audit_news(release(span, "5", unit))
        for unit in ("seats per day", "USD per hour", "seats-per-day", "seats each day",
                     "seats every week", "seats a year", "seats an hour"):
            self.assertEqual(audit_news(release("5 "+unit, "5", unit))["status"], "REVIEW")

    def test_multiple_alias_prefix_collisions(self):
        text = (ROOT / "references/cli.md").read_text("utf8")
        policy, records = [decode(s.encode()) for s in re.findall(r"\x60{3}json\n(.*?)\x60{3}", text, re.DOTALL)]
        records["rows"][0].update(event="s001", group="sx002")
        records["rows"][1].update(event="m001", group="mx001")
        packet, private = blind(policy, records)
        self.assertTrue({"s001","sx002","m001","mx001"}.isdisjoint(
            k.casefold() for k in list(packet["means"]) + list(packet["metrics"])))
        self.assertEqual(set(packet["means"]), set(private["systems"]))

    def test_real_quantities_and_complete_units_survive(self):
        for span, value, unit in (("5 seats/day", "5", "seats/day"),
                                  ("5 USD/month", "5", "USD/month"),
                                  ("5 million seats", "5", "million seats"),
                                  ("USD 5 million", "5 million", "USD"),
                                  ("$5", "5", "$"), ("5%", "5", "%")):
            with self.subTest(span=span):
                data = release(span, value, unit)
                result = audit_news(data)
                self.assertEqual(result["status"], "REVIEW")
                self.assertEqual(result["records"][0]["facts"], data["records"][0]["facts"])

    def test_division_slash_and_fraction_slash_are_both_fractions(self):
        for slash in ("/", "⁄", "∕"):
            for span, value, unit in ((f"1{slash}2 seats", "2", "seats"),
                                      (f"$1{slash}2", "1", "$")):
                with self.subTest(span=span), self.assertRaises(ValueError):
                    audit_news(release(span, value, unit))

    def test_public_aliases_cannot_duplicate_source_identifiers(self):
        text = (ROOT / "references/cli.md").read_text("utf8")
        pairs = {"control": "S001", "proposal": "s002", "return": "M001",
                 "e1": "M002", "e2": "s003", "g1": "S004", "g2": "m003"}
        for name, new in pairs.items():
            text = text.replace('"' + name + '"', '"' + new + '"')
        policy, records = [decode(s.encode()) for s in re.findall(r"\x60{3}json\n(.*?)\x60{3}", text, re.DOTALL)]
        forbidden = {name.casefold() for name in pairs.values()}
        packet, private = blind(policy, records)
        aliases = set(packet["means"]) | set(packet["metrics"])
        self.assertEqual(len(aliases), 3)
        self.assertTrue(forbidden.isdisjoint(name.casefold() for name in aliases), aliases)
        self.assertEqual(set(private["systems"].values()), {"S001", "s002"})
        self.assertEqual(set(private["metrics"].values()), {"M001"})
        for alias, system in private["systems"].items():
            measurement, = packet["means"][alias].values()
            self.assertEqual(measurement["exact"], "3/2" if system == "s002" else "1")


if __name__ == "__main__":
    unittest.main()
