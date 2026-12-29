# What is one tick of warning worth?

[Open on this PC](http://127.0.0.1:15503/#options) · Offline page (`Find-a-hidden-option.html`) · [How to try it](README.md#can-waiting-one-tick-help)

**Plan how to change the order after a delay. Only schedule an intentional pause when you can identify the information it buys and the protection it costs.** In 2,913 completed random problems, allowing changes after the event improved the best count in 1,598. A deliberate pause improved on that in one. Another 87 remain unresolved. No on-site trials took place.

## The counterexample

In the [selected five-job example](wait-examples.json), a machine is free at time 8 and step A1 could begin. Another step, D2, is supposed to finish at 9. Wait one tick. If D2 runs long, you can use the free station for C before A. If it ends on schedule, launch A. The chosen order on a normal day is the same for both plans. Starting A at 9 also shifts C3 and E3 one tick later. The deadline remains 37.

With one overrun of 13 on D2, its processing time changes from one to fourteen. Both plans run D2 starting at 8. At time 9 the early plan is already committed to running A on station 3 until 15. The plan with a pause can use station 3 for C at 12 and A at 13. It finishes the work by 37. The timeline shows the exact new order. Regenerate the full start vectors by saving the dashboard result.

| Step | Early start with replanning, longest extension | Pause with replanning, longest extension |
|---|---:|---:|
| D2 | 5 | 13 |
| A1 | 5 | 4 |
| C3 | 5 | 4 |
| E3 | 7 | 6 |

All other tolerances are equal. The gain consists of D2 delays of 6 through 13. The losses are five extra ticks on A1 or C3, and seven on E3. Count each combination of a step and a positive integer delay length once. That produces eight extra recoveries and three losses, a net five. If the lost cases are more costly or likely, the choice can reverse. With a maximum extension of five, early starts already reach the optimum. Comparing one-tick shocks alone also gives a tie. No result here licenses a blanket instruction to pause.

## What was compared

Pick one schedule before anything runs late. At most one step takes longer, with the incident revealed at its nominal finish before other starts that tick. Every previous start is immutable. Work on different stations may overlap. The model excludes multiple overruns, delayed notices, interrupted operations, extra travel, capacity changes and rescheduling costs. A plan can prepare a recovery for the maximum tolerable extension of each step. Each such recovery also handles every shorter extension of that step by leaving its other start times unchanged.

- **Fixed** chooses the best station order. Subsequent starts may move, preserving the order.
- **Early** chooses the best station order, starts steps as early as that order permits, and may change any still available decision after the incident.
- **Flexible** has the same recourse and can delay steps in the original schedule. These methods are nested. The comparison of interest is a strict improvement.
- **Advance knowledge** chooses a separate best schedule for each possible incident. It gives an upper limit to coverage. It cannot be used as a dispatch policy without advance knowledge.

| Problem and extension limit | Feasible orders | Fixed | Early | Flexible | Advance knowledge |
|---|---:|---:|---:|---:|---:|
| [FT06](POSSIBLE.md), finish by 55 | 53 | 68 | 98 | 98 | 122 |
| Selected pilot, finish by 37 | 40 | 81 | 92 | 97 | 104 |
| Same, up to five extra ticks | 40 | 70 | 71 | 71 | 72 |
| Same, one extra tick | 40 | 15 | 15 | 15 | 15 |
| Simplified pilot, finish by 15 | 9 | 23 | 23 | 24 | 29 |
| Random problem 1,952, finish by 30 | 282 | 62 | 71 | 72 | 89 |

FT06 comes from the [earlier scheduling study](POSSIBLE.md), using the six rows from J. E. Beasley's [OR-Library](https://people.brunel.ac.uk/~mastjjb/jeb/orlib/jobshopinfo.html). It was a known benchmark. Three of its 53 station orders reach the best early count. The pilot was found after searching thousands of synthetic examples and inspecting results. We reduced it to a shorter case by changing durations and removing steps. Neither can measure the frequency of gains. No human or AI baseline was sampled in this study.

## The follow-up changed the conclusion

[Plan](WAIT-PLAN.md) · [Recorded hashes](wait-lock.json) · [Primary results](wait-study.json) · [Expanded search](wait-extra.json) · [Second witness](wait-witness.json)

The code and plan were hashed before the transfer runs. Local hashes identify code and inputs. They cannot establish independent provenance. The original limits were 150 orders, 12,000 nodes for finding orders and 18,000 for timing. The second run kept all inputs, scores, objectives and algorithms fixed and revisited every cutoff with 500 orders and 50,000 nodes at each stage. The expanded run is exploratory.

| Development inputs | Attempted | Feasible and scored | Impossible | Cut off | Early beats fixed | Flexible beats early |
|---|---:|---:|---:|---:|---:|---:|
| One tick changes to pilot durations at each minimum finish | 37 | 37 | 0 | 0 | 37 | 31 |
| Same changes at deadline 37 | 37 | 32 | 5 | 0 | 32 | 26 |
| FT06 projections at minimum finish | 90 | 85 | 0 | 5 | 40 | 0 |
| New generated problems at minimum finish | 3,000 | 2,720 | 0 | 280 | 1,425 | 0 |
| Recheck the five incomplete projections | 5 | 5 | 0 | 0 | 5 | 0 |
| Recheck the 280 incomplete generated problems | 280 | 193 | 0 | 87 | 173 | 1 |

For a projection remove one of six jobs and any two of six stations. These examples share most of their structure. Each generated problem gives five jobs a shuffled visit order across four stations and durations of one through nine. The deterministic seed is recorded in [the replay](replay_wait.cjs). The 87 remaining cases are all search cutoffs. The completed fraction is selective. Even within the original 3,000 generated problems, the total number benefiting from waiting is bounded between one and 88 inclusive. These counts cannot estimate the prevalence in factories or in other tasks.

Only the second budget found a strict waiting gain in the generated group. In zero-based row 1951, move B3 from 11 to 12. D3 and D4 also move a tick. A3 can then absorb four extra ticks instead of zero. B3, D3 and D4 each lose one tick. Only one of 282 nominal station orders can reach 72. An independent permutation search confirmed 282 orders at time 30 and none at 29, the 71 and 72 optima, and both sides of the winning tolerance thresholds. This is a rare occurrence in this search. We have no evidence it is a historically new idea or absent from training data.

## Why the calculation works

For each feasible nominal station order the search assigns integer starts to all operations. A recovery order with a longer operation would also be feasible with its normal duration. The original set therefore contains every possible recovery order. Let the event be on operation i at time t, and let L be the vector of latest starts possible in a candidate recovery order with normal durations.

1. A station's started work must be an identical prefix in both orders. In particular the earlier member of any reversed pair cannot already have started.
2. The minimum of each original start and t must fit that step's latest time L. Each earlier start is locked. Starting an unstarted step before t would rewrite history.
3. With those conditions met, retain all locked starts and assign every remaining step its recovery-order latest time. Operation i may extend by as much as L[i] minus its scheduled start. Any longer extension would push a successor chain or the operation itself past the deadline.

The [solver](recovery-search.js) searches intervals of feasible nominal starts. For an optimistic bound, use the latest possible time of each order-breaking start, ignore latest-time conflicts that can still be avoided, and use the earliest possible reveal and largest possible allowance for each incident. Sum these individual upper bounds. If the current schedule already meets the bound, no other timing in this interval can improve it. Otherwise split at a reveal boundary that would keep a repair available. Propagate the minimum forward and the maximum backward and check both partitions. A cutoff returns unknown and suppresses all recommendations. The score only uses verified timing under the supplied numerical contract. The private opinion menu is absent from the solver and export. Changing the objective can change the result. A person could still embed a preferred conclusion in durations or omit a condition.

## Reproduce locally

Use existing Python, Node and, for the browser check, the existing Playwright and Chrome environment. The transfer replays can take several minutes.

```powershell
node --test tests/recovery.cjs
python -B tests/test_wait.py
python -B wait_certificate.py --trace
python -B wait_transfer_check.py
node replay_wait.cjs
node wait_followup.cjs
python -B build_search.py --check
python -B tests/browser_recovery.py
```

The [FT06 checker](overrun_oracle.py) uses independent machine permutations and forward dispatch for every original order's early, late and fixed tolerances. The [pilot certificate](wait_certificate.py) independently enumerates machine chains and implements the interval bound in Python. Both exact optimizers share the same mathematical assumptions. A separate placement test tries every legal integer placement and repair for 64 small inputs without that bound. Dashboard exports include the verified input, per-order scores, chosen starts and individual recovery schedules. They contain no claim that the user's real equipment obeys these assumptions. All work was local. No paid generation, project holdout, training or installed skill changes.
