"""Negative controls. Run single-test witnesses against a fresh temporary copy per edit."""
import json
import shutil
import sys
import tempfile
from pathlib import Path

root=Path(__file__).resolve().parent
sys.path.insert(0, str(root.parent))
from local_tools import local_environment, run_tool

skill=(Path(sys.argv[1]) if len(sys.argv)>1 else root / 'no-bullish-fluff').resolve(strict=True)
changes=[
 ("Remove direct disagreement cues","editorial","wrong|mistaken|off base","mistaken|off base", "test_probes.AdversarialReview.test_plain_rejection_and_agreement_are_both_advisory"),
 ("Allow names as aliases","decision","while any(f","while False and any(f","test_probes.AdversarialReview.test_public_aliases_cannot_duplicate_source_identifiers"),
 ("Accept truncated rates","news","if _CONTINUATION.match(text, end):","if False:","test_probes.AdversarialReview.test_rates_cannot_be_truncated_to_totals"),
 ("Remove plain assent","editorial","makes sense|holds up|","", "test_editorial.EditorialTest.test_assent_in_old_templates"),
 ("Ignore sample minimum","decision","n >= policy[\"minimum_n\"]","True","test_decision.Arithmetic.test_ten_events_cannot_meet_minimum_one_hundred"),
 ("Ignore group minimum","decision","groups >= policy[\"minimum_groups\"]","True","test_decision.Arithmetic.test_case_variants_do_not_inflate_group_count"),
 ("Ignore costs","decision","value - sign * cost","value","test_decision.Arithmetic.test_inclusive_limits_and_cost_direction"),
 ("Exclude equality","decision","sign * (score - limit) >= 0 and","sign * (score - limit) > 0 and","test_decision.Arithmetic.test_inclusive_limits_and_cost_direction"),
 ("Ignore relative limit","decision","0 and delta >= target","0 and True","test_decision.Arithmetic.test_absolute_and_relative_rules_are_independent"),
 ("Permit duplicate events","decision","event not in ids","True","test_decision.Validation.test_duplicate_events"),
 ("Allow late features","decision",'row["known_at"] <= row["decision_at"]','row["decision_at"]',"test_decision.Validation.test_invalid_timing"),
 ("Trust missing receipts","audit","if missing:","if False:","test_cli.Cli.test_missing_receipts_are_inconclusive"),
 ("Trust mismatched receipts","audit","pin.lower() == actual[key]","True","test_cli.Cli.test_each_pin_independently_detects_edits"),
 ("Trust duplicate keys","audit","require(key not in out,","require(True,","test_cli.Cli.test_nested_duplicates_and_non_finite"),
 ("Treat an exception as success","audit",'"internal " + type(e).__name__}), 4','"internal " + type(e).__name__}), 0',"test_assurance.Boundary.test_internal_exception_cannot_produce_a_positive_packet"),
 ("Expose original names","decision",'f"{prefix}{i:03d}": k','k: k',"test_decision.BlindReview.test_redaction_and_mapping"),
 ("Drop favorable variants","editorial","|favorabl[ey]|favourabl[ey]","","test_assurance.Boundary.test_favorable_alone_and_its_inflection"),
 ("Excuse numbered lines","editorial","if original.lstrip().startswith","if any(x.isdigit() for x in original) or original.lstrip().startswith","test_editorial.EditorialTest.test_digits_and_apparent_metrics_do_not_exempt_words"),
 ("Treat future articles as current","news","if times[rid] > cutoff:","if False:","test_news.NewsTests.test_no_lookahead_from_future_correction"),
 ("Ignore qualifier warnings","news",'if _CUE.search(row["text"]):','if False:',"test_news.NewsTests.test_qualifiers_without_other_cues"),
 ("Accept a decimal tail","news","if _partial_start(text, start):","if False:","test_news.NewsTests.test_reject_numeric_fragments_and_incomplete_units"),
]
results=[]
for what,script,source,change,test in changes:
    with tempfile.TemporaryDirectory(dir=root) as temp:
        copy=Path(temp)/skill.name
        shutil.copytree(skill,copy)
        f=copy/"scripts"/(script+".py")
        src=f.read_text("utf8")
        if not (src.count(source) == 1):
            raise ValueError('Mutation target must occur exactly once', (what, source, src.count(source)))
        edited=src.replace(source,change)
        compile(edited,str(f),"exec")
        f.write_text(edited,"utf8")
        cmd=[sys.executable,"-B","-m","unittest",test]
        env = {**local_environment(), "PYTHONPATH": str(copy/"scripts"), "NBF_TEST_ROOT": str(copy), "PYTHONUTF8": "1"}
        p = run_tool(cmd, cwd=root/"tests", env=env, timeout=30, limit=2 * 1024 * 1024, check=False)
        diagnostics = p.stderr.decode("utf8")
        caught=p.returncode==1 and "AssertionError" in diagnostics and "FAILED (failures=" in diagnostics
        if not caught:
            print(what,p.returncode,diagnostics[-600:],file=sys.stderr)
        results.append({"change":what,"test":test,"assertion_failed":caught})
print(json.dumps(results,indent=2))
sys.exit(0 if all(r["assertion_failed"] for r in results) else 1)

