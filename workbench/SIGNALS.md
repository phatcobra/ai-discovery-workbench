# Two messages can change which order works

[Dashboard](http://127.0.0.1:15503/#signals) · Offline (`Two-counter-search.html`) · [Enter your own case](README.md) · [Original simulation](DISTRIBUTION.md)

In the six-person simulation, two helpers can each send one of four messages. The dispatcher then attains the smallest possible longest wait for **every** assignment of two positive service durations, even when those durations and the deadline change. The dispatcher needs to observe at most one service class at the moment service begins. The helpers must already know their own three classes. Nothing here measures an AI's tendency to agree, the frequency of an idea in training data or historical priority.

## How to run it by hand

All six people arrive together at two identical free counters. Whoever goes next starts at the first available counter. Service cannot be interrupted. A long job lasts longer than a short one. We are allowed to reorder people. Check the longest wait to **start** service, with a strict deadline. Communication and checks take no time. The method can make a particular person wait longer. Use the ordinary queue if arrival order is binding.

1. Each helper has three people, ABC or DEF. Look at them in a circle, third followed by first. If all take the same time send 0. Otherwise report the position of the long job immediately followed by a short one. Send 1, 2 or 3. Each mixed group has exactly one such transition. The remaining person is unknown to the dispatcher.
2. If both groups are mixed, start both unknowns, then both known shorts, then both known longs. Within each pair use the left group first.
3. If one group is uniform, call its people X, Y, Z. In the mixed group use L for the known long, S for the known short and U for the unknown. Start X and Y. If X is short continue Z, S, L, U. If X is long continue U, S, Z, L.
4. If both groups are uniform, start A and D. If A is short continue B, C, E, F. Otherwise continue E, F, B, C.

For the rescue example ABC needs 180, 180, 60 seconds and DEF needs 180, 60, 60. The reports are 2 and 1. A and F are unknown. The order A F C E B D gives starts at 0, 0, 60, 120, 180, 180 seconds. With alternating starting lines, the best of the original seven methods takes 300 seconds to start the last person. At strictly under 300, every one misses.

## How the unusual rule emerged

The [first plan](SIGNAL-PLAN.md) and [input hashes](signal-lock.json) record the earlier two yes/no reports. The hand solution was already known for the original timing and the [individual check planner](peek-search.js) had been run. We then enumerated the yes/no rules and tested other timing conditions. After seeing failures, we expanded the search to four symbols and inspected which ways of grouping the triples still permitted an optimal decision. The resulting [circle rule](circle-dispatch.js) is a follow-up using the same cases. The evidence is exhaustive for its stated mathematical model. The exercises use synthetic development cases, with no fresh independent demand, project holdout, new model calls or spending.

| Earlier experiment, six people, 60 or 180 seconds, start before 300 | Passed out of 4,096 |
|---|---:|
| Best single old rule by total | 2,560 |
| At least one of the seven passed, chosen with hindsight | 2,902 |
| Two yes/no reports with one conditional choice | 3,648 |
| Two four-way reports | 3,648 |
| All times visible | 3,648 |

There are 64 service strings and 64 starting-line assignments. The new policies ignore line labels. These are 4,096 simulations, with repeated service strings. Of the 1,194 simulations missed by every old rule, 746 were recovered and 448 cannot pass. No old success was lost under these times. Extra information is the reason this comparison can beat the original policies. With no information on unstarted jobs, any always-busy rule choosing among indistinguishable unseen people simply permutes all 64 strings. It covers 40. An oracle knowing the whole string covers 57. The two local helpers together observe six classes, even though they communicate less.

**Individual checks.** Without helpers, at most 0, 1, 2 or 3 advance checks can cover 40, 48, 53 or 57 strings, respectively. Three checks in the worst case suffice. The rule averages 1.5 per assignment under equal weights. [The planner](peek-search.js) stores the unseen, known short and known long counts, two next-free times and remaining check allowance. It considers every dispatch class and inspecting a waiting job. Each new observation splits the labeled assignments equally. Maximize passes, then minimize total inspections across all assignments. A [separately implemented oracle](tests/peek_oracle.py) keeps the actual compatible assignments and tries every identity through seven people. The dashboard checks 1–10 people by replaying all assignments at each budget. A live walkthrough commits to a person before asking for their time. Known durations cannot be changed midway.

**One bit per group.** [The frozen rule](queue-signal.js) sends yes for a short third job or a short first job followed by a long second job. For reports 00, 10, 01 use ABDECF, AEBCDF, DBEFAC. For 11 start A and D, continuing BCEF if D is short and CFBE if D is long. The [search](signal-search.js) verifies the 720 orders on all 64 assignments before composing 17,280 conditional orders. Each pair of suffixes shares its opening two jobs. The second starter's class selects the suffix. The four report pairs partition the assignments. For a given encoding, take the best fixed choice in each cell, then allow the biggest single improvement from switching. A cell at its full-information bound cannot improve. In the original timing, 24 of 256 common yes/no truth tables reach 57 with this switch. Zero do so using fixed orders alone. Complementary tables count separately. If the left message is always inverted, the frozen rule drops to 38 passes.

A fixed order cannot cover all feasible worlds even with different one-bit encoders per helper. Consider exactly one short per group. Each helper must assign the same bit to two possible positions. The four combinations produce a four-cycle of pairs among the labeled people. For a fixed order the only successful pairs of short positions are 12, 14, 24 and 34. Those edges contain no four-cycle. The conditional choice is essential here.

**Failure on transfer.** In S L S / S L S, short 60, long 140, start before 190, one line reaches 180 seconds. The frozen yes/no rule reaches 200 and fails. The four-symbol rule reaches 120. Three service strings across two of the nine distinct deadline profiles exposed losses against the ordinary queue. The [recorded study](signal-study.json) keeps all 1,143 timing checks, all 4,096 baseline comparisons and the complete yes/no table scores. These are logical tests. We have no reason to weight real cases equally.

## Why the four reports work

For short duration s and long duration l, remove the final job from each occupied counter. At least four jobs remain. Their workloads cannot exceed the last start time. Both counters may be used, and putting the longest assigned job last on each is optimal for that assignment. These facts give the following lower bounds, all attained by the circle rule.

| Number of long jobs | Minimum last start |
|---:|---:|
| 0, 1 or 2 | 2s |
| 3 | min(l + s, max(l, 3s)) |
| 4 | l + s |
| 5 or 6 | 2l |

For three longs, a nonfinal long either shares a counter with at least one other nonfinal job or leaves at least three jobs on the other counter. With four longs, at least two nonfinal longs either share a counter or one shares with another job. With five or more longs, at least three remain. One counter must process two. For any six jobs at least two nonfinal jobs are on one counter.

The [Python verifier](circle_proof.py) compares the executable JavaScript rule to every split between counters and to these formulas. Normalize the short time to 1. Every comparison involves loads i + j × r with nonnegative integer coefficients summing to at most six and r the duration ratio. The order of all such loads can change only at their intersections. Check every intersection above one, a point in every interval and one beyond the last. This gives 23 representatives including ties. Within an interval all orderings and equality relations are fixed. Assignments with equal durations are trivial and the editor requires two distinct durations. The proof covers all 64 labeled service strings for each representative. The browser accepts whole seconds and bounds inputs.

The verifier assigns all 720 permutations a bit vector of worlds in which each is optimal across every ratio. For each shared partition of the eight local triples, a pair of reports determines a set of compatible worlds. Try every next person before reading their service class. Both continuations must have a successful order. A prefix can be rejected immediately when some compatible world has no optimal suffix. The [certificate](circle-proof.json) records all 4,140 partitions, a failing cell for each rejected design, all vectors and the executable policy traces. Of 1,701 ways to partition the triples into exactly four nonempty reports, eight allow an optimal dispatcher across all duration ratios. That is **0.47% of this finite design space**. This statistic counts equally weighted, unlabeled partitions. It says nothing about how likely a person or model is to invent one.

Four messages are necessary with a common alphabet. At short 60, long 180 and a deadline of 121, exactly two longs must occupy the final two positions. There are 15 possible pairs. Each successful dispatch sees four shorts in succession before learning where those longs are. Hence a pair of reports can cover at most one of the 15 pairs. Three messages from each helper provide only nine combinations. Four provide 16.

## Reproduction

From the workbench directory with the existing runtimes, use the following commands. The browser check needs the existing Playwright and Chrome environment.

```text
node signal-study.cjs
python -B circle_proof.py
python -B tests/test_signals.py
node --test tests/dispatch.cjs
python -B build_search.py --check
python -B tests/browser_dispatch.py
```

The public planning input consists only of queue size, short time, long time and strict target. A proposed order gets a separate identical schedule check. Tests change preference, example, and authority metadata while holding those quantities fixed and check that the search output stays unchanged. That verifies isolation in this code path. It cannot show how a model behaves in conversation. Numeric constraints and the choice of metric can themselves encode preferences. Cases with delayed observations, inaccurate reports, nonzero query time, changing arrivals, different service speeds or fairness requirements need a new contract.
