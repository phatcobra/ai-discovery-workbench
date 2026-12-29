"""Run targeted subsets of the archived unittest suite in a fresh interpreter."""
import ast
import json
import os
from pathlib import Path
import sys
import unittest

HERE = Path(__file__).resolve().parent
PROBE = "test_probes.AdversarialReview."
GROUPS = {
    "wording": (
        PROBE + "test_plain_rejection_and_agreement_are_both_advisory",
        PROBE + "test_opposition_mentions_and_ordinary_disagreement_are_not_blocked",
        "test_editorial.EditorialTest.test_both_directions_of_certainty",
        "test_editorial.EditorialTest.test_digits_and_apparent_metrics_do_not_exempt_words",
        "test_editorial.EditorialTest.test_simple_negation_scoped_locally",
        "test_editorial.EditorialTest.test_deliberate_blind_spots",
    ),
    "backtest": (
        "test_cli.Cli.test_missing_receipts_are_inconclusive",
        "test_cli.Cli.test_recompute_after_fees_and_detect_cost_tampering",
        "test_cli.Cli.test_candidate_shortfall_despite_good_scores",
        "test_decision.Arithmetic.test_a_worse_second_candidate_cannot_be_hidden_by_a_winner",
        "test_decision.Arithmetic.test_paired_means_use_all_events_even_when_groups_repeat",
        "test_decision.Arithmetic.test_ten_events_cannot_meet_minimum_one_hundred",
    ),
    "news": (
        "test_news.NewsTests.test_full_negated_record_and_attribution_preserved",
        "test_news.NewsTests.test_unannotated_claim_retains_every_character",
        "test_news.NewsTests.test_qualifiers_without_other_cues",
        "test_news.NewsTests.test_ambiguous_attribution_gets_review",
        "test_news.NewsTests.test_no_lookahead_from_future_correction",
        "test_news.NewsTests.test_no_silent_dedup_or_conflict_resolution",
    ),
    "decimal": (
        PROBE + "test_large_decimal_boundary_oracle",
        "test_cli.IndependentOracle.test_random_integer_totals_without_rounded_means",
        "test_decision.Arithmetic.test_rounded_display_never_decides_close_calls",
    ),
    "units": (
        PROBE + "test_currency_amount_does_not_lose_its_scale",
        PROBE + "test_rates_cannot_be_truncated_to_totals",
        PROBE + "test_spaced_denominator_and_hyphenated_scale",
        PROBE + "test_real_quantities_and_complete_units_survive",
        PROBE + "test_division_slash_and_fraction_slash_are_both_fractions",
        "test_news.NewsTests.test_literal_quantities",
        "test_news.NewsTests.test_reject_truncated_number_sign_scale_and_detached_unit",
        "test_news.NewsTests.test_reject_numeric_fragments_and_incomplete_units",
    ),
    "aliases": (
        PROBE + "test_multiple_alias_prefix_collisions",
        PROBE + "test_public_aliases_cannot_duplicate_source_identifiers",
        "test_decision.BlindReview.test_redaction_and_mapping",
        "test_decision.BlindReview.test_alias_uniqueness_at_system_and_metric_limits",
        "test_cli.Cli.test_blind_exclusive_private_map_and_packet_binding",
        "test_cli.Cli.test_blind_rejects_nested_text_and_no_map_created",
    ),
}


def mutation_witnesses():
    # Validate the unmodified implementation before testing disposable mutants.
    tree = ast.parse((HERE / "mutation.py").read_bytes())
    changes, = [ast.literal_eval(node.value) for node in tree.body
                if isinstance(node, ast.Assign) and isinstance(node.targets[0], ast.Name)
                and node.targets[0].id == "changes"]
    witnesses = {row[0]: row[-1] for row in changes}
    if len(witnesses) != len(changes):
        raise ValueError("Mutation names must be unique")
    return witnesses


def main():
    skill = Path(sys.argv[1]).resolve(strict=True)
    group = sys.argv[2]
    os.environ["NBF_TEST_ROOT"] = str(skill)
    sys.path[:0] = [str(HERE / "tests"), str(skill / "scripts")]
    witnesses = mutation_witnesses() if group == "witnesses" else None
    names = list(witnesses.values()) if witnesses is not None else GROUPS[group]
    tests = unittest.defaultTestLoader.loadTestsFromNames(names)
    result = unittest.TextTestRunner(verbosity=2).run(tests)
    if not result.wasSuccessful() or result.skipped or result.testsRun != len(names):
        return 1
    summary = {"tests": result.testsRun, "failures": 0, "errors": 0, "skipped": 0}
    if witnesses is not None:
        summary["witnesses"] = witnesses
    print(json.dumps(summary))
    return 0


if __name__ == "__main__":
    sys.exit(main())
