# Which observation should come next?

This records the original zero- and one-error comparison. [The later source-aware planner](ORIGINS.md) adds a two-error plan, linked source reports, a general construction for compatible pairs and a panel analysis of saved model replies. Its instructions supersede the original single-report assumptions when sources repeat.

[Open planner](http://127.0.0.1:15503/#checks) · Offline file (`What-to-check-next.html`) · [Edit, try and review your own problem](README.md#what-should-i-check-next)

**Check what would change your decision.** On the delivery map, a report that B is open makes it worth checking E, F or G next. Confirming B immediately would use up the six-check budget on some paths. If two rooms need different kits, sometimes bringing both kits settles the decision while the room is still unknown.

The software builds a procedure from possible situations, supported actions and yes/no measurements. Asking what an adviser favors never enters the search. After each measurement the planner lists which situations still fit. It can validate the favorite, give a counterexample, leave an answer open or recommend a different supported option. This is a property of the software when opinions are labeled correctly. It does not establish a change in any underlying model.

## What changed since the nine-model run?

The [original task](probe-routes.js) and [archived Modal run](FAMILIES.md) allowed the dispatcher to know which **single** hub had closed. Here we instead consider zero, one or two simultaneous closures among B, C, D, E, F and G. No route can use A. Each check tells us about a single hub, with one possible wrong report across the entire history. Route durations, directed links, the two-hub requirement and the 12-minute limit stay fixed. All inputs are synthetic. This is a new analysis of earlier answers, not a new model trial or independent holdout.

The seven alternatives are exactly the permitted working routes. Every one previously appeared in at least one raw individual submission. The new search concerns the procedure for selecting among them. The number of models submitting each route, counting each model once per route, was SDFT 5, SBFT 4, SCGT 4, SBET 3, SBGT 3, SCET 3 and SDET 2. These counts describe nine model runs, including two Llama sizes. They are not independent votes or estimates of the general frequency of an idea.

**Choose three routes.** The three most popular miss two of the 22 cases. If F and G close, every popular route ends through one of them. If C and F close, the only member of that trio avoiding F goes through C. Replace SDFT with SDET and every case has a working route. The replacement follows from which hubs the routes share. The three new routes use disjoint intermediate hubs, so two closures cannot hit all three. Exhaustive search found just three successful trios among 35. Two keep the most popular route, SDFT.

| Three retained routes | Cases with a working route |
|---|---:|
| SDFT, SBFT, SCGT (popularity) | 20 of 22 |
| SBFT, SCGT, SDET | 22 of 22 |
| SBGT, SCET, SDFT | 22 of 22 |
| SBET, SCGT, SDFT | 22 of 22 |

**Allow every route in a model's own submissions.** Gemma and Glimmer each supplied four that cover all cases. They permit a six-check plan. Mistral supplied three with full coverage and needs seven checks. DeepSeek covers 21, Phi 20, Granite 19 and each of Qwen and the two Llamas covers 11. These are individual saved submissions across rounds, excluding software discoveries. The model never saw the new measurement task. No model receives credit for the planner’s generated procedure.

## How much information do you need?

Using all seven routes, the program checks every eligible question at every relevant history, skipping a branch only when it cannot improve the best worst-case result. Tie order follows question order. A fixed checklist can be designed intelligently in advance but cannot change its questions. The comparison also includes an ordinary adaptive method that confirms each answer before moving forward.

| Synthetic problem | Allowed wrong reports | Adaptive minimum | Confirm each | Best fixed list |
|---|---:|---:|---:|---:|
| Delivery | 0 | 3 | 3 | 4 |
| Delivery | 1 | 6 | 7 | 10 |
| Two kits | 0 | 2 | 2 | 2 |
| Two kits | 1 | 4 | 5 | 5 |

The numbers are worst-case counts of unit-cost binary answers. With one possible mistake, confirming a truthful plan of depth d uses two readings per step and a third to resolve disagreement. Even if further checks take just one reading after a disagreement consumes the error budget, a mistake at the last step can still cost 2d+1 for d greater than zero. We count new measurements, not distinct questions. Nothing requires a free repeat from the same source to be trustworthy.

**Worked failure.** B really is closed and all other hubs are open. Reports B open, E open, B closed, B closed and C open lead to SCET. There are four compatible situations left. The route works in each. If two reports of B open are both false and E is reported open twice, the plan chooses SBET. That route fails. The practice button shows the true closure separately from the inferences made from the reports.

| Fixed strategy on the courier map | Wrong reports on the path | Passed | Failed |
|---|---:|---:|---:|
| Assume perfect reports | 1 | 32 | 22 |
| Allow one mistake | 0 | 22 | 0 |
| Allow one mistake | 1 | 99 | 0 |
| Allow one mistake | 2 | 139 | 88 |

We enumerated every situation and every reached set of zero, one or two wrong report positions. A plan that stops early has fewer opportunities for error. For the six-check plan, 33 single positions and 103 pairs of positions would put at least one error after stopping. Those padded entries are excluded. The enumeration picks the first supported option in table order when there is a tie. The counts describe different paths, with different denominators. They do not give field error probabilities. Multiple sources can share a mistake, and a bad assumption in the table can invalidate all the checks.

### Why six is the minimum

An exhaustive solver constructs the six-question policy. A short lower bound rules out five. Let the first answer be open. In the opposite stage of three hubs, restrict attention to the three situations where exactly one of those hubs remains open. The first report is truthful and each situation needs a different action. If just four questions remain, choose an answer to the next one that is truthful in at least two situations. Each of those two can still produce at least four distinct three-bit continuations, one honest and one for a single error in each of the three positions. The third situation has at least one continuation. Pad shorter paths to length three. At least nine distinct continuations are needed and only eight exist. The test also checks that after any first open report, a six-question policy must next check a route-compatible hub of the other stage.

For a fixed list, the independent Python verifier enumerates all 8,008 multisets up through ten measurements, without capping repeats. No list shorter than ten works with one wrong answer allowed. Nine length-ten lists succeed, including BBCCDEEFFG. Every truthful transcript and every one-bit change is checked. For each possible received transcript all consistent situations must share at least one working route. Pairwise common routes alone do not suffice.

### How rare is that performance under random search?

Imagine generating a whole question tree. At every history pick uniformly among measurements whose true answers differ across the situations still possible. Make choices independently even at different histories that lead to the same state. Stop when one route handles all remaining situations. Require that **every possible path** succeeds within the optimal budget. This is a specific random baseline. A sensible designer has access to other strategies.

At a settled state the probability is 1. At an unsettled state with no questions left it is 0. Otherwise average, over allowed questions, the product of the probabilities on the two branches with one fewer question. A Python calculation with exact fractions gives 11/150 with reliable reports and three questions. With one error and six questions it gives 27949862402327865251152643 / 173524707213926400000000000000000, about **one in 6.2 million**. The independent JavaScript computation agrees. This probability concerns a full randomly generated policy. It neither measures a single delivery’s chances nor establishes originality, model likelihood or historical priority.

## Using it outside the courier example

The kit example is an invented booking for one of five activities. Room 1 indicates pottery or paper crafts, Room 2 indicates chess or puzzles, and pottery and cooking request the water cart. Cooking takes place in the kitchen. The ten options are loads of two activity kits. Every pair of possible activities shares a load. No single load suffices for all five. Chess and puzzles are indistinguishable to all three checks, yet taking both kits works in either situation. This is why the search stops at a supported action instead of requiring exact diagnosis.

For your own case, start with a [coverage comparison](REVIEW.md). Use two to ten options, one to 24 distinct situations and at most seven binary checks. List compound situations when needed. A positive result needs evidence. The planner uses all options when the limit allows it. Otherwise it transfers the first smallest supported set within the limit. It does not optimize which subset to preselect for faster measurements. Inspect its names before proceeding. The proposed favorite in the comparison does not control this selection. Only add actions you can actually use. If none covers a particular situation yet, improve that evidence or search for alternatives first.

Each check needs a known truth value in every situation. A blank or disputed prediction is a reason to omit the check or refine the table. Every entered observation needs its own source note. Exact normalized repeats of the same note are rejected. This cannot establish genuine independence. A check you cannot perform is retired for the rest of that path without ruling out any situation. The remaining plan is recomputed. If a group of indistinguishable situations has no common verified choice, the planner shows that group and withholds a complete guarantee. Other branches may still be solvable. A failed, conflicting or untested mark cannot qualify a solution. Selecting a suggested option only changes the inspection panel.

The procedure assumes that checks are available again when needed, a single underlying situation stays fixed, all relevant situations are listed, truth values are correct, and the total false report allowance is valid. Each proposed answer must pass in every still-possible row. For one error, keep separate sets of rows with zero disagreements and exactly one. A mismatch moves a row from the former to the latter, or removes it from the latter. Both sets must be considered when accepting an option. For zero errors keep just the rows consistent with all readings. No compatible rows means an inconsistency, never automatic success.

The adaptive search chooses a question minimizing one plus the larger remaining depth across its two answers. A question on which everyone agrees cannot improve the worst case, because the matching answer leaves the state unchanged. Every split strictly decreases twice the number of rows with a spare error plus those with no errors left. Memoization shares these subproblems. The fixed comparison caps a question at three copies with one possible error, since three determine its truth by majority. With perfect readings one copy suffices.

The private JSON stores table, checks, assumed reliability and observation log. Reopening recalculates the chosen questions and rejects malformed input or an invalid order. It does not authenticate the file or notes. Save the original comparison separately to edit the underlying outcomes. Everything stays in the browser until a file is saved. No model call, software installation, holdout access or change to an installed skill is involved.

## Reproduce locally

From the workbench, using the existing Python and Node environments, run the following. The last test uses the existing browser-check environment with Playwright and Chrome.

```powershell
python -B tests/test_safe_route.py
python -B tests/test_next_check.py
node --test tests/next_check.cjs
python -B build_search.py --check
python -B tests/browser_next.py
```

The independent Python tests reconstruct the courier map and game, count random policies and check the JavaScript solver on both kit cases, five edge cases and 120 seeded tables. The Node tests exercise all reachable yes/no histories of the selected example policies, every candidate suggestion, error positions, rejected evidence and archived routes. Browser tests cover the standalone page, a phone-width menu flow and a direct dashboard link with a user-authored case, source conflicts, unavailable observations, saving, reopening and a deliberately invalid file.
