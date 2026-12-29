# Which step should happen first?

[Open on this PC](http://127.0.0.1:15503/#flow) · Standalone (`Blind-discovery.html`) · [Enter a problem](README.md#find-working-plans-the-short-search-misses) · [Private idea review](PRIVATE-REVIEW.md)

**Use a part before adding the next batch when storage is tight.** This fell out of searching for a counterexample to two plans that meet the same final requirements. In the bicycle example a shelf holds three ready lamps. Starting with one, either order can work. Starting with two, unpacking the crate first can bring the total to four. Mount one lamp first, then unpack the crate. This protects against both listed crate outcomes. With clockwork displays, use a replacement gear before milling another if the tray already contains two.

These conclusions apply to the supplied simulation rules. The workbench already had a [separate solver for affordable routes](LIMITS.md), including some shorter and adaptive solutions. The gain here is relative to the shorter blind proposal pool. Its new generator covers all feasible fixed sequences up to six steps directly in the freeze, verification, archive and follow-up workflow. Finding a longer solution says nothing about whether it is cheaper than a longer-horizon optimizer, the first ever proposed or effective in the real world.

## Results on the existing problems

We used the eight [long problems](tests/long_problems.json) and eight [backup problems](tests/backup_problems.json). These are synthetic development examples from earlier work. At depth three the earlier blind generator covered short procedures through four steps. It found no success on the bicycle or clockwork problem. The new extra pass covered lengths five and six. An [independent Python enumeration](tests/test_flow_orders.py) checked all 159,678 ordered words of these lengths across the 16 problems, including failures. Of these, 780 met the final quantity bounds and budget. The forward verifier rejected 638 of those on intermediate constraints.

| Original problem | Orders meeting the bounds | Successful orders | Different success sets |
|---|---:|---:|---:|
| Five bicycle lamps | 60 | 40 | 2 |
| Three clockwork displays | 720 | 102 | 5 |
| Remaining 14 problems | 0 | 0 | 0 |

All 142 successes took six steps. The remaining 14 may have other solutions of different lengths or with feedback. The seven success sets describe which allowed initial amounts, minimums and budgets a plan can handle. Changing the order alone can change that set. One model could have many descriptions of the same behavior. One action list can also have several useful orders. The groups are counted before the separate archive gate. The dashboard records every generated occurrence in the full ledger and shows a representative per success set among the passing longer orders.

- On the bicycle problem the sequence of step numbers 3, 1, 3, 4, 4, 4 handles 15,876 settings. Unpacking first, 1, 3, 3, 4, 4, 4, handles 5,292. The first covers all the second's successes. The new order gains 10,584 settings.
- For clockwork displays, 2, 1, 4, 2, 4, 5 handles 55,200 settings. Using 2, 2, 1, 4, 4, 5 instead handles 27,600. The first covers every case of the second. These counts are combinatorial. There is no assumed distribution of real-life settings.
- The dashboard practice runs add one simulated case with the budget increased by one. That verifies a replay path, a weak test of transfer. The broader check above uses every allowed integer setting under exactly the same mechanics. No project holdout was opened. No original model responses, installed skill or prior results changed.

## How new searches work

The [current loop](flow-current.js) accepts only the earlier [numeric contract](FLOW.md) for generation. Names, claims, supplied plans, popularity and the preferred conclusion never enter the [order generator](flow-orders.js). It uses the original fixed forward and reverse search through depth plus one, then considers the remaining lengths through six. New personal searches on the dashboard enable the extra pass by default. For programmatic use set `complete: true` before freezing. The short demonstrations and tie replays deliberately leave it off. The saved archive commits to that choice. Version 1 files replay and continue with the original [pinned code](flow-loop.js).

For each length, count repetitions of each allowed action. Compute cost and the least possible final amount per coordinate by adding each action's minimum return and subtracting its input once per occurrence. The outcome choices may differ across coordinates. The pass condition requires **all** allowed paths to work, so failure of even one coordinate on one path suffices. No ordering can repair a cost or guaranteed-final-amount violation. If a particular bad outcome would fail even earlier, the plan also fails. The group counts for these two rejections are retained under the search statistics.

Emit all distinct orders of each remaining multiset. A submitted copy and a generated copy are separate trials. Each occurrence goes through the same eligibility pass and every eligible occurrence faces every probe and validation case, including all intermediate inventory and capacity constraints. There is no score for rarity. The existing cap is 6,000 candidates per round and 15,000 per archive. If expansion would exceed the cap, the search stops before returning any ranking. No partial list is presented as complete. This method is for the defined bounded, fixed-action problem. It cannot establish the feasibility of a prose suggestion, infer hidden constraints, or plan conditional responses to intermediate observations.

## What breaks a tie

The validation fraction times behavioral difference remains the main score. The validation fraction is the next criterion. Previously, the final tie went to an internal ID that encodes action order. On an authored parcel problem, adding a submission with two handoff and return cycles changed the winner from a two-hour direct route to the six-hour detour. Both passed the validation case. Across all 3,904 allowed settings, the direct route wins alone in 244, the detour wins alone in zero, both work in 110 and neither works in 3,550. The updated selector chooses the direct route. The opposite control is a six-minute hand-fill plan that fairly replaces a ten-minute batch method whether submitted or generated.

For every tied admission, the [new comparison](flow-superset.js) starts with the original ID choice. It switches only if another tied plan retains every one of that choice's successes and adds at least one. It applies the same rule again when needed. A chain of strict improvements still covers the initial choice. If both plans have exclusive successes, a higher count alone cannot displace the provisional plan. Incomparable choices can still depend on ID order. The dashboard shows a counterexample where an alternative works. It does not claim the ID settles the best choice for an unknown situation. Each admission still affects later similarity and mechanism gates.

For a fixed plan, the earlier backward calculation with target zero yields the interval of safe initial values [lo, hi] for each coordinate. Let g be the total of minimum returns minus withdrawals on that coordinate. A safe starting value x supports every minimum from 0 through x + g inclusive. Plan A covers every success of feasible plan B exactly when A costs no more, all its safe intervals contain B's and no component of its g vector is smaller. To count successes, multiply the number of budgets from cost through 60 by the product over coordinates of the sums of (x + g + 1) over their safe intervals. Intersection uses the overlapping intervals, smaller gains and greater cost. Empty sets are handled separately. Counts use exact integers. The selector replays both sides of every displayed separating example through the independent forward interpreter. Future rounds of that archive exclude displayed separating examples from validation.

## Earlier simulations used again

[Plan](TIE-PLAN.md) · [Replay](tie_study.cjs) · [Detailed outcomes](tie-results.json)

Each of the eight backup problems supplied 12 earlier validation settings and 48 other simulated settings. We compared both rules with the same short pool, similarity limit 0.20 and the same evidence, using one validation setting at a time. Of 96 runs, 54 admitted nothing, 31 kept the first choice and 11 changed it. Across 4,608 repeated run and situation comparisons, coverage rose from 588 to 638, with 50 gains and zero losses. The 50 gains reflect 12 distinct situations and four different plan substitutions. The choir task contributed three gains, the towers five and sky images 42. Every run admitted at most one plan.

Using all 12 validation settings together with a minimum of one pass, both rules succeeded 109 times in 384 comparisons. With the earlier 50% minimum only one problem had an admission, unchanged. A subsequent sensitivity check of the single-setting comparison at similarity limits 0.50 and 0.80 had ten runs at each limit where at least one selector admitted multiple plans. Coverage by any admitted plan gained 49 and 39 respectively, with no observed losses. These are related replays. A better first choice can affect later diversity gates, so the per-replacement guarantee cannot be extended to arbitrary future archives.

## Reproduce offline

From the workbench directory, use the existing runtimes. Browser checks require an existing Playwright and Chrome environment.

```powershell
node tie_study.cjs
node --test tests/flow_current.cjs tests/flow_orders.cjs tests/private_review.cjs
python -B tests/test_flow_superset.py
python -B tests/test_flow_orders.py
python -B tests/browser_orders.py
python -B tests/browser_private_review.py
python -B build_search.py --check
```

The independent containment tests cover 5,893 ordered comparisons from 539 plans in small domains plus four comparisons with large counts. The JavaScript cross-check compares 136 additional pairs against a different exact case-count calculation. The browser exercises use the actual local and offline pages. Neither a warning about wording nor a mathematically verified plan can establish that a general-purpose model is free of sycophancy.
