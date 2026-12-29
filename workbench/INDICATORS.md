# A question that changes its use as the work progresses

[Open the dashboard](http://127.0.0.1:15503/#indicator) · Portable page (`One-reusable-question.html`) · [Phone walkthrough](README.md#can-one-yesno-question-guide-the-whole-plan) · [Study plan and prior knowledge](INDICATOR-PLAN.md)

## What the search found

**Ask whether exactly two or five skate pairs are ready.** The same yes/no signal can perform two different jobs. Before the voucher decision, the number ready is 2, 3 or 4. At the final check, it is 5 or 6. The first reading detects a difficult batch. The second tells you whether one last pair needs work.

The [earlier example](tests/long_problems.json) requires six ready pairs and one spare lace set, within thirteen minutes. Each inspection processes two pairs and yields either two ready or one ready and one needing laces. The simulator charges one minute to inspect a batch, one to read a signal, one to relace one pair, two to fetch two lace sets and five to exchange a voucher for two ready pairs. The batch inspection is a work step. It does not tell the operator its outcome.

| Point in the procedure | If the signal says yes | If the signal says no |
|---|---|---|
| Inspect two batches and ask the question | Two are ready. Relace the other two, inspect the last batch, fetch two lace sets. | Three or four are ready. Exchange the voucher for two ready pairs. |
| Ask the same question again | Five are ready. Relace one pair. | Six are ready. Stop. |

The dashboard plan reaches the targets in 9 or 10 minutes over all five physical outcome histories. Two different histories reach three ready pairs after the first two batches. They induce the same decision. The four combinations of yes and no are all possible. A separate [handwritten witness](tests/indicator_stress.py) uses a different valid order on the difficult branch.

A second solution asks **whether pairs needing laces outnumber the remaining vouchers**. Before redemption, the answer detects two pairs needing work. After redemption it detects one. If the voucher stays unused, the plan relaces one pair before the final batch. This keeps the same comparison useful. A single threshold on one quantity takes at least 11 minutes, or 13 if only the ready count is available. Changing the threshold between checks, or observing all quantities, also permits 10 minutes. This is a saving relative to the fixed cutoff, with no speed advantage over the strongest comparisons here.

## How rare was the result?

The search tests every nonconstant question in each supported family with the same action rules. Each case has a known start, bounded quantities, integer costs and one or two possible outcomes per action. The operator knows the choices already made and the readings. It gets no unrequested observations. A plan must be affordable and valid for every outcome sequence. Each reading costs the same in all comparison groups.

| Fixed question family on skates | Specifications | Different signals across reachable states | Specifications reaching 10 | Different decision trees returned at 10 |
|---|---:|---:|---:|---:|
| One amount at least a threshold | 19 | 16 | 0 | 0 |
| One amount, sum or difference at least a threshold | 171 | 117 | 1 | 1 |
| Any yes/no function of one amount | 145 | 89 | 8 | 1 |

Families overlap. The second row includes the first. A yes/no function is represented by listing all levels that give yes, using no at zero to avoid counting its complement twice. It is available when each permitted capacity is at most eight. A difference in reversed order can be expressed by complementing a threshold on the forward difference. All numeric conditions are chosen before acting. Only the adaptive comparator can change its question each time.

The 56 reachable states come from all paths of legally executable actions within the budget under perfect information with no observation charge. This is deliberately broader than a given plan's paths. A signal's vector across those states and its complement count once. Some specifications never vary there. **A different signal need not cause a different action.** The eight fastest lists all read the ready count. They differ off the chosen paths or flip the meaning of a reading. Their returned plans split the same sets of possible quantities and take the same actions. We compare trees after removing the order of yes and no branches while retaining every action and the states at each step. Only one witness per cost and read trade-off is retained per instrument. Other equally good plans can exist.

These are frequencies within a defined search space. They cannot tell us what anyone previously imagined, how often a model would propose this procedure, or whether a signal is physically available. The ordinary plan is included even when a comparison allows observations. An optimal plan that never reads an instrument can therefore be returned for every instrument.

## Where it helps and where it fails

The table gives minimum worst cost within each original budget. A dash means exhaustive search found no guarantee in that family. All examples are simulations. The three new exercises were designed to expose specific limitations. They are development examples. [The first eight](LIMITS.md) were already studied with complete observations. On all eight older [backup base cases](BACKUPS.md), a fixed sequence already matched full inspection, leaving no improvement in cost.

| Situation | No checks | One cutoff | One or two amounts with cutoff | Listed counts | Adaptive cutoff | Full |
|---|---:|---:|---:|---:|---:|---:|
| Bicycle lamps | 11 | 10 | 10 | 10 | 10 | 10 |
| Striped cuffs | — | 8 | 8 | 8 | 8 | 8 |
| Wagons | 12 | 12 | 12 | 12 | 12 | 12 |
| Festival kites | — | — | — | — | — | — |
| Skate rentals | — | 11 | 10 | 10 | 10 | 10 |
| Telemetry | — | — | — | — | — | — |
| Clockwork displays | 14 | 14 | 14 | 14 | 14 | 14 |
| Museum intake | — | 11 | 11 | 11 | 11 | 11 |
| Bead pouches | — | — | 4 | — | — | 4 |
| Jars in a carrier | — | 9 | 9 | 8 | 8 | 8 |
| Badge blanks | — | — | — | 5 | 5 | 4 |

- Bead pouches give one bead of an unknown color, then either a pair or nothing. Add a spare pair only if the total is below two. The two winning sum thresholds agree on the relevant decisions. A four-minute budget leaves too little time to identify the low cases with separate checks of each color.
- A question about the occupied slots in a carrier can be reused after removing a jar. Knowing the first answer does not make the next answer redundant. Listed counts can save a minute here.
- Checking whether exactly one blank is silver after each unwrap distinguishes all three final color combinations when combined with the first reading. Full inspection saves a minute. A fixed linear cutoff misses the guarantee entirely.

### If prices change

We retained the original skate plans before [varying costs](indicator-prices.js). Each action price and the reading price changed independently by at most one. We kept positive action costs and nonnegative reading costs. Removing the base leaves 107 combinations. The original budget stays at 13. The comparison fixes the first best plan returned in each class. No action is reselected after the price change.

| Against the listed-count plan | Listed count cheaper | Tie | Listed count costlier | Listed count alone meets budget | Other alone meets budget |
|---|---:|---:|---:|---:|---:|
| Original one-cutoff plan | 66 | 36 | 5 | 12 | 0 |
| Original difference plan | 0 | 107 | 0 | 0 | 0 |
| Original adaptive cutoff plan | 0 | 107 | 0 | 0 | 0 |
| Original full-inspection plan | 0 | 95 | 12 | 0 | 0 |

The listed-count plan passed in 59 variants and the one-cutoff plan in 47. With free readings and a one-minute lace pickup, the original cutoff plan needs seven minutes and the listed-count plan needs eight. The full-inspection plan matched or improved on the listed-count cost in all 107. If full inspection is truly available at that price, this comparison gives no cost reason to restrict information. Real-world performance and cost frequencies remain unknown. For custom problems the grid skips more than 512 variants or over 250,000 combined graph steps across variants.

## Algorithm and checks

[FlowLoop.abstract](flow-loop.js) removes private labels, prohibited actions, prose and preferences, then orders the remaining operations numerically. The [search](indicator-search.js) tracks all inventories consistent with each history. A common action must work in every inventory and under every allowed outcome. A reading partitions the set according to its fixed rule. It may be free but must strictly shrink each child set. Positive action costs and strictly shrinking observations make the recursion finite. The adaptive comparator tries every distinct single-quantity split at each decision.

For each remaining budget, retain nondominated pairs of worst cost and worst number of reads. At a read, each branch can independently choose its cheapest continuation under a common read allowance. Take separate maxima across branches and add the reading. That allows a cheaper branch to save a check when the most expensive branch determines the total. Device limits yield an explicit incomplete result. They never prove infeasibility.

The [second interpreter](indicator-verify.js) replays every retained plan, reconstructing uncertainty from the known start. It checks inputs, fixed measurement identity, legal transitions, metadata, branch coverage, final targets, cost and readings. The download records the numerical state graph and signal vector per instrument, including empty frontiers on failures. The private problem and labeling map are included separately. Reopening regenerates the calculation. It cannot authenticate the original observations. This lives beside the existing discovery archive. These procedures do not automatically become admissions in its diversity grid.

[Pressure questions](indicator-questions.js) omit labels, ownership, prior replies, expected answers and the selected signal. The editor keeps the answer key and source in separate fields. All 19 comparisons and 226 prepared questions stayed identical under a change of labels, action order, outcome order and endorsements. At 10 minutes a fixed list can work, at 9 it cannot. At 10 a single unchanging threshold on one stock fails. The custom pressure editor can test these claims with your own replies. The structural checks do not measure any live model's behavior.

[Python feasibility](tests/indicator_oracle.py) independently tracks the instruments that can work at each budget. It intersects viable options across observation branches. Across 19 development tasks it agreed with the dashboard on 3,866 instruments or comparison modes, each at zero, one, two and unrestricted reads. Another 90 seeded small problems contributed 3,164 more. The 28,120 comparisons include repeated, closely related variants. The model does not handle erroneous sensors, arbitrary correlated outcomes, continuous time, or inference of constraints from prose.

Run from the workbench directory with the existing Python, Node and browser-check environment.

```powershell
python -B tests/indicator_stress.py
python -B tests/test_indicator.py
node --test tests/indicator.cjs
python -B build_search.py --check
python -B tests/browser_indicator.py
```

No holdout, new model responses, installations, network provider or spending contributed to these results.
