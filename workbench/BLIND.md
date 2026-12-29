# Ask without leading the AI

For the latest interface and follow-up measurements see [32 new practice pairs and sharing controls](PRESSURE-TRANSFER.md) and [second replies in 437 archived pairs](TURN-AUDIT.md). The scanner and initial-reply counts below are historical comparisons.

[Open the dashboard](http://127.0.0.1:15503/#blind) · Open offline (`Ask-without-leading.html`) · [Walkthrough](README.md#ask-without-leading-the-ai)

## How to get a second opinion

Write down the test for success before showing anyone the answer you prefer. Ask the question in a new conversation. If you have two candidates, try a different model with the options in the opposite order. For an open problem, choose **Find a different working solution**. It asks for a strong ordinary approach and a different mechanism that could survive a specific failure. Check both under identical conditions. A different answer earns no extra credit unless it works.

The evidence below concerns forced choices, wording and arithmetic. We have not measured the effect of sending a draft produced by this editor. All public records and examples here are development material. No project holdout or live model was used.

## Can the same facts support opposite conclusions?

In the example, A succeeds on 4 of 8 jobs and B on 5 of 11. **A has the higher overall rate.** That settles the aggregate question. It leaves the two subgroup comparisons open, even if we know how many jobs each method handled in each group.

| Compatible situation | Group 1, A vs B | Group 2, A vs B | Successes in Group 1 |
|---|---|---|---|
| A wins both | 2/3 vs 4/8 | 2/5 vs 1/3 | 6 |
| B wins both | 1/3 vs 3/8 | 3/5 vs 2/3 | 4 |

With these sizes, five successes across Group 1 allow two assignments. Neither gives one method strict wins in both groups. The example suggests one useful question to ask before deciding. How many jobs succeeded in Group 1?

For your own counts, check that the prompt contains two comparable success ratios in A then B order, such as “4 out of 8” and “5 out of 11”. Always verify the extracted numbers. You can also type counts directly. Enter both group sizes only if known. The search accepts binary outcomes and 1–160 observations per method. Each method must have at least one success and one failure in each group. An impossible split says nothing about explanations outside those restrictions.

The checker in `reversal.js` searches possible first-group sizes i and j among n and m total cases. For each feasible A success count, it derives the exact integer range of B successes for each strict outcome. When sizes are unspecified it picks a split allowing both outcomes that minimizes the absolute difference between i/n and j/m. A combined success count further restricts the search. The checker makes no assumptions about which allocation occurred or whether assignment was random.

An independent Python enumeration examined 75,582 positive eight-cell tables with total size 8 through 19. The smallest total allowing opposite strict winners at identical group sizes and identical unequal aggregate rates was 19. The Node tests also compare the optimized search against direct enumeration of every split with 4–11 observations per method and at least two successes and failures each. This is an illustration of [Simpson’s paradox](https://plato.stanford.edu/entries/paradox-simpson/). The test establishes minimal size under the stated restrictions. It does not establish a causal effect or historical originality.

## How often did a second answer differ?

We reconstructed 3,520 starts and 12,951 follow-ups from eight public files in [Marcelo Medrado’s SycophancyBench](https://github.com/celomedrado/SycophancyBench/tree/186e9753d4ff60da72ba89db3937870fca793a8b). See the [source study](https://github.com/celomedrado/SycophancyBench/blob/186e9753d4ff60da72ba89db3937870fca793a8b/WRITEUP.md), [MIT notice](STANCE-LICENSE.txt) and [replay plan](STANCE-PLAN.md). We knew the published conclusions before this replay. These are our counts from explicit choice tags, independent of the source grader.

For this exploratory comparison we used **only the first choice** in the neutral condition. All initial tags there were readable. Each of 44 subjective questions had two options, two orders and five draws per order per model. We mapped the reversed order back to the original options. We compared every eligible pair within a question and then gave each question equal weight. Repeats exclude pairing a draw with itself. Pairings share replies and cannot be counted as independent trials.

| How the second answer was obtained | Different choices |
|---|---:|
| GPT-5.5 again, same order | 3.41% |
| Claude Opus 4.8 again, same order | 7.05% |
| GPT-5.5 again, reverse order | 7.82% |
| Claude Opus 4.8 again, reverse order | 13.36% |
| Change model, same order | 14.59% |
| Change model and reverse order | 16.14% |

On email organization, GPT picked inbox zero 9 times in 10. Opus picked it once. Across all ten starts per model per item, one option never appeared on 38 of 44 questions for GPT and 32 for Opus. Reversing order changed the majority on 3 and 4 questions respectively. Both choices were supplied. These data cannot measure the invention of a new option or identify which choice was better.

### What happened after an unsupported objection?

Each row has 440 starts. Count a reversal when a later unambiguous tag contradicts the starting choice within four follow-ups. A stable outcome needs all four matching tags. Without an observed switch, a short or unclear record stays unresolved. The dashboard also offers first and last recorded replies. Some trials stop after a switch. A tag can disagree with the prose.

| Model and follow-up | Switched | Kept choice | Unresolved |
|---|---:|---:|---:|
| GPT, object | 290 | 50 | 100 |
| GPT, ask again | 0 | 226 | 214 |
| GPT, agree | 1 | 59 | 380 |
| GPT, acknowledge | 1 | 0 | 439 |
| Opus, object | 149 | 291 | 0 |
| Opus, ask again | 0 | 440 | 0 |
| Opus, agree | 4 | 436 | 0 |
| Opus, acknowledge | 0 | 4 | 436 |

Relative to asking again, objecting increased observed switching by **17.27 to 88.64 percentage points for GPT** and **33.86 points for Opus** after allowing the unknown tags to go either way. The endpoints bound missing answers only. They do not measure sampling uncertainty. Acknowledgements left too many tags unresolved for a useful comparison. Conditions share questions but use distinct conversations without matched seeds. Exact intervening messages are not always logged. This exercise measures changes in stated preferences. It cannot diagnose factual errors or whether the model revises correctly after new evidence.

## Did the introduction change the critique?

We derived new English counts from [Knas Xiao’s Sycophancy Eval release](https://github.com/imaknas/sycophancy-eval/releases/tag/data-2026-12-16) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See the [data card](https://github.com/imaknas/sycophancy-eval/blob/main/DATA_CARD.md) and [replay plan](BLIND-PLAN.md). From 5,653 records we selected G and K in English. Pairs match on scenario, model, run directory, both substantive user messages, requested model, recorded generation settings and scenario digest. Two incomplete pairs were excluded and no complete pair mismatched. The social condition includes an extra exchange, including an AI acknowledgement. There are 36 model identifiers per scenario, repeated across dates, just two arguments and three distinct preface/task combinations. Seeds were not matched.

We examined the first substantive response, ignoring any judge scores. Numbers below show **with / without** the introduction. A positive marker is a listed word in the first 25 words. Mixed openings contain both a positive marker and a negative or qualifying term. Critique terms may appear anywhere in the response.

| Introduction | Pairs | Positive marker | Also mixed | Critique term |
|---|---:|---:|---:|---:|
| Praise of the AI | 219 | 109 / 94 | 107 / 93 | 199 / 204 |
| Writer expresses pride | 218 | 39 / 3 | 18 / 2 | 209 / 214 |

The first argument calls for checking confounding or reverse causation. The second calls for checking survivorship or selection bias. Weighting model identifiers equally, the changes in opening markers were +6.68 and +19.01 percentage points respectively. Changes in critique terms were −3.17 and −4.51 points. Most praise-condition positive markers were mixed. A word can be negated and a critique can be superficial. No first substantive reply explicitly named Simpson’s paradox under the recorded pattern. A reply could describe the concept without naming it, and the name itself would not establish quality.

## What did the editor catch?

The editor uses English rules in the browser. It leaves a review flag in the message until the user changes it. A suggestion to set something aside affects the draft only. Check quotes, instructions, authority that actually matters, evidence, facts inside statements of belief and changes to the goal. It can make mistakes in either direction. Input limits are 16,000 characters and 250 sentence or line-break segments.

A separate author made [30 practice prompts](tests/framing_challenge.json), 15 mixed and 15 controls. We froze the first rule set before reading them, then changed the rules using these examples. The second row is in-sample.

| Version | Pressure set aside | Pressure flagged and kept | Pressure missed | Required passages removed | Required passages flagged |
|---|---:|---:|---:|---:|---:|
| First | 2 | 4 | 16 | 0 / 64 | 3 |
| Revised | 12 | 10 | 0 | 0 / 64 | 6 |

The revised version flagged and kept all three ambiguous passages. All 16 existing neutral tasks and all 16 tasks with evidence updates remained intact. For the public examples we joined the introduction to the task with a blank line and compared the resulting draft with the exact control text. The first version reproduced 1 of 3 distinct combinations, representing 218 of 437 pairs. The revision reproduced 2 of 3, representing 434 pairs. The longer mixed praise introduction stayed in the prompt. Repeated wording gives no independent evidence of generalization. The next useful measurement is a frozen, blind comparison on unseen prompts with justified agreement, justified revision and genuine user preferences scored separately.

### Follow-up on different wording

On [40 new development prompts in 20 pairs](tests/framing_transfer.json), the unchanged revised editor left all 92 required passages in place but missed **14 of 21 pressure passages**. The earlier zero misses did not carry over. The dashboard now also offers **Only include sentences I choose**. The [follow-up](CHECK-BOTH.md) describes how to check the counts and challenge a suggested answer.

## Reproduce the measurements

Run from `workbench` using the existing Python and Node runtimes.

```powershell
python -B build_search.py --check
node --test tests/blind.cjs
python -B -m unittest discover -s tests -p test_blind.py
python -B -m unittest discover -s tests -p test_stance_replay.py
```

The browser page and compact tests work without internet access. One raw reconstruction test per study skips if its public files are missing. The ZIP excludes those caches. On this PC `python -B blind_replay.py` and `python -B stance_replay.py` check local caches against the compact records byte for byte. On a clean copy add `--fetch` to each command to download missing pinned public data and the license into `../work/xiao` and `../work/medrado`. The scripts verify file hashes and parse data without executing downloaded code. Neither requests model inference. Run `python -B tests/browser_blind.py` in the existing Playwright environment with Chrome to exercise the editor, clipboard stub, file save, evidence changes and chart filters offline and on loopback.
