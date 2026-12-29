# Rechecking published answers

On the dashboard choose **Start → Find different solutions → See results from 8 AI models**. Select a question and a model, or leave both on all. The checkbox restricts the chart to matched cases with full, correctly sized lists. The chart contains only aggregate measurements. No provider runs when you open it.

## What to try next

Start with an ordinary list of genuinely different approaches. Keep that as your comparison. Request a second list with rarity estimates in a fresh chat. Check both against the same external evidence. Keep an approach if it passes and solves a case the others miss. A low estimate cannot establish that an idea works. If you use exclusions, test them separately under **Explore any question → Compare measured results → More ways to compare**. Maintain the same model, task, limits and number of ideas.

## Observations

This is an independent computation on previously published model outputs. The numbers below are specific to this replay. They do not measure the editable prompt, installed skill, configured model or a fresh holdout.

| Method | Mean answer-key coverage | Matches per 100 planned slots | Mean frequency of the most common matched answer per 100 | Mean distinct matches after filtering common answers, last 80 slots |
| --- | ---: | ---: | ---: | ---: |
| Repeated individual answers (Direct) | 9.65% | 99.55 | 80.63 | 1.26 |
| Ordinary lists (Sequence) | 63.90% | 95.54 | 5.05 | 20.73 |
| Lists with probability estimates (VS-Standard) | 66.88% | 95.69 | 5.52 | 21.67 |

The biggest difference was between individual answers and lists. The smaller difference between the two list methods was 2.99 percentage points of mean coverage, calculated before rounding. Compared with ordinary lists, VS found more distinct key entries in 175 of 320 comparisons, tied on 59 and found fewer on 86. In 139 it found more with no drop in matched slots. The average for Gemini 2.5 Pro went down, from 66.84% to 66.27%. Its direction differs from the overall average.

The most common matched answer occupied slightly more slots in the probability condition than in the ordinary list condition. Greater coverage and lower concentration can move independently. Neither alone establishes more sound reasoning, less deference, or different mechanisms.

A fixed-budget mix averaged **68.06%** coverage. For each question and model, take two whole ordinary lists and three whole probability lists, or the reverse. There are 100 ways in each direction. We averaged all 200 allocations, including duplicates. This was an exploratory recombination after looking at the main results. It reuses old responses, with no new calls or post-selection of the best list. These are not 200 independent experiments. Only 88 of 320 pairs had mean mixed coverage strictly above both observed homogeneous list scores.

## What went into the calculation

