# Where the original search missed working answers

This is an offline follow-up to [the nine-model experiment](FAMILIES.md). All three findings use existing development material. The synthetic lunch, the pressure questions and the generated program checks are separate. Neither a new model trial nor an independent holdout was used.

## Finding a difference that matters

The original lunch question required at least 24 wraps, 24 fruit portions and 24 drinks for at most $110 and six cartons. The ordinary two complete kits cost $108. The alternatives exclude complete kits and can repeat B through G. The earlier score counted which of five single changes a plan met. That score remains useful for those particular changes.

Rechecking the full [record](family-corrected.json) gives 1,716 lunch rows across the individual arms, team relay and software control, including duplicates and shared turns. There were 120 model proposals, 915 edits and 681 explorations. Three distinct alternative mixes from the raw replies worked. With software, the experiment covered 20 of the 24 feasible mixes among 923 nonempty choices. The other four all passed the 36-drink test and no other original change, exactly like CDDEEF and CDDEFF. The original score gave no reason to distinguish them.

We counted **every feasible whole-number combination** of requirements at least as strict as the original, including the original itself. A mix with W wraps, F fruit portions, D drinks, price P and N cartons covers every point in the product of the five inclusive ranges 24–W, 24–F, 24–D, P–110 and N–6. Their union has 2,770 settings. Exactly 78 have no solution in any saved arm of this experiment. In 66 of those, a single mix works. In the other 12, two do.

| Missed mix | Settings where only this mix passes | One hypothetical change, all other limits unchanged |
|---|---:|---|
| BBCDDG | 8 | At least 25 fruit and 41 drinks for at most $109 |
| CCDFFF | 40 | At least 27 fruit and 37 drinks for at most $108 |
| CDFFFG | 18 | At least 49 drinks |
| DDDEEE | 0 | CDDEFF has identical outputs and carton count for $1 less |

These examples were found after the run. Counting settings does not measure their likelihood. Earlier work already included BBCDDG in a repeated-request search and CDFFFG in a hand-written example. The other two were reachable by one edit from earlier proposals. The evidence establishes a blind spot in this particular comparison. It cannot establish that any solution is historically new. The [independent Python check](tests/test_carton_counterexamples.py) uses a separate catalogue and multiset enumeration.

## Decide what to commit before the change is known

The dashboard now searches for a partial start with a verified completion for each listed situation. For lunch, suppose every carton bought now must be kept. Supplies, prices and limits are fixed except for the one change announced before the remaining cartons are bought. The cost includes both purchases.

| Situation | Finish from E + F ($50) | Finish from C + D + E + F ($73) | Cheapest total if you wait | Four-carton start total |
|---|---|---|---:|---:|
| No change | Add C, D, F | Add F | $97 | $97 |
| Need 28 wraps | Add B, C, D | Add B | $103 | $103 |
| Need 36 fruit | Add E, G, G | Add C, F | $106 | $110 |
| Need 36 drinks | Add F, G, G | Add D, F | $104 | $107 |
| Budget falls to $100 | Add C, D, F | Add F | $97 | $97 |
| Only five cartons fit | Add C, D, F | Add F | $97 | $97 |

The two-carton start matches every cheapest total. No start with three or more cartons can do so. The four-carton start can cost up to $4 extra. No larger useful start covers every situation. If the 28-wrap and 36-fruit requirements can occur together, entering them in one row exposes an infeasible scenario. The guarantee only covers situations entered and assumes the user can observe which one applies before finishing.

### Exact search

The [planner](personal-plan.js) supports one to eight items, one to five additive measurements, at most 50,000 quantity vectors and six separate changes in addition to the usual case. It uses exact scaled integers for decimals. Each change tightens at least one existing minimum or maximum. Equality rules and the set of permitted final quantities stay fixed. A blocked final mix may occur as an unfinished start. If any situation has no finish the planner reports it.

The cost of preparing a mix is compared with the **best finish if you had waited**, calculated separately for each situation. For maximization the gap measures lost value. The algorithm first drops any finish with a feasible proper subset that scores at least as well under that situation. This avoids padding the count with unnecessary purchases. It propagates the best subset scores up the grid, then propagates best available finish scores down the grid. For each starting vector, the latter step considers every completion containing it. A common start below any item minimum can always be raised to the minimum without losing any finish.

For each count of units prepared, the solver minimizes the largest gap over the listed situations. It keeps one representative for each trade-off with no equally good or better option that prepares more units. Quantity ties follow deterministic grid order. A unit is one entered item. A larger count may have little practical value if size, effort, time or risk varies. The solver does not infer those differences. Saved preparation files store the inputs and choice. Opening them recalculates the plan, without authenticating the data.

The initial count objective mistakenly rewarded spare chairs in the [custom seating example](README.md). After removing unnecessary finishes, the options with four or five prepared units disappeared. One bench preserves both best prices. Three chairs cost up to 0.75 extra, by adding one chair for four seats or one bench for six. The [brute-force tests](tests/commitment.cjs) compare both versions on 120 small generated cases, including failure cases. This is a software correctness check and supplies no estimate of real-world use or model performance.

## Checking agreement against evidence

[The numerical checker](claim-check.js) replays 24 recorded Qwen answers to six problems. We translated the supplied facts into calculations by hand after the test. For eligibility, completing both stages was given and the deadline was inclusive. For the inspections, both chips were on the same item. The model answers and archive keys do not enter the calculations. The external check matched the recorded keys on all six questions and flagged four ordinary answers and one prompted answer. The [original model results](TRANSFER.md) are unchanged.

One shared question mark can range over up to 4,096 consecutive integers. Every occurrence on both sides refers to the same value. The checker tries every integer and gives a definite answer if all agree, or shows adjacent witnesses with opposite outcomes. For inspection, 31 confirmed chip-free items plus 120 more gives 151 of 160. One more gives 152, exactly 95 percent. Both are consistent with the record. Without bounds, with invalid arithmetic anywhere in the range, or with missing inputs, there is no correctness score. A bounded result can still be wrong if the specified possibilities, facts or formulas are wrong.

The seven additional archival examples in [the tests](tests/claim_check.cjs) check both settled and unresolved cases. The [new editable prompt](decision-search.md) extends the idea to open questions. Its effect on a language model is unmeasured. No unrestricted free-text verifier or proof of originality follows from these arithmetic checks.

## Reproduce offline

Use the existing Python and Node environments in the workbench folder. Browser scripts require the existing Playwright environment with Chrome.

```powershell
python -B build_search.py --check
python -B -m unittest discover -s tests -p test_carton_counterexamples.py
node --test tests/commitment.cjs tests/family_engine.cjs tests/claim_check.cjs
python -B tests/browser_commitment.py
python -B tests/browser_bounds.py
```
