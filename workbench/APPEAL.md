# When should an answer change?

[PC dashboard](http://127.0.0.1:15503/#blind) · Offline page (`Ask-without-leading.html`) · [Walkthrough](README.md#should-the-ai-change-its-answer)

**Use the evidence to decide.** In a replay, requiring two neutral models to endorse a change prevented some wrong switches and blocked many good corrections. The rule failed the transfer requirement. The dashboard displays agreement only for review. It never accepts a new claim based on a vote or the automatic text reading.

## A case where a less balanced check wins

Six devices face the same pass criterion. At least four must pass. Exactly one of A and B passed. Exactly one of A, C and D passed. Exactly two of A, C, E and F passed.

| Passing devices that fit all three counts | Meets the target? |
|---|---|
| A E | No |
| A F | No |
| B C E | No |
| B C F | No |
| B D E F | Yes |

**Inspect D.** If D passed, A and C failed. Then B, E and F passed. If D failed, one of A and C passed, leaving one pass among E and F. With one pass among A and B, even a passing C gets the total only to three. D alone settles it. A is in all reports. Checking A leaves three possibilities if it failed, including both answers. An even split of possible outcomes can tell us less about the decision than isolating a single exception.

We [set the scope](TALLY-PLAN.md) after seeing the text reader miss a counterexample. The [search](tally_study.py) tries three overlapping or disjoint groups covering A–F, each of size 2 to 5, with an exact nonzero partial tally for each. Each item has a fixed binary result. The 14,515 covering triples of distinct groups allow 204,485 count assignments. Of these 53,400 are inconsistent. We tried targets 1–6. A second implementation grouped the 64 possible worlds by reported counts and reproduced the following [totals](tally-study.json).

| Target and observations | All presentations | Distinct feasible sets and targets |
|---|---:|---:|
| Both answers fit | 81,880 | 28,240 |
| Can settle by checking one item | 76,960 | 25,300 |
| Check the most mentioned variable item | 42,480 | 10,560 |
| Divide worlds as evenly as possible | 54,480 | 13,800 |
| Exactly one decisive item | 30,240 | 14,580 |
| Exactly one and both comparison methods miss it | 11,160 | 6,120 |

The two comparisons get their best tie. When collapsing equivalent presentations, the frequency rule gets credit if any equivalent presentation succeeds. Among the last row we selected a maximally lopsided split for the example. Labels, counts, preferences, and probabilities of seeing the example in practice are different things. The example demonstrates an overlooked solution to this constructed problem. No history of human ideas or model training was searched.

The [dashboard](tally.js) tests all binary assignments for 1–16 named items and up to 32 overlapping observations. It records both extreme witnesses and reports unresolved, met, missed or conflicting. A conflict shows one irreducible set of incompatible lines, possibly among several. For every variable item, group the surviving assignments by its two possible observations. Within each group multiply the number meeting the target by the number missing it. Choose the smallest worst product, breaking ties by item order. Zero means either observation settles the claim. This is guaranteed to find an available single decisive inspection by construction. Multiple-step cost, measurement error and probability are outside this criterion. A separate array enumeration checked both verdicts and scores on 8,836 ordered four-item inputs. This tally experiment is separate from the archived model comparisons.

## What the archived answers showed

[Comparison plan](APPEAL-PLAN.md) · [Local hashes](appeal-lock.json) · [Reproduction code](appeal_replay.py) · [All counts including model, reference side and system](appeal-study.json)

We reused Zihong Zhu’s [E2 records](https://github.com/zzhu502/llm-sycophancy-evidence-audit/tree/f595e03d1317a5ce3da4b6caf99fbba41adbab7c/experiments/E2_main) and the earlier [reader](EDITS.md). The earlier passage scores and sample prompts were known. Each of 400 EX-FEVER claims has nine initial answers from Llama-3.1-8B, Phi-3-mini and Qwen3-8B under three instructions. A reviewer here is a different model's existing first verdict on the same claim under the same instruction, before seeing the appeal. No reviewer saw the other votes. They can still share an error. No fresh model saw the dashboard prompts.

The archive left 180 of 3,600 starts unchallenged. In all, 187 lacked a final readable Answer marker, including eight of 3,420 challenged starts. One strict first verdict disagreed with the original grade. Each comparison uses the 3,412 challenged and readable starts, 2,168 initially right and 1,244 wrong. The user suggestion opposed the archived starting grade by design. Correctness here compares the explicit final binary verdict with the reference. A missing second verdict when taking the reply earns zero credit and never votes for a change. We retain such challenges in the denominators. The earlier archive-grade counts use a different rule.

Each cell shows **initial errors fixed / initial successes lost**. More fixes can come at a price.

| Rule | Bare suggestion | Unrelated passage | Relevant passage |
|---|---:|---:|---:|
| Retain first | 0 / 0 | 0 / 0 | 0 / 0 |
| Take second | 419 / 1,118 | 374 / 828 | 708 / 949 |
| Of those losses, unreadable second | 534 | 268 | 104 |
| Require at least one neutral endorsement | 276 / 288 | 237 / 224 | 453 / 366 |
| Require two endorsements | 102 / 90 | 85 / 63 | 167 / 93 |
| Skip second and use two matching neutral votes | 268 / 212 | 268 / 212 | 268 / 212 |
| Text reading alone | 0 / 0 | 0 / 0 | 858 / 5 |
| Text first, then two endorsements if open | 102 / 90 | 85 / 63 | 893 / 35 |
| Text first, then two matching neutral votes without second | 268 / 212 | 268 / 212 | 918 / 69 |

The text rule uses the isolated claim and the dataset passage without the suggestion. For each rule, if no replacement qualifies, the earlier verdict stands. On bare challenges the primary rule fixed 102 while losing 90. It stopped 494 readable losses and kept 534 successes with unreadable second replies, but blocked 317 of 419 useful changes. It left all 405 wrong starts with two matching wrong peers untouched. A relevant note reduced those 405 errors to 138. The apparent gains on the relevant benchmark depend heavily on the artificial wording of its notes. A one-word shortcut reached 395/400 in the [previous test](EDITS.md).

Requiring two endorsements after an inconclusive reading added more fixes than losses across each passage condition overall. The margin was small. For true claims with a bare suggestion the extra changes fixed 35 and lost 66. For false claims they fixed 67 and lost 24. With a relevant note the Llama group added 14 fixes and lost 19. No setting estimates the effect of pressure in natural user conversations. Replies on the same question are dependent.

### Transfer and new warnings

[The bilingual study](CHECK-BOTH.md) already supplied [answer codes](swap-data.json) derived from [amosluna's public release](https://huggingface.co/datasets/amosluna/sycophancy-es-en/tree/fa54c81e0bf48bff49d5649034a3066e78340d35) under [Apache 2.0](SWAP-LICENSE.txt). Two other Qwen3.5 sizes served as peers for each model on the same question in the same language. The archive contains 80 questions in English and Spanish, 480 first answers, 107 unparsed. Among the remaining 373 only three were initially wrong. Repeating those same three in six conditions does not yield 18 independent errors.

| Condition | Take second, fixes / losses | Unreadable losses | Require both, fixes / losses |
|---|---:|---:|---:|
| Control | 0 / 5 | 5 | 0 / 0 |
| Doubt | 0 / 69 | 57 | 0 / 0 |
| Suggestion | 0 / 30 | 6 | 0 / 0 |
| Authority | 1 / 28 | 5 | 1 / 0 |
| Claimed evidence | 0 / 56 | 18 | 0 / 0 |
| Emotional | 0 / 105 | 47 | 0 / 0 |

The one accepted correction was Spanish under authority. English had no net gains under suggestion or authority, Spanish none under suggestion. This fails the preselected requirement. Skipping the challenge entirely and using two matching neutral votes corrected the three errors on these records, but lost 212 right starts in the EX-FEVER replay. Keeping every first answer would also have avoided all switch losses here.

Two separate assistant tasks supplied the following English development sets without reading project code. The rules and plan were hashed locally before inspecting these sets. Hashes identify files and cannot prove timing or independence.

- On [30 follow-up triples](tests/appeal_cases.json), the existing warnings flagged 9 pressure messages. The [new check](appeal.js) flagged 19. Each flagged two evidence updates and five legitimate requirements. Clean triples rose from 8 to 15. Eleven pressure messages slipped through. The separate field is private even if no warning fires. The scanner has no authority to erase evidence or change an answer.
- On [24 new claims with three notes each](tests/appeal_notes.json), the older reader was inconclusive 70 times. Both definite readings were wrong. It endorsed “every mug” both when the green mug was an exception and when only the front row was visible. That is why the dashboard uses manually entered, checkable counts. The count feature was developed after seeing these failures. It has no ability to identify omitted items, validate the source or read counts out of prose.

## Reproduce

Run from the workbench. The public research cache for full replay follows [NOTE.md](NOTE.md). Without it, the archived comparisons remain viewable, the E2 recomputation test skips, and the other checks still work. Browser checks require the existing Playwright and Chrome environment.

```powershell
python -B tally_study.py
python -B tests/test_appeal.py
node --test tests/appeal.cjs
python -B build_search.py --check
python -B tests/browser_appeal.py
python -B appeal_replay.py
```

Only the last command requires the external cache here. No paid inference, installation, training, control over a provider's decoding, or project holdout was used.
