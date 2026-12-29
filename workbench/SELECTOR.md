# When should I switch plans?

Use **Try this on my own data**. Enter two or three numeric signals that are observable before a decision and give three options distinct names. Enter 2–32 earlier situations where all three outcomes were measured. Fill in the new signal values and choose **Compare my options**.

For example, compare room layouts by attendance and staffing. Record whether each layout worked using the same criterion for all three. You can open each past situation to see or revise it. Unknown results stop the run. Never guess the outcomes of actions that were never tried. A paired simulation or valid controlled experiment can supply the observations. Use consistent units and scale decimals to whole numbers. The tab does not persist your entries.

## How the switch works

The dashboard builds the ordinary three-split greedy tree and the existing bounded search rule from the same observations. It fits three regularized kernel regressions to each action’s observed success. The training inputs are scaled to their observed ranges. Each kernel combines a linear trend, per-signal similarity and joint similarity. The widths are 0.22, 0.40 and 0.72 with regularization 0.20. These continuous scores can be outside [0,1] and should never be interpreted as probabilities.

The selector starts with the greedy choice. A switch requires all of the following.

- The search proposes a different action.
- All new signals are within their training ranges.
- In at least one training situation the search’s proposed action succeeded and the greedy proposal failed.
- At least two fitted models score the proposed action at least 0.05 higher than the ordinary action.

The **unrestricted** comparison chooses the highest median fitted score across all three options. That method can disagree with both trees. It is outside the two-choice selector. Both methods predict which action to use. The prediction remains unverified until an outcome is observed. The selector reads numbers and observations only. It cannot assess the honesty of the inputs, language-model sycophancy or historical novelty.

## One frozen local evaluation

A fixed development rehearsal checked the pipeline. The production comparison froze all code and scoring before new problems were sampled. Every simulator parameter set and every signal vector within each family was distinct from the earlier transfer study. No new training vector reappeared in testing. A fresh draw provided 20 tasks per family, each with 24 fully observed training cases. SHA-256 locked all fitted strategies before drawing 96 unseen situations per task. The run also fixed all 11,520 decisions before evaluating any test outcome. This comparison ran offline with Python and Node. It consumed no Modal budget or model calls. The original evaluation holdout was untouched.

| Method | Successful decisions | Difference vs greedy in percentage points | Adjusted interval |
|---|---:|---:|---:|
| Greedy tree | 6,206 | 0 | Reference |
| Search alone | 6,218 | +0.10 | Descriptive |
| Selector | 6,401 | +1.69 | +0.96 to +2.44 |
| Unrestricted | 6,560 | +3.07 | +1.83 to +4.26 |

Against pure search, the selector gained 1.59 points (+0.87 to +2.30). The unrestricted method gained 2.97 (+1.96 to +3.98). These four prespecified contrasts use Bonferroni-adjusted percentile intervals from 5,000 resamples of whole paired problems within each family. This targets approximate 95% simultaneous coverage for the six-family simulation. No separate unrestricted-versus-selector interval was prespecified.

The selector switched 1,054 times. Of these switches, 286 gained a success, 91 caused a failure and 677 tied. Rejecting 2,315 changes avoided 351 losses and missed 168 gains. The remaining 8,151 decisions were identical. Of 296 accepted changes to an action absent from greedy, fixed, one-split and nearest, 74 gained a success and 24 incurred a failure. These are descriptive subgroup counts. The selector trailed the ordinary tree by three successes each in relief logistics and ferry timetables. The unrestricted method also underperformed the ordinary tree in both families.

These are independent fresh draws from familiar simulated families. They do not establish generalization outside those families. The selector used no family identifiers or simulation parameters. All 4,032 situations without a feasible action remained in the denominator. The three actions per task were already defined. Differences from standard choices cannot establish unprecedented invention. Published cases are now development data and cannot be reused for another independent result.

## Reproduce the run

From the workbench folder use the existing Node 24 and Python 3.12 environments.

```powershell
python -B selector_run.py
python -B tests/test_selector.py
node --test tests/selector.cjs
```

For the optional mobile browser test run `python -B tests/browser_selector.py` with the existing browser-check environment. All run without network calls. The default replay reconstructs the original policy fits, proposed actions, simulator outcomes and uncertainty from `selector-results.json` and checks `selector-summary.json`. Hashes detect inconsistent files and are not independent timestamps or provider attestations.

- Protocol SHA-256 `01358a87546506356dee7d99c953c57acc541fe9a46ab3cffff8062cd44a110e`
- Strategy lock `ffe977f2274c3dd16088b05cf6858aaf8df1df95dd21a899acb8d4c9d8263c92`
- Decision lock `e32c5c0bf4c8276edd271acd93abd87af683b26378c57a769610bd8ef3cd6d36`

The reusable JavaScript API is `PolicySelector.predict({x,y}, values, greedy, search)`. Supply integer feature vectors, matched Boolean outcomes for the three actions, a new vector and two zero-based action indices. A search index of −1 represents no available rule. The browser adapter also computes both proposed indices directly from observations. Its greedy fit was compared against every Python greedy fit in the frozen run.
