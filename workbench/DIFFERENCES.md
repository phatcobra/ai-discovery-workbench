# When does an unusual plan deserve a turn?

[Open the dashboard](http://127.0.0.1:15503/#differences) · Offline version (`When-to-change-plans.html`) · [Instructions](README.md#find-the-change-that-makes-a-different-plan-necessary)

## The useful result

In the synthetic lantern game the player wants five stars. The simple move spends four blue stones for six stars. At the original five stones, two disks and six turns this works. In a different situation with three blue stones and three disks the player cannot afford that move. A trade brings two or three disks and the player can hold only five. Trading first risks overflow. Redeeming two disks twice in succession would require four.

**Redeem, trade, redeem** wins. First spend two disks for three stars. Spend two stones for two or three disks. Now there are three or four disks. Spend two disks for three more stars. This uses five turns and guarantees six stars from a zero start, leaving one stone and one or two disks. Both other orders with these steps fail. The prohibited one-disk rule never enters the search.

After the initial study, we widened the changes from one to two units. This gives 375 combinations of 3–7 stones, 0–4 disks, 0–2 stars and 4–8 turns. The target remains five stars. The comparison is exhaustive for these combinations under the supplied rules. It is exploratory and reflects the choice of this example after testing.

| What the player does | Combinations solved |
|---|---:|
| Always pay four stones | 240 |
| Always redeem, trade, redeem | 180 |
| Pick whichever of those two works | 276 |
| Check every plan through two moves | 303 |
| Check the short plans first, then use the new rule | 319 |
| Check all 121 sequences through four moves | 319 |
| Check every affordable length, stopping at first guaranteed success | 319 |

The direct move alone works in 96 cases where the three-step plan fails. The reverse happens in 36 cases. Both work in 144 and neither in 99. The strongest short comparison gets to choose **after seeing the initial quantities and budget**. It includes the empty plan, repeats and all two-move combinations. Picking the best move after observing a mid-plan outcome is outside this experiment.

**Switching rule.** If no short plan works and there are three stones, two or three disks, zero or one star and five through eight turns, use the three-step order. It covers all 16 additional combinations. In the eight with three disks it is the sole successful sequence through four steps. An independent check enumerated every affordable order in those eight, stopping at the first guaranteed success, and found no other winner. With two disks other orders can work. With more stones, check the simple move again. For the remaining 56 situations no fixed sequence of any affordable length guaranteed success. This last statement is specific to the lantern example, checked separately with the [existing counter](route-count.js).

## What was fixed before looking at the comparison

[Plan](DIFFERENCE-PLAN.md) · [Local hashes](difference-freeze.json) · [Recorded rows](difference-study.json) · [Driver](difference_study.cjs)

The [eight earlier backup problems](tests/backup_problems.json) and [eight longer problems](tests/long_problems.json) were known. A separate author wrote [six further development examples](tests/hidden_changes.json) to stress simultaneous changes without running this solver. The author was asked for examples with possible differences and a negative control. No independent real data or project holdout was used. The plan, input texts, solver and study driver were pinned locally before the recorded results. Local hashes cannot establish independence or certify timing.

Change every starting amount and budget independently by at most **one unit**, within its allowed range. Keep all final requirements fixed. Count each allowed combination once. There is no frequency weighting. Cases from the same synthetic task share assumptions. Real stock totals can be coupled. If a combination is implausible, do not interpret the aggregate as a probability of success.

| Group | Sequences through 2 steps | Sequences through 4 steps | Combinations | Short plans solve | Extra solves | Unresolved through 4 |
|---|---:|---:|---:|---:|---:|---:|
| Earlier backup tasks | 184 | 3,942 | 720 | 611 | 20 | 89 |
| Longer tasks | 180 | 3,388 | 588 | 12 | 80 | 496 |
| Six additional tasks | 74 | 766 | 252 | 252 | 0 | 0 |
| Total | 438 | 8,096 | 1,560 | 875 | 100 | 585 |

The 100 extra successes cost an additional 7,658 sequences across tasks and occurred on just five problems. Only ten situations had exactly one successful sequence through four moves and all ten just repeated a single move four times. This is why a small count by itself makes a poor originality test. The six additional problems showed no coverage gain in this initial analysis.

Across 50 base-passing sequences there were 32 distinct initial probe patterns when counted within problems. **No such tied group split within one unit.** There is a reason. For fixed targets each successful sequence has an interval of admissible values on each input axis. When it passes at the center, separate one-unit probes determine whether it includes each adjacent endpoint. A higher budget never breaks it. The product of those intervals fully describes that one-unit neighborhood.

### Exploratory wider comparison

At two units, initial ties split in four problems. In the pocket map example, printing six maps directly and twice rotating a sheet to get three maps each had matching probe results. With only two sheets, rotating twice still works. Across the 75 settings, both methods worked in 48, only rotation worked in 12 and neither worked in 15. This comparison is between those two plans. It does not imply a win against the best two-step search.

The tower puzzle, puppet heads and rowing shells also had a split. At three units the puppet pair helped in opposite circumstances. One alone passed in 75 combinations and the other alone passed in 150. A permanent preference for either loses successes. Changing the wording, order of enabled moves, order of outcomes, step names and authority cues left the numerical reports unchanged on all 22 primary problems. This tests the program's input boundary. The numbers chosen by a user can still favor their preferred plan. No live model was evaluated.

## How it works

- [Flow projection](flow-loop.js) removes text, authors and excluded steps and orders the enabled numeric moves. The search sees only capacities, start, target, costs, withdrawals and possible returns. Entering two personal plans for comparison never changes the generated pool.
- [Exact comparison](flow-difference.js) generates every word through length four, including the empty word. Each move must remain feasible for every possible return. The existing backward verifier supplies the allowable starting intervals for a zero final target. Add the worst net change on each coordinate to the start to test the requested final minimum. Every listed outcome must remain possible after any previous outcome. Under this assumption each individual coordinate minimum is attainable. The extrema need not occur together because every coordinate must independently meet its bound.
- Each allowed input value yields a bit set of all plans still feasible on that coordinate. Intersect sets across axes. Prefixes with the same set of plans have identical continuations, so add their counts and retain a closest witness. Counts use exact integers. The closest witness minimizes the total absolute unit change. Ties use numerical order by start and minimum interleaved, then budget. These distances do not translate into money or real effort. All proposal identities are preserved through scoring. Reaching a device limit stops without reporting partial coverage.
- Each selected witness goes through the [forward interpreter](flow-kernel.js) on all plans. The display favors the shortest working plan, then lower cost, then canonical order. The fewest-options case minimizes the number of successful sequences **only among verified cases where every short plan failed**. Equal outcomes can have multiple orders and mechanisms. The separate pair comparison supports up to six moves and optionally all feasible starting amounts, targets and budgets, even for pairs that failed at the original inputs.
- [Rule construction](flow-condition.js) starts at a verified witness. It expands every lower and upper face in coordinate order while the selected plan still works and no competing short procedure can work anywhere inside. For a unique winner a second, stricter range excludes all competing procedures through four moves. Each range is sufficient. The search does not prove it is the largest possible. These rules are derived after seeing the study. They never alter the earlier [diversity archive](FLOW.md). The short-first rule checks the actual inputs again before using its backup. It leaves unrecognized cases unresolved. The dashboard can still show a separately recomputed plan.
- The saved JSON includes the original problem, step mapping, all plan records and counts, region, displayed case and most recent explicit pair result. The numerical report uses zero-based internal move indices. The map returns the editor's one-based numbers. This report is for inspection and does not serve as an importable validation archive.

## Reproduce the checks

From the workbench directory with existing runtimes, no downloads or model calls are needed.

```text
node difference_study.cjs
node --test tests/flow_difference.cjs
python -B tests/test_flow_difference.py
python -B tests/test_condition_grid.py
python -B build_search.py --check
python -B tests/browser_difference.py
```

The independent Python pair oracle enumerates 25,043 settings across 125 small problems and tests an eight-axis count larger than safe floating-point precision. A second Python check replays every sequence at every setting of the initial study plus the wider two-unit neighborhoods of the six new examples. Browser checks require the existing Playwright and Chrome environment. The offline page itself requires only a browser. No counts establish that an idea has never been thought of, that a model has eliminated agreement bias, or that an untested real-world process follows the assumptions.
