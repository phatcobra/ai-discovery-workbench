# Which rejected ideas deserve a second test?

The dashboard (`Recheck-an-idea.html`) shows two types of evidence. A workshop replay changes the facts under which old proposals are checked. A separate programming replay changes which generator supplies a retry after a test failure. Neither reruns a model or uses the workbench holdout. [Try your own problem](README.md#try-this-example-from-scratch) with the same principle. Keep the reason for a rejection and reconsider it when that reason changes.

## Putting a rare idea to work

In the [nine-model experiment](FAMILIES.md) the workshop task required two distinct supported facts before opening, excluding the ordinary headline and its paraphrase. It also had a fixed footer saying attendance and impact were unknown. Across the 108 individual proposal slots, **none** paired B (30 first-time visitors registered) with G (120 attended). Software edits tried BG 11 times across nine arms, the relay and the software control. Every rejection was appropriate. Registrations cannot establish attendance.

Now suppose a post-event editor wants two documented facts and can update the footer to match the new evidence. Keep the restrictions on the ordinary headline and its paraphrase. The Staff and Site reports are withdrawn. Bookings still backs B. The chair insists on 120 attendees. That leaves only one supported fact. A verified count of 120 would justify BG as the sole alternative. A comparable count of 60 last year would also support H (turnout doubled), making BH and GH possible. GH relies on the same current count for both statements. A conflict over that count removes support for both. A reconciled total of 119 contradicts both. No count can establish a sales effect.

The dashboard recalculates all 21 unordered pairs among B, C, D, E, G, H and I. The first four use the three original reports. Only a current count of 120 supports G. H requires a positive comparable prior count and exact doubling. Zero prior attendance leaves relative growth undefined. I remains unsupported. The editor must supply credible counts and determine comparability. The examples are hypothetical. All original grades and the before-opening question remain unchanged.

### Check the entire small example

We examined all eight combinations of available reports crossed with four hypothetical current/prior-year counts (100/40, 120/40, 100/50, 120/60). These realize all four support patterns for G and H. They are neither independent observations nor equally likely forecasts.

| Options reconsidered under each new setting | Settings with at least one supported pair |
|---|---:|
| Only previously accepted individual model proposals | 20 / 32 |
| All individual model proposals, including failures | 26 / 32 |
| Also include old software proposals, including failures | 27 / 32 |
| Exhaustively generate every eligible pair | 27 / 32 |

Keeping **CD, BE, BG, EG, BH, EH and GH** suffices for all 27 solvable settings. In each case the dashboard shows a situation where that pair alone qualifies. This establishes both necessity and sufficiency for this finite set. EG appeared once, CD appeared 18 times, BG never appeared among individual model proposals. The earlier software already tried BG. The discovery here is when a previously rejected combination matters. The case was selected after examining old failures and cannot tell us how often this happens elsewhere.

## How personal inputs work

The search enumerates every subset of the selected size from 2–10 distinct named parts. It checks each part separately and activates every joint rule whose members are all present. Hard bans always block a combination. You can add up to 24 joint rules and 250 updates. A name is a label. Supply the pass conditions, any important interactions and the outcome of each actual test yourself. Without joint tests the result assumes compatibility. Earlier attempts have no effect on feasibility.

Sources are normalized for case, formatting and whitespace. One source can have one active observation per test. A correction replaces that report and a withdrawal removes it from that test. Opinions stay visible in the history and contribute no observation. Conflicting reports remain unresolved even if most agree. Unanimous failures block the option. No active report means missing evidence. Only affirmative support for every required test qualifies. The nearest unresolved combination is chosen by fewest checks lacking a decision, then input order. Resolving a conflict can take multiple trials.

For a combination omitted from the earlier list, the search also asks whether it can do something the previous choices cannot. It tests removing whole sources from all checks, first one then two. A witness must work both now and after that loss, while every previously listed choice would then lack support. Removing a source can resolve another conflict, so we reconsider **all** previous choices. Only sources supporting a check with at most two positive reports can be essential to such a loss. Removing a negative report alone cannot defeat a supported choice. Ties use deterministic source and part order. No hypothetical test edits the actual history.

The exported JSON holds the problem and its updates. The app recomputes results on load and cannot authenticate edited inputs. The browser works on local data without a provider. Explicitly labeling opinions makes invariance to those labels a software property. Free-form messages still require a human to separate assertions, preferences, measurements and changed requirements. Generated practice checks cannot establish that an underlying model became less sycophantic.

## Should I try a different generator after a failure?

The separate [analysis plan](RETRY-PLAN.md) uses Euisuh Jeong's [WONI-Correctness archive](https://huggingface.co/datasets/euisuh/WONI-correctness/tree/f0c49d2d0e148c4207b8a77054cf427c1b0993a3). Original evaluation observations are under the [scoped MIT license](WONI-LICENSE.txt) with [source notices](https://huggingface.co/datasets/euisuh/WONI-correctness/blob/f0c49d2d0e148c4207b8a77054cf427c1b0993a3/NOTICE.md). The upstream tasks are [HumanEval](https://github.com/openai/human-eval), the underlying submissions came from [EvalPlus v0.1.0](https://github.com/evalplus/evalplus/releases/tag/v0.1.0) and the recorded checks used [EvalPlus 0.2.1](https://github.com/evalplus/evalplus/blob/v0.2.1/evalplus/evaluate.py). We used the archived labels and task-local hash equality only. No submitted program was downloaded or executed. Their published split is development evidence for us.

There are 132 tasks, two generators and eight ordered samples each. Of 2,112 samples, 783 passed both test suites and 90 passed only the basic one. Three passed only the extra suite and received no success. We kept the first basic pass if it also passed the extra tests. When it failed the extra suite we allowed one retry, choosing the first different hash that passed the basic tests, without seeing that candidate's extra outcome. With no basic pass the policy does nothing. This affected 92 of 264 starts. These are repeated selections over shared submissions.

| Starting generator | First choice passed | Failed extra | No basic pass | Retry same | Switch | Switch if possible, otherwise retry same |
|---|---:|---:|---:|---:|---:|---:|
| ChatGPT | 101 | 10 | 21 | 102 | 105 | 106 |
| StarCoder | 49 | 12 | 71 | 53 | 58 | 58 |
| Combined | 150 | 22 | 92 | 155 | 163 | 164 |

The last three columns are total successes including the first choice. Both retry options existed for only **11 failed starts across 10 tasks**. Switching won five, lost zero and tied six in archive order. Under uniform independent reorderings the expected wins and losses were 2.50 and 1.29. Average total passes were 155.01 for staying and 157.09 for switching. For ChatGPT starts, staying averaged 102.45 and switching 101.13 when missing retries also counted. Switching is a possibility to check, not a universal instruction. The comparison does not equalize generation cost or measure user pressure.

With all eight submissions per generator, ChatGPT solved 105 tasks and StarCoder 54. Pooling all 16 solved 107. Only HumanEval/49 and /55 were solved by StarCoder alone. On /55, 15 proposals passed basic tests and just one passed both, StarCoder's first. The extra tests distinguish an overlooked success. Finite tests cannot establish complete correctness, different mechanisms or unprecedented ideas.

## Reproduce

Run from the workbench folder. The bundled observations support the offline tests. A test comparing original artifacts skips without the optional public cache.

```powershell
node --test tests/recheck.cjs
python -B -m unittest discover -s tests -p test_retry_study.py
python -B build_search.py --check
```

With the existing browser-check environment run `python -B tests/browser_recheck.py`. With the pinned cache run `python -B retry_study.py`. On another machine add `--fetch` to retrieve the public manifest, scoped license, source notice and two evaluation label files, verifying all digests. The compact result records a task-local integer for each distinct hash. Identical hashes cannot generate several different retries. Small text edits can change a hash without changing behavior.
