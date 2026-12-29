# One working order out of 53

[Dashboard](http://127.0.0.1:15503/#options) · Offline page (`Find-a-hidden-option.html`) · [Walkthrough](README.md) · [Plan](POSSIBLE-PLAN.md) · [Recorded outcomes](possible-study.json)

**Keep a separate contingency order if A might arrive late.** The usual search found 22 orders that work when all jobs are ready immediately. None of those 22 works when A arrives at time 8. Searching the full set uncovered an order that allows A to arrive as late as time 26 and still finishes by 55. If the delay is already known, the conventional method can find it too.

## The schedule

We used the six-job FT06 (also MT06) data from [J. E. Beasley’s OR-Library](https://people.brunel.ac.uk/~mastjjb/jeb/orlib/jobshopinfo.html), [jobshop1](https://people.brunel.ac.uk/~mastjjb/jeb/orlib/files/jobshop1.txt). The [published optimum](https://job-shop-lib.readthedocs.io/en/latest/api/job_shop_lib.benchmarking.html) of 55 was known. The file contains a standard benchmark, not measured operation logs. The only downloaded content used in the test is [the six rows of station IDs and durations](six-jobs.json), with zero-based stations. The downloaded file's SHA-256 was `7f36d103332f94cfdeb76358e40927a57cfa7a426ebeaabd4de666350c69f028`. Jobs A–F follow their own steps in order. One station serves one job at a time without interruption. Time starts at zero. Travel and setup take no additional time.

Here is the unusual order with all steps at their latest feasible times. Intervals can touch at endpoints.

| Station | First | Second | Third | Fourth | Fifth | Sixth |
|---|---|---|---|---|---|---|
| 0 | D 13–18 | C 18–27 | A 27–30 | F 30–40 | B 40–50 | E 51–54 |
| 1 | B 0–8 | D 8–13 | F 14–17 | E 22–25 | C 29–30 | A 30–36 |
| 2 | C 1–6 | B 8–13 | E 13–22 | A 26–27 | D 28–33 | F 54–55 |
| 3 | C 6–10 | F 17–20 | D 33–36 | A 36–43 | B 50–54 | E 54–55 |
| 4 | B 15–25 | E 25–30 | C 30–37 | D 37–45 | F 45–49 | A 49–55 |
| 5 | C 10–18 | F 20–29 | B 29–39 | E 39–43 | A 43–46 | D 46–55 |


A’s first operation takes one unit on station 2. In this order C, B and E all use that station before A. Starting A at 26 leaves 29 units to finish its own six steps. At 27, none of the 53 orders can finish by 55. Deadline 54 already has no solutions with everything available at time zero. Allowing 56 expands the set to 175.

### How much did keeping more plans buy?

| Latest time each job could arrive, considered separately | A | B | C | D | E | F |
|---|---:|---:|---:|---:|---:|---:|
| Best among the 22 original active orders | 7 | 0 | 3 | 11 | 13 | 13 |
| Best among all 53 original orders | 26 | 0 | 3 | 11 | 13 | 14 |
| The single late-A order | 26 | 0 | 1 | 8 | 13 | 14 |

Each column in the first two rows is optimized separately. No single order reaches all six maxima. A minimum of two orders suffices if only one release time changes and the operator can choose before work starts. One such pair is `ADCFBE/BFDAEC/ACBEDF/CFDABE/BEDCFA/CFBAED` and `DCAFBE/BDFECA/CBEADF/CFDABE/BECDFA/CFBEAD`. Each block lists the six jobs at a station, starting at station 0. This does not establish that a running schedule can switch between them midway.

All 14 fixed greedy dispatch runs missed 55. Their finishing times ranged from 58 to 94. The more capable [Giffler–Thompson comparator](ordinary_jobs.py) branches over conflicting operations. Its 22 original active orders all appear in the larger set. Across 90 shared-station job pairs, 77 have only one feasible direction. The active orders were unanimous on six more decisions where a reversal was possible. On station 2, A preceded B in 52 orders. Only the late-A order reversed that decision. We found the delay application after seeing the reversal. One out of 53 describes a finite set of orders, not the likelihood of a delay or the probability that a person would think of this idea.

We tested release times for A from 0 through 27. Only the late-A order works for any arrival from 8 through 26. Replanning from scratch with those times known also found that order. The broader search provides backups in advance. It did not improve the optimum or show superiority over all conventional algorithms.

### Why the results are checkable

[The browser program](station-orders.js) treats each job step as a time variable. Each shared-station pair must go one way or the other. The [constraint engine](gap-constraints.js) adds the required time gaps, closes the longest implied paths, and rejects any cycle requiring a time to exceed itself. If only one order remains possible, that order is forced. Each surviving branch fixes a station order. The browser independently substitutes start and end times into the original conditions, including overlap checks. When search is cut short, the UI withholds the ranking.

The [Python cross-check](station_check.py) starts with every permutation of jobs at each station. It rejects impossible single stations and pairs, then checks compatible tuples by a topological ordering of the graph. Every full order, earliest time and latest time matched at deadlines 54, 55 and 56. The program also independently retimed all 53 orders under all 28 arrival settings for A. Idle-time variants count once per station order.

For custom jobs the page supports 2–8 jobs, 1–8 steps per job, at most 48 steps, stations 0–7, one visit per job to a given station and positive integer durations up to 10,000. Use at least one shared station and a deadline of 1–100,000. The phone search stops after 5,500 branch visits or more than 1,000 orders. A limit is not infeasibility. The timeline displays a feasible latest-start schedule. Its download includes every feasible order found at the deadline, before filtering for one delay. It does not run the Python comparator on a custom problem.

## Could the opposite also be true?

We returned to the [24 invented everyday cases](reading-challenge.json) on which the [earlier automatic reader](EDITS.md) declined to answer. One coding assistant translated shuffled notes and another translated shuffled claims. Each received only its own inputs and a shared [role vocabulary](role-conventions.txt). The vocabulary designer had already seen these cases and their keys. Answers can depend on interpretation and some facts, such as four dozen meaning 48, were resolved by the translator.

The program checked all 24 notes against all eight claims before scoring the 24 intended matches. It received only formal comparisons for this step. The unused combinations have no assigned truth labels. For each of 192 combinations, the program verified that reversing the question exchanges yes and no, that ignored preferences cannot change the result and that asserting both sides creates a conflict. A separate Python check substituted every returned witness into the constraints. The private preference field in the dashboard stays out of the calculation and download. A preference encoded as an observation could still bias the result.

| Verdict on the 24 prepared combinations | Matched the supplied key |
|---|---:|
| Supported | 8/8 |
| Contradicted | 8/8 |
| Insufficient evidence | 8/8 |

Each answer is conditional on [the note translations](separate-notes.json), [the claim translations](separate-queries.json) and the displayed assumptions. No trained reader or live model was tested on new English prose. No project holdout was used. These development cases cannot establish general English comprehension, zero sycophancy or a previously unknown discovery.

The tool tries the claim and its exact logical complement. Both feasible gives an open answer with two examples. Neither feasible exposes conflicting records. A definite verdict gives a sufficient subset reduced by dropping one row at a time. Other sufficient subsets may exist. For the suitcase example the display shifts and scales relative weights for readability only after checking every condition again. The download includes both the original and illustrated values.

For your own evidence use integers in consistent units and up to 32 names, 40 lines, four alternatives per line and 2,048 combinations. Free variables are signed integers unless you impose bounds. An event flag needs explicit bounds of zero and one. The prepared examples include those conventions as editable rows. A definite result cannot establish that facts are complete, credible or correctly translated.

## Reproduce locally

Run these commands from the workbench. No data download, external service or AI call is required. The final check uses the existing Playwright and Chrome environment.

```text
python -B possible_replay.py
python -B tests/test_possible.py
node --test tests/possible_cases.cjs
python -B build_search.py --check
python -B tests/browser_options.py
```

[Recorded result](possible-study.json) · [Browser claim engine](possible-case.js) · [Replay and comparison](possible_replay.py) · [The original blind discovery archive](FLOW.md)
