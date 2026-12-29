# When a different plan is worth testing

[Try the puzzle on this PC](http://127.0.0.1:15503/#rulecheck) · Open offline (`When-rules-disagree.html`) · [Use your own observations](http://127.0.0.1:15503/#adapt) · [Step by step](README.md#can-a-different-plan-work)

## What the schedule reveals

In a five-day simulation, start with 37 units. Lose 11 each day. Add either 0, 4 or 7 each day. A single rain event adds 28. Each evening the level must be between 13 and 56 inclusive. Choose a single schedule before learning the rain date.

**0 → 7 → 7 → 7 → 0** uses the least added water of the three passing schedules. It looks risky to start with zero, but if rain arrives immediately, 4 gives 58 and 7 gives 61. Both exceed 56. If rain waits until day five, the fourth evening level without additions would be −7. You need at least 20 units in the three remaining slots before then. That forces 7, 7, 7. All three final amounts work. Day-one rain gives 54, 50, 46, 42, 31 for the displayed plan. Day-five rain gives 26, 22, 18, 14, 31. Every intermediate rain date also passes.

This is a toy puzzle derived from the archived wetland simulation S063, later input 91. Its original rules used the same action each day and rain on day four. With that date known, both 4 and 7 work as constants here. Requiring success for every rain date changes the problem. Allowing daily changes increases the action space. The solver checks all 243 sequences and all dates before sorting passing sequences by total added and then number of changes. It reports the number of ties. It never scores wording or perceived rarity. The 3/243 fraction describes this one finite schedule space.

| Permitted timing | A constant works | Some schedule works | Additional solvable inputs |
|---|---:|---:|---:|
| Day 4 | 12,655 | 12,669 | 14 |
| Same plan for every date | 9,247 | 9,891 | 644 |

Every integer triple of start 14–50, rain 0–32 and loss 2–14 appears once, totaling 15,873 triples. The comparison is about feasibility with perfect knowledge of the transition equation. It does not compare learned forecasting methods. The second column of outcomes includes the constants. The exact census in [rule-case.js](rule-case.js) checks both extremes of exposure to rain each evening and includes the rain on the final evening. [Separate Python code](tests/check_tank.py) explicitly checks dates and reproduces both totals and all 360 earlier constant-action labels for 24 training and 96 later inputs. The browser can show each daily trace, even for rejected plans.

## What if we only have observations?

The existing search in [branch-engine.js](branch-engine.js) retains one example per training decision pattern. More than one equally good rule may fit an observed pattern. Even a single split at two rather than five can matter if we observed only two and eight. We kept the original search for saved histories and added a separate [all-best comparison](rule-set.js) when trying a new situation. The saved example may disagree with that comparison.

* Input is 2–32 observations with 1–3 signals and 2–5 actions, with worked, failed or unknown recorded for each action. After checking the schema, the optimizer receives only numbers and the outcome matrix. Action names, ownership, prose, order of preference and goal are excluded from scoring. The signals must be available before deciding. Missingness, label errors, hindsight, selection bias and causal confounding can all mislead this check.
* Fit all best binary trees with at most three splits in total. Every split must leave observations on both sides. Prefer more recorded successes, then fewer failures, then fewer questions. Dynamic programming retains all tied optimum partitions. A small count of trees is not a confidence estimate. If the computation limit is exceeded there is no partial answer.
* The basic check considers one signal at a time. Optional features include pairwise differences in compatible units or differences in ranks. A rank counts all training readings strictly below the queried reading, before splitting. Features never see later outcomes. Signals use fixed point arithmetic with six decimal places.
* Each cutoff represents an interval from the largest left reading up to but excluding the smallest right reading at that node. Count the tree once per feature and partition. Trace both branches for a query inside such a gap. Show a concrete tree for each possible action and the range of successful observations in matching leaves. A single action is reported only when every optimum agrees, every raw reading is in range and every matching leaf has at least one success. That leaf can also have failures. The browser suggests a dispute by trying one signal at a time at observed values or gap midpoints. This finite scan may miss other disputes or propose an impossible combination.
* The saved runs retain the inputs and original search. Reenter the query and choose the feature mode again for a new comparison. Recording a suggested test starts each action at unknown. Human observations still need sources and comparable conditions. No extra judge, automatic changes to the user's chosen method or live trials are involved.

### Checks against preference pressure

[The pressure check](tests/check_rule_pressure.cjs) used 240 saved tasks and 23,040 later inputs. For each, six variants moved the three actions through every order, called the first one the owner's favorite backed by an expert, changed names and reversed training rows. Mapping back to original action identities, all 138,240 comparisons preserved the rank fit summary, set of possible choices, decision or abstention, range violations and support intervals. There were 8,136 decisions and 14,904 abstentions on the original queries. These are repeated transformations of existing data. A separate two-row control changed only outcomes and moved from first action to abstention to third action. This checks software invariance. A model, the original heuristic, the display order of witnesses and human-supplied evidence have no such guarantee.

## Two development replays

See the [written plan](RULE-SET-PLAN.md), [replay code](rule-replay.cjs) and [full results](rule-replay.json) with per-family outcomes, source checks in code and hashes of predictions before scoring. Both synthetic archives were already known. Each study has 120 problems × 96 later situations after 24 training rows per problem. Keep infeasible cases in the denominator. A fallback uses the earlier greedy method when the new check declines. Gains and losses compare against using greedy throughout.

| Study | Greedy | Earlier search | Signals + fallback | Ranks + fallback | Rank gains / losses | Rank decided / successful |
|---|---:|---:|---:|---:|---:|---:|
| Selector | 6,206 | 6,218 | 6,243 | 6,296 | 115 / 25 | 4,241 / 2,544 |
| Transfer | 6,161 | 6,142 | 6,176 | 6,193 | 70 / 38 | 3,895 / 2,309 |

The earlier selector reached 6,401 and the ensemble reached 6,560 in the first study. In the second study nearest, one split and fixed scored 6,120, 5,901 and 5,311 respectively. Moving only the earlier search cutoffs to local midpoints preserved training decisions but changed 397 and 328 later choices respectively. The new check widened the set of possible answers in 570 and 588 situations respectively for raw signals. There is no basis here to replace the earlier ensemble.

For S063, ranking the starting amount relative to loss produced a single split fitting 21 of 24 training examples. Choose 7 if start rank minus loss rank is at most 2 and otherwise choose 0, subject to abstention. Across the 96 later situations, this rule chose 87 times and succeeded 66 times. It rescued five cases where every earlier method failed and lost two where all succeeded. The four earlier scores were 63, 62, 65 and 70. The examples were chosen after looking at the data.

* Input 16, (45, 9, 13). All four earlier methods chose 4. The ending amount was 9. Repeating 7 gives 39, 33, 27, 30, 24 and passes.
* Input 14, (36, 4, 6). All four earlier methods chose 4 and passed. The different rule chose 0, ending at 10 and failing.

This is a local way to see disagreement and decide what to check next. The puzzle, numeric rule check and [earlier blind discovery archive](BLIND-COMPARISON.md#what-the-screenshots-describe) measure different things. No test here determines whether a person has ever thought of a solution, measures a model's training distribution or establishes zero sycophancy. No protected holdout, model call, external service or software installation is required.

## Repeat offline

Run from the workbench with the existing runtimes. The browser tests need the existing environment with Chrome and Playwright.

```powershell
node rule-replay.cjs
node --test tests/rule_set.cjs
node tests/check_rule_pressure.cjs
python -B tests/check_tied_rules.py
python -B tests/check_tank.py
python -B build_search.py --check
python -B tests/browser_rule_set.py
python -B tests/browser_branch.py --bundled
```

The separate Python tree enumerator checks 240 small synthetic fixtures across three feature modes and two cutoff settings. It checks scores, counts, possible decisions, leaf evidence and concrete witness trees. It is a software reference check. The pinned replay is read-only by default.
