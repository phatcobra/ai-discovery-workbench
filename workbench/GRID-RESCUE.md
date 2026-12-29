# What all seven missed

[Open the dashboard](https://phatcobra.github.io/ai-discovery-workbench/#rescuegrid) · [Frozen plan](GRID-RESCUE-PLAN.md) · [Test results](grid-rescue-v1/result.json)

**Keep the warnings off.** The primary rule caught three errors that all seven conventional methods made, then spoiled seven correct choices. Across 334 fresh dates, average intensity increased by 0.017 gCO₂/kWh compared with the same schedule without the warning. The best conventional method finished ahead of every new schedule.

In the demo, select a rule and choose **Caught by this rule**, **False alarms** or **2025 · Original misses**. The comparison and daily decisions are available under **How we checked the result**.

## Why the original 17 failed

We replayed a flexible three-hour job in Great Britain, with a choice of 02:00 or 12:00 UTC. In [the original study](GRID-CHOICE.md), the seven controls agreed on 118 days in 2025. They were right on 101. The fixed rule always favored noon, so every unanimous vote was for noon.

On all 17 misses, noon had been cleaner on the preceding day and the same weekday a week earlier. The 7-day and 28-day averages favored it too. The seasonal and regression forecasts agreed. Counting votes overstated the amount of independent evidence. Compared with each slot’s preceding seven-day mean, noon was dirtier on 14 dates and overnight was cleaner on 11. Eight had both shifts.

We examined [NESO national generation shares and estimated carbon intensity](https://www.carbonintensity.org.uk/) after the fact. Changes below are average differences in percentage points from overnight to noon.

| Unanimous votes | Dates with both fuel windows | Wind | Solar | Gas |
|---|---:|---:|---:|---:|
| 2025 wrong | 16 of 17 | −17.7 | +20.5 | +1.4 |
| 2025 correct | 101 of 101 | −5.5 | +27.9 | −13.1 |
| 2026 wrong | 11 of 11 | −25.4 | +22.5 | +4.9 |
| 2026 correct | 134 of 134 | −6.6 | +29.0 | −14.9 |

The usual midday drop in the gas share disappeared on average when all seven missed. August 11, 2025 lacked complete overnight fuel readings and still counts in the intensity test. A fall in the wind share also occurred on 106 of the 134 fresh correct days. These are associations. Shares alone cannot establish how much generation changed or what caused it. Same-day fuel changes were never supplied to a warning.

## What the loop tested

We reused the original 2023 training, used the 65 unanimous dates in 2024 for learning patterns and treated 2025 as development data. The [runner](grid-rescue.cjs) recorded all 216 parameter combinations, with 131 distinct 2025 schedules before adding the combined rule. We selected the largest net improvement per family. The [search archive](grid-rescue-v1/search.json) records parameters, actions and errors. The [freeze receipt](grid-rescue-v1/freeze.json) pinned code and data before acquiring January through November 2026. Only the fuel rule was the primary test. The other four are exploratory.

Every strategy follows C009 when the seven split. On a unanimous vote it follows noon unless a warning says to use 02:00. The matched comparison turns the warning off. We use prior readings through midnight, with a two-hour gap before the decision. Slots are six half-hours and work uses constant power.

| Frozen rule | Original catches / false alarms | Fresh catches / false alarms | Mean benefit vs off | 95% paired interval |
|---|---:|---:|---:|---:|
| H106 · Fuel mix | 3 / 3 | 3 / 7 | −0.017 | −0.563 to +0.540 |
| A068 · Similar days | 3 / 2 | 2 / 4 | +0.090 | −0.322 to +0.588 |
| T211 · Decision trees | 1 / 2 | 0 / 0 | 0.000 | 0 to 0 |
| D006 · Evening trend | 2 / 5 | 1 / 2 | +0.003 | −0.338 to +0.398 |
| E217 · Either H106 or A068 | 5 / 4 | 4 / 11 | −0.059 | −0.705 to +0.619 |

Benefit is the reduction in average intensity across all 334 dates in gCO₂/kWh. The controls agreed on 145 dates, 11 of which were wrong. No dates were excluded. There was no tie on a unanimous date. No rule retained a positive benefit after subtracting its biggest catch. All paired intervals included zero. No strategy met the [separate reliability, deployment or novelty requirements](GRID-RESCUE-PLAN.md). The combined rule includes overlapping catches.

- **H106** requires at least 25% wind and at most 20% gas during 22:00–00:00 and at most 18% solar during the previous 12:00–15:00. It caught April 10, September 11 and September 13. On April 10 overnight averaged 48.33 against 92.67 at noon. On April 18 the same warning chose 88.17 instead of 51.50.
- **A068** compares five prior fuel features with six similar 2024 dates and requires more than 8 gCO₂/kWh predicted advantage. Its small net benefit disappears without August 29.
- **T211** uses the [fast verifier](rule-fast.js) to fit three groups of tied decision trees to earlier solar, gas and evening trends. It never triggered in the new period.
- **D006** compares a damped late trend with a blend of the last noon and seven prior noons. **E217** acts if either fuel or similar days warns.

The original C009 averaged 94.509, the matched warnings-off comparison 94.329, fuel 94.346, similar days 94.239 and linear forecast 94.214. Simply following unanimity on days when C009 dissented already changed the result. The matched comparison isolates the warning itself.

## Audit and replay

The [data loader](grid_rescue_data.py) retained URLs, raw-response hashes and UTC timestamps for the [official endpoints](https://api.carbonintensity.org.uk/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We aligned national estimates by half-hour, extracted selected fuel percentages and calculated slot means. The lock is local. The period was unseen in this study and is now spent. Original issue times and revisions are unknown. This is a historical replay, with no measured emissions savings or live workload.

Run offline from the workbench directory:

```powershell
node grid-rescue.cjs replay
node --test tests/grid-rescue.test.cjs tests/grid-choice.test.cjs
python -B tests/check_grid_rescue.py
python -B build_search.py --check
python -B tests/browser_grid_rescue.py
```

Python independently reconstructs the calendar, controls, C009 decisions and settlement of all five reported action streams. The Node tests also rebuild the primary actions from integer tenths of fuel shares, test timing and missing data, and reproduce the whole archive and test. No model or cloud compute job was needed.
