# Two teams can coordinate without sharing everyone's job class

[Open the planner](http://127.0.0.1:15503/#teams) · Offline copy (`Cut-the-longest-wait.html`) · [Phone instructions](README.md#cut-the-longest-wait) · [Initial plan](LOCAL-QUEUE-PLAN.md) · [Generated rules](local-queue-table.json)

## The decision

In the example there are seven short jobs at 3 seconds and five long jobs at 7 seconds. Everyone arrives together. Two identical counters are idle. Minimize the time the last person waits **to start**. Switching jobs once service has started is prohibited. Either team can change its own order. Communication and moving take no time. The service classes are known accurately within each team.

| Order | Last start | Everyone’s combined wait |
|---|---:|---:|
| ABCDEFGHIJKL, shortest first | 23s | 106s |
| ABCDEHFGIJKL, compromise | 22s | 109s |
| AHBCIDEJFGKL, two teams | **21s** | 126s |

**If another three seconds of combined waiting is acceptable, use the middle order.** It saves one second on the longest wait. Saving another second costs 17 more seconds across the queue. If the only objective is the last start, use the third row. The middle option came from an additional search with all labels visible. It requires information beyond the short messages. No preference or suggested order enters either search.

The last order starts A through G in sequence at one counter, starting K at 21 seconds. The other counter starts H, I, J and L at 0, 7, 14 and 21 seconds. Because the first ten service durations must fit by the last start, reserving the longest two leaves at least 7 × 3 + 3 × 7 = 42 seconds of service. Two counters need at least 21 seconds. Only 2 of the 792 possible short/long sequences attain that bound. Those two swap the simultaneous first pair, so the count does not describe two different mechanisms. It measures scarcity within a finite problem, with no implication about human or model originality. An ordinary full-information optimization of assignments also reaches this same bound.

Keeping the order after changing the long time to 15s would give 36s. Recomputing the team rule gives 33s. Holding back two long jobs and dispatching the rest longest first also gives 33s. This is a reason to check the inputs before switching. The dashboard separately grades any order the user proposes and acknowledges an equally good outcome.

## The change that mattered

In the [earlier six-person exercise](SIGNALS.md), helpers reported to a dispatcher who assigned people by name. The circle method used a four-way message per helper and sometimes observed the first job. Here each helper can choose a local order **after hearing the reports**. The dispatcher commits only to the order in which the counters take a person from one group or the other. Local control and shared messages are additional capabilities. The schedule never needs a mid-service decision. The dashboard simulation sees all labels so it can play every role and measure outcomes. It is a simulation of information limits, not a network privacy service.

1. Split the people into two groups of equal size, retaining their labels. With 4, 6, 8 or 10 jobs, each team answers “Do we have at least two long jobs?” Both hear the two answers. For 10 jobs the teams also need to know if the long duration exceeds twice the short duration.
2. Look up the calling order and each team's short/long pattern by its own count. Select the next person of the required class in original local order. No team needs to send the names or classes of all its people.
3. At 12, Team 1 keeps the same question. If 1.5 < long/short < 2, Team 2 answers “Do we have at least three long jobs?” If 2 < long/short < 2.5, Team 2 answers “Do we have two through five long jobs?” Only in these two bands, if both say no, ask Team 1 “Do you have exactly one long job?” For other ratios Team 2 uses the same question as Team 1. All reports arrive before service.
4. In the twelve-person example Team 1 answers no, Team 2 yes. Call teams in the order 1 2 1 1 2 1 1 2 1 2 2 2. Team 1 has only shorts. Team 2 offers L L L S L L. The dashboard contains the lookup table for every possible report under the selected timings.

The unusual choice in the second timing band is grouping **all six long** with **zero and one long**. A report can group very different situations together when the same calling order still works for each one. With durations 3 and 7 this leaves just (1+6) × (1+6+1) = 56 of 4,096 labeled assignments needing a third answer. Starting with the symmetric threshold of two would require a third answer in 57 × 57 = 3,249 assignments. At 3 and 5, the corresponding new rule asks again in 7 × (1+6+15) = 154 assignments. These counts weight all arrangements equally. They are not measured demand frequencies.

## What failed and what passed

The [initial test](LOCAL-QUEUE-PLAN.md) kept the ten-person timing split at twelve. **That transfer failed.** With five longs at twelve, durations (3,7) and (3,15) share the same side of the split. No single order is best for both, even with full class knowledge. At ten jobs with five longs the 252 patterns also contain no order optimal at both (3,5) and (3,7). The timing cut is necessary there if no information can arrive during service. The expanded twelve-person design used the failures in development. These are exhaustive simulations of a defined model. There is no independent field trial, new AI reply, paid job or holdout result.

| Jobs | Short / long seconds | One line | Shortest first | Longest first | Two longest held back¹ | Locally shortest first² | Team rule |
|---|---|---:|---:|---:|---:|---:|---:|
| 8 | 3 / 5 | 91 | 256 | 10 | 256 | 256 | 256 / 256 |
| 10 | 3 / 5 | 205 | 772 | 12 | 772 | 792 | 1,024 / 1,024 |
| 10 | 3 / 7 | 139 | 532 | 12 | 1,024 | 652 | 1,024 / 1,024 |
| 12 | 3 / 5 | 497 | 2,512 | 14 | 2,512 | 2,775 | 4,096 / 4,096 |
| 12 | 3 / 7 | 437 | 2,072 | 14 | 3,304 | 2,227 | 4,096 / 4,096 |

Every column counts arrangements attaining the lowest possible last start. ¹ Start the remaining jobs longest first. ² Both teams sort locally and use the same messages as the new method. We give this comparator the best fixed calling order for each public report transcript at the **exact** service times across all assignments. It cannot pick an order after seeing the private counts. Other than one line, the global rules use all job classes. On the twelve-person example the best of the seven original line policies starts the last person at 23s.

## Reconstructing the search

The [synthesizer](synthesize_queue.py) represents an order by a binary service sequence and a second word of team choices. First it simulates every service word, retaining the optimum for each long count. It intersects winners across the required timing range. Each split into two same-sized subsequences contributes an allowed calling order for that pair of local words. These sets are stored as bit vectors.

For a pair of public reports, each team has a set of possible counts. Choose one local word per allowed count for each team. The same interleaving must work across their entire Cartesian product. The search intersects allowed interleavings and drops a partial assignment only when a required count has no feasible continuation. The optional third question can split one team's count set in two. Identical counts can have many labeled arrangements. The extra-report objective weights them by their binomial multiplicities.

For four through ten jobs we checked all shared binary count partitions, including constant messages and counting complements once. One of eight shared encoders at six jobs worked for all timing ratios. Two of sixteen worked at eight. One of thirty-two worked in the lower band at ten, two in the upper band. The threshold of two works in both. The separate search that fixes each local order before the other team's report found no working shared encoding at six, eight or ten across the corresponding timing ranges. At four, ordinary local sorting can work.

In each difficult twelve-person band we tried all 63 × 63 ordered pairs of nonconstant count partitions, with at most one follow-up by either team per cell. We retained a protocol with the fewest extra questions under equal weighting. Counts 154 and 56 apply to this design space and timing bands. Optimizing for a different distribution, charging for local rearrangement or allowing further questions could change the choice. The full-information compromise separately enumerates every service pattern with the supplied counts, preserving order within a class. It keeps points that no other schedule improves in one waiting measure while matching or improving the other.

[Independent checks](tests/test_local_queue.py) calculate a lower bound by splitting counts between counters and reserving a longest assigned job for the end of each occupied counter. Actual schedules attain the bound. Every decision compares loads of the form i × short + j × long with nonnegative integer coefficients summing to at most the job count. The comparison can change only at one of the rational breakpoints enumerated by the verifier. Checking those ties, the intervals between them and a ratio above the largest covers all positive distinct service durations in this model. Counts across 4, 6, 8, 10 and 12 jobs are 16 × 11 + 64 × 23 + 256 × 43 + 1,024 × 63 + 4,096 × 91 = **449,904** schedule comparisons. Timing examples share jobs and policies. They are not independent trials.

The tests also check that the public interleaving stays fixed for a given transcript, that the two local choices use only their respective permitted inputs and that a suggested order cannot influence the generated order. This isolates a source of unwanted agreement in the software. It establishes nothing about how a language model would respond to persuasion. The input labels, objective and service assumptions still need evidence in real use.

From the workbench directory run

```powershell
python -B synthesize_queue.py
python -B tests/test_local_queue.py
node --test tests/local_queue.cjs
python -B build_search.py --check
python -B tests/browser_local_queue.py
```

The browser check requires the existing Chrome and Playwright environment. The executable uses a precomputed table so that mobile use requires no solver installation. The local JSON export includes the original classes, proposed order, timing inputs, scores, schedules, trade-offs and coverage by count pair. It is a report, without an import function.
