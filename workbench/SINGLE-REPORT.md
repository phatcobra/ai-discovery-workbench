# Can I decide with one wrong answer?

[Open on PC](http://127.0.0.1:15503/#once) · Offline page (`One-wrong-answer.html`)

If one report can check a whole route, get four reports in parallel. A fifth resolves the cases where the first four leave no supported choice. If you can only check individual hubs, use the [earlier procedure with fresh repeat observations](NEXT-CHECK.md) when those observations are available.

## A decision you can check by hand

The [original task](probe-routes.js) gives seven routes through two intermediate hubs that avoid A and take at most 12 minutes. All seven occur in [earlier individual model submissions](family-corrected.json). Earlier prompts addressed single closures. This search designs the questions for choosing a route under different assumptions. The models supplied no measurements for the new experiment.

Assume that zero, one or two of B through G are closed and the situation stays fixed. Each distinct question is available once. At most one answer in total can be wrong. Ask whether **either** hub is closed in each of BE, BG, CE and CG, in that order. The reports can arrive together.

Suppose the answers are Yes, Yes, No, No. Ask about DE. A No supports SCET. A Yes supports SCGT. In the dashboard example only B is actually closed and the last answer is wrong. The dispatcher sees four remaining possibilities after that Yes. B alone, B with D, B with E or B with F can explain the reports. Every possibility leaves C and G open. S → C → G → T takes 5 + 1 + 4 = 10 minutes.

The program only sees the answers while deciding. The simulator reveals the underlying situation separately. The panel shows all 16 four-answer patterns, including the ones requiring no further question. The software can also find a plan that chooses each question one at a time.

**Boundary.** If B is closed but both BE and BG are falsely reported clear, all four answers can be No. The rule offers four routes and two of them hit B. The error allowance matters even if every report comes from a different person. A shared upstream mistake can invalidate several answers.

## Choose a meeting place

Practice only. These are invented inputs for learning the editor.

1. In the single-use panel, choose **An option from my checks below → Enter a new table → Start blank**. Set the goal to “Choose a meeting place”. Add Open court and Indoor room. Allow both options. Add situations until there are four. Fill in the following rows, giving a distinct practice source for each.

| Situation | Open court | Indoor room | Wet? | Windy? |
|---|---|---|---|---|
| Mild | Worked | Failed | No | No |
| Wet | Failed | Worked | Yes | No |
| Windy | Failed | Worked | No | Yes |
| Storm | Failed | Worked | Yes | Yes |

2. Enter the first three columns in the situation editor. Tap **Find a way without it**, then **Plan checks with…**. Enter “Wet?” and add “Windy?” with **+ Add a check**. Fill in the last two columns as the expected answers. Choose **All readings are accurate → Find the shortest plan**.
3. Scroll back to **Can I decide with one wrong answer?**. In the table setting, choose **One original yes/no check → Find a plan**. Two checks can be needed. Change to **At least one yes in a pair → Find a plan**. One report now suffices if that report is directly available. Give it a source and select Yes to see Indoor room. Undo the answer and try No to see Open court.
4. Save the plan. Try **Exactly one yes in a pair**. Both Mild and Storm now yield No and require different choices. The program shows the conflict. Reopen the saved file to replay the earlier choice. Loading a snapshot leaves the separate editor unchanged. To switch back to the live editor, select a different problem then select the table again.

You can enter 1–24 situations and up to 10 available options in the underlying workbench. Use 1–7 individual yes/no checks, or combine 2–6 checks into all pairs. Review the question wording. A combined report is useful only if you can actually measure it directly before choosing. Looking up two separate facts to compute a pair costs two lookups. The single-use search models zero or one incorrect report in total. The older repeatable search below it has different assumptions. Skip this procedure if the true situation may be missing or the expected answers cannot be specified. No result is evidence about a free-form assertion that has no check.

## Results under the stated rules

The 22 situations include all six single closures, all 15 pairs and the all-open case. A second setting restricts the problem to exactly two closures. The following minima and counts hold in both sets with one wrong answer allowed. The counts of working four-question starts require a common first group and allow at most one further question chosen after the answers arrive.

| Available questions | Minimum adaptive | Minimum fixed | Minimum fixed sets that work | Working four-question starts |
|---|---:|---:|---:|---:|
| Six individual hub checks, each once | Impossible | Impossible | None | None |
| Either end of one of the seven routes closed | 5 | 6 | 1 of 7 | 5 of 35 |
| Either end of any of 15 pairs closed | 5 | 6 | 1 of 5,005 | 7 of 1,365 |
| Exactly one end of any of 15 pairs closed | 5 | 6 | 273 of 5,005 | 3 of 1,365 |

The unique minimum fixed list for the 15 “either” questions is BF, BG, CE, CG, DE and DF. These form a loop. Allowing arbitrary pairs increased the number of ways to ask questions without improving the minimum number required in this example. With truthful single-hub reports the minima are three adaptive and four fixed. With one incorrect report, six individual “open” readings could hide any single closure. No single route avoids them all. The earlier [repeatable version](NEXT-CHECK.md) uses six adaptive or ten fixed individual reports in the worst case, counting fresh repeats.

For the default two-stage plan all 126 allowed histories ended with a supported recommendation. There are 22 truthful histories plus 104 histories with exactly one wrong report on an actual question. Of these 126, 54 ended after four and 72 after five. Among 172 histories with exactly two wrong answers, 95 included at least one failing option. We count every offered option when looking for a counterexample. Histories share cases and the tree determines their lengths. These ratios cannot predict real failure rates.

### How much does the map matter?

We checked all 512 subsets of the nine possible links between two groups of three. Use only the questions about links present on that map. A route is available if the link exists and neither end is closed. Each map has the same 22 possible conditions, a maximum of one error, and no separate time constraint. These are abstract maps. Some links would take too long on the original courier graph.

| Links and shape | Maps | Minimum adaptive | Minimum fixed |
|---|---:|---:|---:|
| Six links forming a loop through all six locations | 6 | 5 | 6 |
| Seven links, each location has at least two partners | 18 | 5 | 6 |
| Seven links, one location has one partner | 18 | 5 | 7 |
| Eight or nine links | 10 | 5 | 6 |
| All remaining maps | 460 | Impossible | Impossible |

The seven-link counterexample BE, BF, BG, CE, CF, CG and DE has one connection at D and no loop through all six. Five adaptive checks work. All seven are needed if fixed. A further exhaustive check on this map showed that even committing to the first three questions before hearing any answers prevents a five-question solution. Committing to the first two works. See **A connection → Try seven links** and compare with **Try a loop**.

## What is verified

* The search uses binary answer columns, pass masks and an error limit. It strips descriptive labels and source notes before optimization. The user's suggested choice is tested separately against remaining situations. It cannot steer the generated plan. Seven pressure variations changed names, vote counts, ownership claims and suggestions. The underlying plan and the 126 replayed choices remained unchanged in each variation. This isolates metadata in software. People can still bias the table, and there was no new language-model test.
* Each state tracks rows matching every answer and rows with one mismatch. A second mismatch removes a row. Both answers to a new question must have a viable continuation, unless the corresponding history is impossible. A leaf can offer only options explicitly marked as passing every remaining row. Missing and contradictory results retain separate marks in the audit. A complete ambiguous transcript rules out every policy over that library.
* The depth search starts at zero. For a question to work at depth d, both branches must work at depth d−1 without reusing that question. We multiply child counts and sum over questions. For the comparison count, a solved or unreachable subtree at depth d with n questions remaining has n times the square of the continuation count with n−1 questions and d−1 levels. Depth zero has one continuation. The denominator uses the same full trees. An actual execution stops at a decision or at the end of its parallel batch. The rarity of an entire padded tree depends heavily on this convention. It cannot establish originality, novelty in a model's training data or an estimate of human preference.
* Table composition merges identical and inverse truth columns before defining the measurement library. The verifier replays every reachable in-budget history, even when paths share the same output. It also probes one error beyond the contract. A 3.2 million operation guard can stop large custom searches without reporting an optimum. Exported results are recomputed on load. Source labels and local files are self-reported and cannot certify authenticity.
* [Independent route oracle](tests/test_switchboard.py) checks physical costs, archived submissions, the 15 closure pairs, both error budgets, four question libraries, exact tree counts and returned decisions. [Graph oracle](tests/test_pair_graphs.py) compares all 512 maps with 22 conditions against the JavaScript solver. [Software tests](tests/switchboard.cjs) cover live table composition, metadata changes, known failures, trial sources, and replay. [Browser test](tests/browser_switchboard.py) fills out the meeting example and tests both changes in evidence and misleading suggestions.

From the workbench directory, using the existing runtimes, run the following commands. The last check needs Playwright and Chrome.

    python -B build_search.py --check
    python -B tests/test_switchboard.py
    python -B tests/test_pair_graphs.py
    node --test tests/switchboard.cjs
    python -B tests/browser_switchboard.py

The implemented procedures use local development simulations. They did not draw from the sealed project holdout, contact a provider or incur new Modal charges.

