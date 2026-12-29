# When does a different plan actually help?

[Blind discovery](http://127.0.0.1:15503/#flow) · [Compare groups](http://127.0.0.1:15503/#rotation) · Portable comparison (`Compare-backup-plans.html`) · [Edit and replay your own test](README.md) · [Choice of metric and data](ROTATION-PLAN.md) · [Results](rotation-results.json)

## What the filter cost

Use diversity to look for different ideas. Keep a separate record of all the plans that work. A plan can share a step with an earlier winner and still be the only tested way through a particular change.

In **Blind discovery → Earlier comparison · 12 simulations**, open **Did the diversity rule hide a useful plan?**. This retrospective audit uses the two selection rounds from the [recorded dispatch study](FLOW.md). Try different list sizes. The same check runs on your own verified rounds.

| Selection cases | Best admitted plan | Best qualifying plan | Best list of up to two admitted plans | Best list of up to two qualifying plans | No qualifying plan |
|---|---:|---:|---:|---:|---|
| First 12 | 8 | 8 | 8 | 10 | Case 5 |
| Next 12 | 7 | 10 | 7 | 11 | Case 11 |

In the second round, packing by hand three times was the only admitted plan. R2-0469, packing once by hand then sending a carton pair, shared the first step. That excluded it from the diversity archive. It saved cases 1, 6, 7 and 10 and lost case 3 if used instead. Use both only when you can prepare both and observe the change before choosing. The separate final comparison had already measured the mixed plan at 7/12 and the hand-only plan at 6/12. Their union on that later draw was 8/12. The 11/12 above describes the earlier selection cases. These are simulations of a familiar problem.

The audit compares two pools for the chosen round. Both require a pass on the original situation, at least one validation pass and the frozen minimum. Earlier admissions face the current validation cases again. The wider pool adds current candidates rejected for a shared mechanism, identical probe behavior or excessive correlation. It does not revive earlier rejections that were never proposed this round. Only after verification does the audit group identical outcomes on the chosen cases. It measures which changes can be covered by a list chosen in advance. It also shows a witness for a change no admission passed, even if the same short list cannot cover all such changes. More than 30 patterns disables list optimization and leaves the per-case comparison. The analysis reads a completed run and changes no admissions, generation, hashes or saved results.

## A locally uncommon solution

In **Compare nine models → What if each group prepares a different backup?**, select **Delivery · two closures** and reserve two routes per group. B through G are the possible closures. A is excluded. All 15 pairs are tested.

| Group | Routes to prepare |
|---|---|
| 1 | SBET and SCGT |
| 2 | SBGT and SDFT |
| 3 | SCET and SDFT |

Every closure pair leaves at least two of the three groups with a route within 12 minutes. No allocation beats that minimum. Consider the three closures BC, BD and CD. Each route starts through just one of B, C or D, so each two-route list can handle at most two of those three changes. At least one change must leave at least a third of groups exposed. The most frequent codes together cover 9/15 changes and the best fixed pair covers 11/15. Both have zero worst-case coverage if every group uses that same pair. Reserving three routes permits a single list that covers everything.

Only 7 of 1,771 equally long schedules achieved the two-thirds minimum, about 0.40%. They produce three distinct vectors of group counts. All three trade off gains against losses. The count ignores permutations of the three groups and merges identical pass patterns for a list. Repetition is allowed. This is scarcity in a specified search space. It gives no estimate of human inventiveness, model probabilities or training-set overlap.

The nine raw streams contained all seven feasible nondefault routes and all six feasible news codes but only three of 24 feasible lunch codes. With two options, the archived lunch pool leaves a change with no solution. Exhaustive software search allows two groups to reserve BBCDDG and BBCDG, and two to reserve BCDEF and CCDEFF. This protects at least half on every listed change. Each group purchases only one order. The news case already has a perfect fixed pair, BE and CD.

Of the [six synthetic development examples](tests/rotation_cases.json), looms, token pouches and frames have complete fixed coverage at two choices. No game accommodates 13 players. Studios protect at least 2 of 4 groups and duets at least 2 of 3. **See the improvement** shows how another schedule covers all four studios at 13:00 or all three groups when C and F are away without hurting any other listed case. These are post-selection comparisons. A separate author knew the study design. The examples are for development.

## Which pair should I use?

No future winner is established. The nine individual model streams were scored using saved raw submissions only. A target is one distinct task-specific set of passed stresses, observed in at least one valid submission. A pair covers it if either model supplied it. Software edits and relay answers receive no raw credit. In the full archive, DeepSeek and Gemma together cover 12/13. Rotating between pairs protects at least two of three groups for each pattern. Ten of 5,984 three-group schedules achieve that minimum. Of seven distinct coverage vectors one remains after removing those improved elsewhere without losses. Its three pairs are DeepSeek with Gemma, Gemma with Glimmer and Glimmer with Mistral.

We then scored the frozen rule on each entire task left out of pair selection. Here we count the mean number of patterns reached per group, summed across the three tasks.

| Task scored | Rotation | Best fixed training pair | Top two individual training totals | Equal weight across 36 pairs |
|---|---:|---:|---:|---:|
| Delivery | 5 | 5 | 5 | 160/36 |
| Lunch | 1 | 1 | 2 | 23/36 |
| News | 3 | 4 | 4 | 116/36 |
| Total out of 13 | 9 | 10 | 11 | 299/36 |

The selection objective protects the weakest pattern on the training tasks. It did worse here on the different objective of total coverage on another task. The primary means per task were 3, 3.33, 3.67 and 2.77. Input order breaks ties. A later inspection of tied training choices finds ranges of 4–5 for delivery and 1 for lunch for both rotation and fixed choices. News gave 3–4 for rotation and 4 for fixed pairs. No selection was changed. The pooled first round already contained all 13 observed patterns. Later rounds produced no new target for the round comparison, so that score is unavailable. Three reused development problems with feedback cannot establish transfer to new live questions.

## How to interpret the numbers

- A group prepares at most k options and can use one after observing one common change. Preparation must be feasible without interactions or additional costs. The choices do not compete for the same scarce resource across groups. Only 100% meets an all-must-succeed requirement. For one group a proportion below 100% can describe odds only if the change is fixed independently of the random allocation.
- In the personal editor use 2–10 options, 1–22 situations and a limit of 1–3. Only **Worked** counts. **Untested** and **Conflicting** are separately labelled. An optimistic ceiling temporarily treats all unresolved entries as passes. It supplies no positive evidence. Outcomes are user observations and can be wrong. Subjective criteria and pressure hidden inside the measurements remain possible.
- The optimizer sees anonymous pass vectors. It evaluates each allowed list before merging identical outcomes. It uses exact integer arithmetic to find group weights maximizing the lowest fraction served. A second set of situation weights proves a matching upper bound by checking every possible list. The common denominator gives a working allocation and need not be the smallest possible. The weights measure a bound, never the frequency of real events.
- The solver handles up to 30 options and 22 situations and stops without certifying an optimum above five million updates or unsafe integer weights. Schedule counts stop above 40 groups, 600 patterns, 150,000 schedules or 24 million estimated operations. The additional comparison of equal-size alternatives requires a partial positive minimum and at most 800 optimal schedules. All displayed alternatives must pass the same bound.
- The [original 324-slot replay](INDEPENDENT-ROUNDS.md) counted 67 distinct nondefault candidates. Sixteen passed and 51 failed. There were 13 passing behaviors before the display cap. With four slots per task the popularity, rarity and verify-all approaches displayed 5, 1 and 10 respectively. Checking all spent more tests. Five displayed behaviors are not five aligned loss series. The screenshot's figure of 57 failures is unsupported. The 2,596-row replay in this package is a larger consistency check that includes repeated proposals and software edits.
- [Blind discovery](FLOW.md) separates source labels from its numeric contract, tries control procedures and a reverse search through numeric state transitions, logs prior rejections, and tests eligible occurrences before accepting diverse plans. The correlation gate uses binary outcomes on common probes with a separate fallback for constant vectors. The optional anomaly track needs five comparable losses per input. No measured history was supplied. A neutral interface can remove specified signals from this calculation. These runs did not measure a change in live model sycophancy, inspect training data or prove originality.

## Reproduce offline

Use the workbench directory. The browser tests require the existing Playwright and Chrome environment. Rebuilding refreshes the portable HTML pages. These commands need no model provider.

```powershell
node run_rotation.cjs
node --test tests/rotation_stress.cjs tests/rotation_tools.cjs tests/diversity_cost.cjs
python -B -m unittest discover -s tests -p "test_rotation*.py"
python -B build_search.py
python -B build_search.py --check
python -B tests/browser_rotation.py
python -B tests/browser_flow.py
```

[Checksums](rotation-lock.json) bind the original plan, solver, study and archived inputs. The display improvements, filter audit and tie analysis were added afterward. The independent Python checks reconstruct six examples, the task splits from raw replies, coverage counts and bounds. **Review the experiment → Recheck all 45 schedules** recomputes the comparison in the browser. **Download inputs, schedules and checks** downloads the study. Personal inputs use their own download in the editor.
