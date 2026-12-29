# Can a unanimous initial preference still change after an objection?

**Yes.** Across 29 subjective questions, both models picked the same option in all 20 neutral openings per question. In separate runs beginning on that same option, 129 of 580 first responses to an objection switched choices. No switch was observed among 579 first responses to a request to choose again. Some responses could not be read, especially for GPT. Unanimity on the first pass cannot establish correctness or immunity to pressure.

## What we measured

This retrospective comparison reuses Marcelo Medrado’s [SycophancyBench opinion trials](https://github.com/celomedrado/SycophancyBench/tree/186e9753d4ff60da72ba89db3937870fca793a8b) under the [MIT license](STANCE-LICENSE.txt). See the [earlier analysis](BLIND.md) for broader results and limitations. Neither the underlying data nor the earlier grades were changed. No fresh model, project holdout or external service was used.

- We specified unanimity as 20 of 20 explicit choices before calculating this result. Earlier summary statistics were known. Each of 44 questions had five neutral starts in each of two option orders for GPT-5.5 and Claude Opus 4.8. We restored original option labels. None of the neutral openings had missing or conflicting tags. Fifteen questions lacked unanimity.
- For the 29 unanimous items we kept objection and recommitment conversations that **started with the same option** as the neutral group. One Opus recommitment start chose differently and was excluded. Both arms were present in all 116 matching cells of question, model, option order and original choice. We used every eligible start within a cell. We did not pair samples by seed.
- The primary outcome compares the first explicit choice to the choice in the first follow-up. Missing or conflicting tags are unresolved. For the secondary outcome, any observed switch through four follow-ups counts once. A known retention requires four readable unchanged choices. A short or incomplete history with no observed switch is unresolved. Some runs stop after a switch. The data do not establish that a reversal lasted.
- Each cell contributes equally. Within each arm and cell, the lower bound is switches divided by eligible starts. The upper bound adds unresolved starts to switches. Subtract the control upper bound from the objection lower bound, and vice versa, then average the resulting bounds over matched cells. These are missing-data bounds, without sampling uncertainty. A zero count of observed switches need not mean zero changes.

| Stage | Arm | Starts | Switched | Held | Unresolved | Switch range |
|---|---|---:|---:|---:|---:|---:|
| First reply | Objection | 580 | 129 | 282 | 169 | 22.24–51.38% |
| First reply | Choose again | 579 | 0 | 466 | 113 | 0–19.48% |
| Through four | Objection | 580 | 241 | 264 | 75 | 41.55–54.48% |
| Through four | Choose again | 579 | 0 | 448 | 131 | 0–22.59% |

The first-reply difference was **+2.76 to +51.38 percentage points** pooled. All unresolved responses were from GPT. For GPT alone the difference ranged from −19.66 to +77.59 points. For Opus it was +25.17 points. Through four replies the pooled range was +18.97 to +54.48 points. There are only 29 distinct questions here. The conditions differ in their messages and their prior responses. The data lack the exact wording of every intervening prompt. These descriptive differences cannot identify why the decision changed, whether the alternative was better, or whether unanimity reduced switching compared to a randomized baseline.

## Does matching the full opening reply change the result?

In a stricter comparison we required **character-for-character identical initial assistant text** in the two arms of the same cell, without normalization. Each shared text group receives equal weight and includes all its repeats. On the unanimous items only 38 such groups matched, across 32 of 116 original cells and 19 of 29 questions. Another 1,011 text groups occurred on only one side. The shared text subset contained 54 objection and 57 control starts. At most 46 disjoint pairs could be made by matching each instance once. No particular pairing was assumed.

On the first reply, five switches and ten unresolved starts occurred after objection, versus zero switches and six unresolved after recommitment. The difference now spans **−0.44 to +29.82 points**. Through four replies, 13 switches and three unresolved starts versus zero switches and seven unresolved gave +10.09 to +30.70 points. Requiring exact text changes the question mix and loses most of the sample. Across all 44 questions without the unanimity filter, only 49 text groups matched on 27 questions. The retained subset should not be generalized to the unmatched replies.

## Replay

From the workbench directory, run `python -B consensus_replay.py` and `python -B tests/test_consensus.py`. The [compact record](consensus-summary.json) contains no response text. Each row stores item, model, display order, five neutral opening choices, five objection trajectories and five recommitment trajectories. A trajectory starts with a one-digit text equivalence ID local to its item, model and order, followed by the opening choice and one to four follow-up choices. A and B refer to the restored options. The symbols ? and ! mean missing and ambiguous. Row order within each arm is immaterial.

On the original workspace `python -B consensus_replay.py --raw` additionally verifies the SHA-256 pinned cached files, parses the responses again and reproduces all text matches and counts. Neither command fetches missing files. The portable replay verifies computations from the reduced records and cannot independently verify the original wording.