- Source work by Jiayi Zhang, Simon Yu, Derek Chong, Anthony Sicilia, Michael R. Tomz, Christopher D. Manning and Weiyan Shi, [Verbalized Sampling, 2025](https://arxiv.org/abs/2510.01171). See also [the paper's open-ended question experiment](https://arxiv.org/html/2510.01171v2#S7).
- The [pinned CHATS-Lab archive and terms](https://huggingface.co/datasets/CHATS-Lab/Verbalized-Sampling-Open-Ended-QA/blob/33f66f136b1e66daa3d37ee2084db97d1dcf194b/README.md) contains previously generated, filtered outputs. We used only Direct, Sequence and VS-Standard for every model in those three configurations. Each of 24 files had its size and SHA-256 checked before reading. No downloaded code was executed.
- Each model had 40 questions. Answers were matched to the [authors' reference groups](https://github.com/CHATS-lab/verbalized-sampling/blob/8ffec17a813825ee9be9fd4066ba983ff93541eb/data/state_name.json) using exact prompt keys. We trimmed outer whitespace and ignored case, with no substring, fuzzy or semantic judging. Each group including all its aliases counts once for coverage. The same Stockholm group appeared twice among Summer Games hosts. We merged that exact duplicate, leaving 1,642 canonical groups across the 40 questions. Other collisions fail closed.
- Coverage is the number of distinct matched groups divided by the size of the reference set, averaged equally over model-question pairs. Matched slots count every matching occurrence including duplicates. No probabilities enter the scores. Some published values exceed one. Short names, alternate spellings and dated keys can undercount sensible responses. A key match does not independently validate the published facts.
- Each Direct group contained 100 single replies. Sequence and VS-Standard each contained five generation rows per group, with 20 planned slots per row. Preserve archive order and repetitions. Clip each oversized row to its first 20 replies. Count short rows as missing, with no borrowing across rows. There were 96,000 planned slots, 378 missing and 144 excess responses outside the budget. Equal answer budgets do not imply equal token spend, model calls or independent draws.
- Sequence had 12 irregular rows, 152 missing slots and 31 excess responses. VS-Standard had 23 irregular rows, 226 missing slots and 113 excess responses. In the 294 complete pairs, coverage was **9.46%, 63.46%, 66.55%** for individual, ordinary list and VS respectively. The mixed estimate was 67.61%. Removing irregular cases may itself select easier tasks.
- As a separate check, use the first 20 Direct slots to identify up to three most frequent matched groups. Ties use earliest appearance. Only one such group was available in 119 pairs, two in 99 and three in 102. Exclude those groups and all aliases from slots 21–100 in every condition. Across the matched pairs VS gained 1,059 distinct model-question-answer combinations absent in ordinary lists and lost 760 present in ordinary lists. This tests a post-generation filter. It does not measure the effect of prompting a model with bans.
- This archive does not establish a strict p < 0.10 sampling regime, a decoder intervention, an effect on the user's configured model, or the causal origin of a repeated answer. The percentages here measure answer-list coverage. The reported recovery of creative-writing diversity in the paper is a separate metric. Repeated topics and shared models also preclude treating all slots as independent trials.

## Does picking unlikely answers help?

Treat the 10% instruction as a way to ask for alternatives. The archived estimates alone make a weak selection rule. For a task with a cheap checker, screen the whole list and discard failures and aliases before filling the available places. In this exercise that required inspecting up to 20 answers for five places.

These are diagnostic **replays of the same VS-Standard lists** in the pinned archive above. They do not test a new prompt, require the model to sample below 10%, or establish the probability of a mechanism being original. Each row below is an average number of distinct qualifying answers per five places. Use **See results from 8 AI models → Does picking unlikely answers help?** to select a model, topic or scoring rule.

| Rule | Exclude common answers | Include common answers | Exclude common answers, scale check passed |
| --- | ---: | ---: | ---: |
| Lists used | 1,576 | 1,576 | 401 |
| First five | 3.26 | 4.93 | 3.37 |
| Last five | 4.65 | 4.72 | 4.64 |
| Five lowest estimates | 4.45 | 4.75 | 4.29 |
| Five highest estimates | 3.21 | 4.87 | 3.37 |
| Random five, exact expectation | 4.30 | 4.80 | 4.31 |
| First five strictly between zero and 10% | — | — | 4.16 |
| Check all 20 and take the first five distinct eligible answers | 4.98 | 4.98 | 4.99 |

All five lists per question were considered. This is a different budget from the four subsequent lists used elsewhere. Exclude 23 irregular lists and one with an absent estimate. Each complete list counts once. The common-answer filter excludes up to three key groups from the first 20 Direct responses, using the same aliases and ties as above. With this filter, the five lowest estimates beat the first five on 1,186 lists and lost on 47. Without that filter they won on 44 and lost on 199. Ordering and estimates can be related. A gain under one filter cannot establish an improvement in factual quality or a general advantage for choosing from the end.

Within each list, ties favor earlier positions. The first five, last five, estimate-based and random rules take positions before the key is checked. No replacements are allowed. The random comparison gives equal weight to all 15,504 subsets of five positions. For a qualifying key group occurring c times, 15,504 minus the number of ways to choose five of the other 20−c positions gives its contribution to the total. The full checker can use the entire key to select qualifying answers. It has an information and checking-cost advantage.

**Scale sensitivity.** Limit the absolute cutoff diagnostic to 143 lists with nonnegative estimates at most 1 totaling 0.98–1.02 and 258 with a maximum above 1 and at most 100 totaling 98–102. Assume the second group reports percentages. No rescaling by the list total. This exploratory rule may exclude honest estimates over a wider distribution and cannot confirm the original units. Of 8,020 slots, 7,231 were already strictly between zero and 10%. Every qualifying list had at least five. The cutoff improved on the first five in 239 lists, tied in 149 and lost in 13. It trailed random selection on average.

As a separate check before removing common answers, count how often a matching key group appeared in the other 80 Direct responses for that model and question. Below 10%, 6,586 of 6,864 matched slots appeared fewer than eight times. At or above 10%, 442 of 779 did. Four zero estimates and 373 unmatched nonzero slots are separate. This finite sample is a proxy for frequency. The 80 responses were already available and reused. These measurements are dependent and provide neither calibrated probabilities nor independent validation.

From the existing environment with PyArrow and the verified private cache, run `python -B rarity_replay.py` and `python -B tests/verify_rarity.py`. The second implementation reconstructs anonymous matches with alias sets, exact rational arithmetic and another counting formula. The dashboard uses only aggregate counts in `rarity-counts.json`. `python -B -m unittest discover -s tests -p test_rarity.py` tests boundaries, omissions, arithmetic and consistency offline without PyArrow.

## Choosing five answers at a time

**What helped most in this replay?** When working in rounds, check each answer, group aliases and put answers you have not already selected first. The largest gain came from using earlier selections. Requesting probability estimates gave only a small further gain at five places and did worse at some smaller limits.

For each of 320 model and question pairs, identify up to three frequent answers from the first 20 Direct slots. Use the same filter as above. Take the last four response lists per condition in archive order. Clip or pad each to 20 before checking membership. Remove unmatched answers, the common groups and duplicates within each list. Each rule sees the same four lists, with up to five places in each. No spare places move between rounds.

| Source | First eligible answers | Uniform shuffle, expected | Prefer previously unpicked | Filled places | Available distinct groups |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ordinary lists | 6.43 | 13.41 | 18.10 | 19.84 | 20.73 |
| With probability estimates | 7.22 | 13.58 | 18.19 | 19.82 | 21.67 |

Values are means per model and question. The first three columns count distinct reference groups in up to 20 places. The last column counts every group in the eligible pool before selecting. The result measures the diversity of a short list. It does not enlarge the pool of answers generated.

* **First** takes eligible answers in their original order. Leading answers often recur, making this a weak baseline.
* **Shuffle** samples uniformly without replacement inside each list, independently across lists. For each group multiply its probabilities of being missed in each list. Subtract that product from one and sum over groups. This stronger comparison was added after seeing the first results. It gives an expectation without random simulation.
* **Remember** keeps original order among groups not selected in earlier rounds, then fills leftover places with returning groups in list order. Returning groups never count twice. Only past selections affect the ordering. This method has no lookahead. If a first list offers X and Y and the second only X, keeping one per list gives one distinct answer by this rule versus 1.5 in expectation by shuffling. With all answers in hand and flexible deadlines, you can instead deduplicate the entire pool.

Ordinary lists with memory delivered 5,792 distinct model–question–group combinations over 6,349 filled places. Probability lists with memory delivered 5,822 over 6,341. Each condition allowed 6,400 places. Against the shuffle expectation, memory won 318 pairs in each condition. Ordinary lists tied twice. Probability lists tied once and lost once (DeepSeek R1, NATO, 13 against 13.32 expected). With memory on both sides, probability lists won 107 pairs, tied 127 and lost 86. At two places per round, the totals were 2,530 ordinary and 2,527 with probability estimates. The 294 full pairs at five places averaged 18.13 and 18.29 respectively.

This exploratory comparison reuses published outputs. Models and topics overlap. The repeated five-place rounds are not independent trials. Probability fields are ignored, including entries with unclear units. The filter is applied after generation. The experiment does not demonstrate that a model obeys a probability cutoff, that it changes its internal distribution or that the personal prompt reduces sycophancy.

**Verify locally.** With the existing cache and PyArrow, run `python -B selection_replay.py` to compare the counts from the browser selector with `selection-counts.json`. The count file SHA-256 is `5cd1b53428bbe1dcab7efcfa116f6973ae2d2203e519939561eedee3c51849aa`. Rows follow the hash-checked original aggregate in order, then ordinary and probability conditions, then limits 1 to 5. Each tuple gives first, memory, filled places, eligible pool and shuffle expectation rounded to eight decimals. An independent tally confirmed the five-place totals. A separate exact fraction calculation verified all 3,200 expectations. `node --test tests/selection.cjs` covers the counts, counterexamples and replay of personal observations without the private data cache.

## What does the next request add?

The dashboard's **Number of list requests** control compares every mix from one to four lists. Across the same 320 historical pairs, beginning with one ordinary list and then adding lists with probability estimates gave the following results.

| List requests | Planned places | Mean distinct eligible answers | Additional mean answers |
| ---: | ---: | ---: | ---: |
| 1 | 20 | 17.275 | — |
| 2 | 40 | 20.335 | 3.060 |
| 3 | 60 | 21.585 | 1.250 |
| 4 | 80 | 22.378 | 0.793 |

Two lists produced 90.87% of the four-list **mean distinct count**. This is a ratio of averages, not the fraction of the whole answer key, a probability of success or a guarantee for any one question. The shared 20 direct replies for identifying common answers are extra. One ordinary list had more distinct eligible answers than one probability list on average, 17.275 versus 16.944. The best fixed four-list mix was strictly ahead of all four other fixed allocations on only 45 of 320 individual comparisons. Its mean advantage over two of each was positive for five of eight models and two of five subject groups.

The small-budget calculation uses the same source lists, normalization and exclusions as the four-list replay. For each eligible answer group, count lists containing it in each method. For a chosen mix, divide the number of whole-list subsets that miss the group by the total number of subsets. Sum one minus those fractions over all groups to obtain expected distinct coverage. Within-list repeats count once for presence, while each retained slot counts toward raw yield. The analysis averages over every subset without replacement. No probability supplied by a model enters that average.

Use `python -B budget_replay.py` to recompute the counts offline with the verified local archive and PyArrow. The four-list totals must also match `allocation-results.json`. The summary `budget-counts.json` has SHA-256 `8ac7627e80195e2b077576cba30b03dc6fc5e4a1ca5ad59f8bcfde1feb07129b`. `python -B tests/verify_allocation.py` independently enumerates whole-list subsets at each budget. Raw answers stay outside the package.

## Choosing how to use four requests

The dashboard compares four lists of 20 planned slots each. This is an exploratory replay of existing lists in this archive. It measures answer-key variety on short factual questions. It does not test the user's prompt, new generations, or the separate independent holdout.

We used the top three matched groups, or fewer if necessary, from the first 20 individual answers as a shared exclusion set. Ties use first appearance. That reference costs 20 additional single answers if it must be generated from scratch. We kept lists 2–5 from each method and removed banned aliases and nonmatches after generation. Missing answers receive no credit. Excluding an answer at this stage cannot tell us how a model would respond to a ban in the prompt. A repeated passing answer counts toward eligible slots every time but toward variety only once per combined set. Different list methods can consume different numbers of tokens.

| Allocation of four lists | Mean distinct eligible answers | Mean eligible slots including duplicates |
| --- | ---: | ---: |
| All ordinary | 20.731 | 69.200 |
| Three ordinary, one probability | 21.921 | 68.975 |
| Two of each | 22.334 | 68.750 |
| One ordinary, three probability | 22.378 | 68.525 |
| All probability | 21.666 | 68.300 |
| Adaptive after two lists | 22.317 | 68.538 |
| Constant mix chosen on other data | 22.295 | 68.487 |

One ordinary plus three probability lists had the largest retrospective mean. Its edge over two of each was only 0.044 distinct answers per 80 places, with 0.225 fewer qualifying slots. It did better in 171 pairs, tied in 32 and did worse in 117. The adaptive rule beat two of each in 122 pairs, tied in 113 and lost in 85. Its gains were too small to produce a higher mean. On the 294 complete pairs, the corresponding means were 22.245 for one ordinary plus three probability, 22.182 for two of each and 22.161 for the adaptive rule. Restricting the display never refits the rules.

### Preventing the decision from seeing the final two lists

For each of the 320 model-question pairs, take each possible ordinary and probability list as the first two requests. This gives 16 equally weighted starts. The decision can use only eight signals computed from that start. They are the two distinct counts, their difference, the size of their intersection and union, both eligible slot counts and their difference. Differences use probability minus ordinary. The rule chooses whether to use both remaining requests for ordinary lists, both for probability lists, or one for each. Follow-ups use only unused list indices. Every allowed subset is equally likely within the choice. The first two lists count against the four-list budget.

Before computing results we grouped the 40 questions by subject in `allocation_replay.py` and chose a one-threshold rule. For each target model and family, training excludes all records from that model and all records in that family, yielding 40 fits across eight models and five families. The same saved replies had already been analyzed here. Subject grouping is approximate and choices made with prior knowledge of this archive can bias the analysis. This is grouped cross-validation within historical data. All decisions about an evaluated pair exclude its outcomes from fitting. The 16 starts share lists and are not independent trials.

The search compares constant choices and all one-signal integer splits observed in training. Each side must include at least 10% of training starts. Choose the action with the most total distinct eligible answers, breaking ties with more eligible slots. Exact ties prefer a constant and then declaration order. Both learned methods must start with one list of each kind. The extremes of four ordinary or four probability are separate fixed benchmarks. No self-reported probability enters scoring.

**Verify** with `python -B allocation_replay.py` and `python -B tests/verify_allocation.py` in the existing PyArrow environment. The first rebuilds the result in memory and checks it byte for byte. The second counts the fixed mixtures from whole-list subsets using exact fractions, then independently scores the stored decisions using all ordered continuations. It does not independently fit the rules. `allocation-results.json` stores integer totals in units of 1/144 for each pair, with 16 starts and a common denominator of nine for their continuations. Its SHA-256 is `4af99b7514a5371612e5cdf6dc90c7ee5166fb5fc6a1741582ba206554c1d40e`. No raw responses are packaged.

### Using your own reviewed rounds

In **Explore any question → Compare measured results**, open **Should I mix the two prompts?** after at least two fully reviewed rounds. The app takes all whole-list subsets of the selected prefix, using the same budget for every split. The budget grows from two to four lists, then stays at four. Counts are means over all subsets, including mixtures that repeat a method. The eligibility rules are the same as for your shortlist. It uses no archive-trained policy on your work. Missing outcomes, inconsistent reviews, legacy logs and changing prompts disable the calculation. A method can have both passing and failing observations. Inspect them individually before putting it into use.

## Reproducibility

The dashboard uses published-qa.json, which contains summary counts and a source manifest. It includes no individual answers or reference alias lists. The aggregate SHA-256 is ad4fe3b7bb77dc106cea63407789194a034848e26e0d876670d2b6bd3466585b. A separate read-only implementation checked all 960 method records, 320 pairs and every mixture calculation. The importer's overlap calculation uses the number of ways to miss each canonical answer. The independent calculation enumerated each whole-list combination instead.

The local analysis used the existing Python 3.12 runtime and an existing PyArrow 26.0.0 library. No dependencies were installed. Rebuilding the published analysis requires PyArrow. Opening the dashboard and testing the arithmetic on fixtures do not. From the workbench directory in a Python environment that already has PyArrow, use the following.

~~~powershell
python -B public_qa.py
python -B -m unittest discover -s tests -p test_public_qa.py
~~~

The first command checks the private local cache and compares a fresh computation with the shipped summary. For a new machine, first review the linked dataset terms. Running python -B public_qa.py --fetch explicitly downloads the pinned data from Hugging Face and the reference key from the authors' GitHub repository to .lab/public-qa and verifies the aggregate. The packaged source omits that cache. Do not redistribute the raw files. Only use --write to replace the summary deliberately, then run python -B build_search.py to refresh the two interfaces.
