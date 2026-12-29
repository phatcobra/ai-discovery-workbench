# Can the new rule find a cleaner time to compute?

[Open the dashboard](https://phatcobra.github.io/ai-discovery-workbench/#grid) · [Frozen plan](GRID-PLAN.md) · [All 365 decisions](grid-choice-v1/result.json)

**Keep the 28-day rule in this comparison.** We asked whether to run a flexible three-hour job in Great Britain at 02:00 or 12:00 UTC. The challenger had the lowest average grid intensity in the replay. Its lead over the strongest conventional result was just 0.106%, below our 1% requirement. It missed all 17 days when the seven conventional methods were wrong together. It alone was wrong on September 24 and 30.

In the demo, under **Inspect a decision**, the first filter shows all 17 shared misses. Choose **Only the new rule missed** to inspect the other two. Switch the comparison method above the dates to see what each did. **How the search worked** includes a JSON download with all dates, votes and choices.

## What happened in 2025

The same constant-power job uses the same energy in either slot. Each score is the average of the six half-hour readings in the chosen slot, averaged equally over all 365 days. Lower is better. A correct choice picks the lower reading of the two slots. The objective counts the size of mistakes, so the highest number of correct choices need not give the lowest mean.

| Schedule | Mean gCO₂/kWh | Correct days | New rule won / lost / tied |
|---|---:|---:|---:|
| C009, the new rule | 100.30 | 287 | — |
| Linear forecast | 100.41 | 285 | 14 / 12 / 339 |
| 7-day average | 101.10 | 289 | 25 / 27 / 313 |
| Seasonal month | 101.20 | 285 | 21 / 19 / 325 |
| 28-day average | 101.42 | 284 | 30 / 27 / 308 |
| Yesterday | 104.67 | 263 | 56 / 32 / 277 |
| Last week | 105.67 | 249 | 65 / 27 / 273 |
| Best fixed slot from training, noon | 114.57 | 209 | 129 / 51 / 185 |

Always choosing 02:00 would give 116.64. Picking with perfect hindsight gives 95.75. No slots tied on intensity. The 339 ties against the linear forecast are identical decisions, including 57 days when the challenger deferred to that forecast.

- **A win against one method.** On March 4, C009 picked noon at 59.83. The linear forecast picked 02:00 at 159.00. Other conventional methods also picked noon.
- **A shared miss.** On April 15, every schedule picked noon at 192.67. The earlier slot averaged 129.33. Ten groups voted for noon and two voted for 02:00.
- **A loss against every method.** On September 24, C009 chose 02:00 at 172.33. All seven controls chose noon at 134.67.

## Why it failed the decision test

The conventional winner selected on 2024 was the 28-day average. Against that fixed comparator, the challenger lowered mean intensity by 1.10% in 2025. It won only Q1 and Q4, short of the three quarters required. The paired 95% interval for improvement was −0.57 to +2.99 gCO₂/kWh, including zero. We sampled 4,000 sets of circular seven-day blocks on the 365-day calendar, with seed 372991. The interval describes sensitivity within this year against the preselected rule. It does not cover the comparison with the best 2025 control chosen in hindsight.

The separate requirement of a 1% lead over **every** conventional method failed against the linear forecast. The 240-day minimum passed. For behavioral novelty, the daily error was the chosen intensity minus the lower of the two slots. The largest absolute correlation of those errors with a control was 0.744, against the linear forecast. The limit was 0.20. A distinct schedule did not qualify as an independent discovery.

## How it ran

1. **Fit on the past.** November and December 2022 supplied warmup. We examined 2023, chose the features and controls, then [froze the code and 100 candidates](grid-choice-v1/contract.json). The [runner](grid-choice.cjs) generated 25 triples of numeric signals, each tested with two split budgets and two ways to compare signals. The [fast verifier](rule-fast.js) received anonymous choices and numeric inputs. Its 12 interleaved groups of 30 training days each retained tied optimal trees. A group could abstain.
2. **Select once.** All 100 candidates were scored on the same 364 eligible 2024 dates before comparing their decisions. The [archive](grid-choice-v1/archive.json) contains 100 distinct schedules, daily errors and control results. We [locked C009 and the 28-day comparator](grid-choice-v1/selection.json) before acquiring the 2025 study file. C009 averaged 100.78 against 101.48 in selection.
3. **Confirm once.** Only C009 and the seven fixed controls advanced. C009 uses season and the previous day's 22:00–00:00 intensity relative to both previous slots. Each group can use up to two threshold decisions. Fewer than three decisive votes or less than two-thirds agreement triggers the linear forecast. The latter is a ridge regression on prior readings, recent differences, seasonal terms and weekend status. The decision at 02:00 uses no reading ending after midnight. Prior observations update day by day. Fitted parameters stay fixed.
4. **Audit.** The [independent Python check](tests/check_grid_choice.py) rebuilt eligibility and scored the recorded choices from the original half-hours. It agreed on the 365 dates, means, counts and unique wins and losses. The Node replay also reproduced the full selection archive and the finalist's results.

### Evidence and limits

[National Energy System Operator Carbon Intensity API](https://www.carbonintensity.org.uk/), [national intensity endpoint](https://api.carbonintensity.org.uk/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We extracted the national `actual` estimates, arranged them by UTC start and computed slot means. The [importer](grid_data.py) saves request URLs, retrieval times and response hashes. The API can return a boundary interval beyond a requested range. Each stored split keeps only half-hours starting within its own dates. Insufficient history or incomplete target slots excluded 5 days in 2023, 2 in 2024 and none in 2025. See the [eligibility rules](GRID-PLAN.md).

This is a new application for this workbench using existing historical observations. The locks are local receipts, without third-party attestation. Public estimates may be revised and original publication times are unknown. No job was dispatched. This measures average generation intensity for two slots. It cannot establish actual emissions avoided, beat a live utility forecast by implication, or establish future performance. The 2025 results have now been seen. Any changed rule needs a new period for confirmation.

### Reproduce offline

From `workbench` using existing Node and Python runtimes, with Playwright and Chrome available for the last line:

```powershell
node --test tests/grid-choice.test.cjs
node grid-choice.cjs recheck
python -B tests/check_grid_choice.py
python -B build_search.py --check
python -B tests/browser_grid_choice.py
```

Use `node grid-choice.cjs replay` for a quick finalist-only check. The build verifies the pinned result and its chain of inputs. The dashboard displays that recorded study. Replaying it needs no new downloads, model calls, cloud spending or private evaluation data.
