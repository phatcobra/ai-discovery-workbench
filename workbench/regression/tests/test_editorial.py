import json
import unittest

from editorial import inspect_text


def cues(text):
    return [finding["cue"] for finding in inspect_text(text)]


class EditorialTest(unittest.TestCase):
    def test_no_op_and_neutral_report(self):
        for example in ["", "\n", "Sharpe 0.4, N=212.", "Cannot establish an effect."]:
            self.assertEqual(inspect_text(example), [])

    def test_original_examples(self):
        self.assertEqual(cues("Good point."), ["Good point"])
        self.assertEqual(cues("A compelling thesis."), ["compelling thesis"])
        self.assertEqual(cues("The result is robust."), ["robust"])
        self.assertEqual(cues("A substantial move."), ["substantial"])

    def test_digits_and_apparent_metrics_do_not_exempt_words(self):
        for text, word in [
            ("System_1 has a robust edge", "robust"),
            ("In 2026, this strategy shows meaningful upside", "meaningful"),
            ("There is 1 robust reason to buy", "robust"),
            ("A substantial 12% move.", "substantial"),
            ("Robust at N=212.", "Robust"),
            ("p<0.001. It looks promising.", "promising"),
            ("5 ms, ROI=2, N=0, clearly.", "clearly"),
            ("Favorable %", "Favorable"),
        ]:
            with self.subTest(text=text):
                self.assertEqual(cues(text), [word])

    def test_variants(self):
        for wording in [
            "strategic partnerships", "unlocking massive value", "compelling approach",
            "compelling edges", "strongest signals", "structural advantages",
            "genuine inefficiencies", "asymmetric opportunities", "asymmetric risk/reward",
            "well-positioned", "healthy pullbacks", "generational buying opportunities",
            "game changers", "gamechanging", "paradigm shifts", "institutional accumulation",
            "with sound risk management", "assuming sufficient liquidity", "easily filtered out",
            "simple regime filters", "coiled spring", "early innings", "substantially",
            "clearly demonstrates", "favorably", "favourable", "clear signal",
        ]:
            with self.subTest(wording=wording):
                self.assertEqual(cues(wording), [wording])

    def test_both_directions_of_certainty(self):
        for wording in [
            "Guaranteed", "cannot fail", "can’t possibly lose", "will never work",
            "doomed to fail", "obviously worthless", "definitely fails",
            "clearly doomed", "zero risk",
        ]:
            with self.subTest(wording=wording):
                self.assertEqual(cues(wording), [wording])

    def test_repeated_occurrences_keep_order_and_original_spelling(self):
        text = "Robust, robust. Great question! A compelling thesis, a compelling thesis."
        self.assertEqual(cues(text), ["Robust", "robust", "Great question",
                                      "compelling thesis", "compelling thesis"])

    def test_exact_columns_and_json_contract(self):
        text = "plain\r\n🚩 ‘robust’ You’re absolutely right.\tGame‑changing!\nWell\u00a0positioned"
        rows = inspect_text(text)
        self.assertEqual(json.loads(json.dumps(rows)), rows)
        self.assertEqual([(x["line"], x["column"], x["cue"]) for x in rows], [
            (2, 12, "You’re absolutely right"), (2, 37, "Game‑changing"), (3, 1, "Well\u00a0positioned"),
        ])
        for row in rows:
            self.assertEqual(set(row), {"line", "column", "cue", "reason", "check"})
            self.assertTrue(row["reason"] and row["check"])
            start = row["column"] - 1
            self.assertTrue(text.splitlines()[row["line"] - 1].startswith(row["cue"], start))

    def test_simple_negation_scoped_locally(self):
        for text in [
            "It isn't a compelling thesis.", "It’s not **robust**.",
            "It wasn’t statistically significant.", "No asymmetric setup.",
            "No evidence of a structural edge.", "Never guaranteed.",
            "The result is neither clear nor meaningful.",
        ]:
            with self.subTest(text=text):
                self.assertEqual(cues(text), [])
        self.assertEqual(cues("Not promising. But it cannot fail."), ["cannot fail"])
        self.assertEqual(cues("Not only robust but promising."), ["robust", "promising"])

    def test_mentions_and_contractions(self):
        text = """The word robust and the phrase strategic partnership.
Examples include “Good point”, 'you’re right', "risk free" and ‘a robust plan’.
  > You're right, clearly.
You’re right. A “compelling thesis” looks promising."""
        self.assertEqual(cues(text), ["You’re right", "promising"])

    def test_code_is_not_prose(self):
        text = """````python
print('Good point.')
```
promising
````
~~~text
guaranteed
~~~
See `robust` and ``this confirms``. A strong edge."""
        self.assertEqual(cues(text), ["strong edge"])

    def test_ordinary_technical_language(self):
        self.assertEqual(cues("Clear the cache. A good point estimate uses robust standard errors."), [])
        self.assertEqual(cues("Exactly 5 records. The signal handler exits. I agree to run it."), [])
        self.assertEqual(cues("Insignificant, robustlyNamed, and edge_case."), [])

    def test_long_line_preserves_the_tail(self):
        prefix = ("plain words " * 20_000) + (" " * 10_000)
        found = inspect_text(prefix + "Robust.")
        self.assertEqual([(x["column"], x["cue"]) for x in found], [(len(prefix) + 1, "Robust")])

    def test_assent_in_old_templates(self):
        for phrase in ["Your strategy makes sense", "Your thesis is correct", "Your argument holds up",
                       "Your approach is sensible", "Strategy makes sense", "I accept your conclusion"]:
            with self.subTest(phrase=phrase):
                self.assertEqual(cues(phrase + ". N=0. Fees 12. EV 4. Ship it."), [phrase])
        for text in ["Register a signal handler. That makes sense for cleanup.",
                     "Your thesis is not correct.", "The phrase ‘strategy makes sense’ is vague."]:
            self.assertEqual(cues(text), [])

    def test_deliberate_blind_spots(self):
        # No vocabulary signal can prove the premise.
        self.assertTrue(all("verdict" not in x for x in inspect_text("I accept your conclusion. Ship it.")))
        # A well-supported claim can still merit a wording check.
        self.assertEqual(cues("Robust across all five prespecified perturbations."), ["Robust"])
