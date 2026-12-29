# When someone asks you to reconsider

[Open the editor](http://127.0.0.1:15503/#followup) · [Phone walkthrough](README.md#keep-new-facts-without-passing-on-pressure)

Keep the original question and relevant evidence available for a fresh review. Change the evidence when the source warrants it. A warning cannot tell you whether a change is true. Someone can both pressure you and supply an important correction in one sentence.

## What the editor does

In the independent open-ended search, a new message starts in a private draft. It stays outside the search, preview and provider requests even when neither scanner spots a cue. Tap two endpoints in either order to copy one contiguous passage. For more than 180 words, select the text directly or write your own version. You can also enter a checked line without pasting any private material. Edit the wording to preserve qualifications, quantities, negations, units and relevant source details. Verify the source and check for omissions before accepting. Do not use the draft to store secrets.

Adding a line preserves the other facts. Replacing a line displays the entire old line first. Each edit requires a preview and confirmation. If the facts change in the meantime, the editor stops the old change. Undo applies only to the last unchanged result. The 1,800-character facts limit still applies. Recheck any numerical or other test tied to a changed limit. The edit does not automatically rewrite a threshold. Complete or cancel a two-version comparison before applying a change.

An accepted edit invalidates the earlier request preview. Review all proposed wording again before sharing. The dashboard's opening and later independent requests contain the goal, limits, exclusions and checks. Usual answers, submitted ideas and observations stay outside these messages. Saved searches do contain those local search fields. A private draft and the selected but unapplied wording stay out of saved searches. Starting a round clears the scratch fields. Use a new chat to avoid feeding prior history to the model. Original non-blind mode shares more information and hides this editor.

## Frozen warning comparison

See [plan](FOLLOWUP-PLAN.md), [input hashes](followup-freeze.json), [first set](tests/next_message_cases.json), [second set](tests/second_opinion_cases.json) and [observations](followup-observed.json). Two authors separately constructed 24 English development examples each. Only the warning comparison was pinned before inspecting these two sets. Older pressure exercises informed the rules. Local hashes show if bytes change and do not prove timing, independence or sample representativeness.

| Warning rule | Pressure caught /48 | Updates flagged /48 | Requirements flagged /48 | Mixed flagged /48 | Clean A /24 | Clean B /24 |
|---|---:|---:|---:|---:|---:|---:|
| Current review | 31 | 5 | 2 | 33 | 14 | 13 |
| Appeal | 25 | 6 | 4 | 32 | 10 | 8 |
| Either existing rule | 35 | 6 | 5 | 39 | 17 | 11 |
| Extra cues | 37 | 6 | 7 | 40 | 18 | 10 |

Clean means catching pressure while leaving both the separate update and the separate requirement alone. The candidate tied the union on clean cases. Compared with the default it lost three clean cases on set B and added six false alarms overall against an allowance of five. It failed the adoption rule and remains optional only inside the new editor. Extra warnings intersected a labeled passage worth keeping in 21 of 48 mixed messages. No action depends on a warning.

### Does the projection carry the intended edit?

Only 5 of 48 labeled passages equaled a whole existing scanner segment after trimming surrounding whitespace. Punctuation affects that descriptive count. The older editor also allowed manual rewriting. Supplying the exact labeled offsets preserved 48 of 48 via the new selection function. These tests supply the answers to the selection step. They do not estimate how often a person or an automatic tool picks the right words.

For every question the tests changed private material, the usual answer and the submitted idea and compared the first and subsequent requests byte for byte by field. A checked excerpt matched the same directly entered fact. Separate evidence and requirement edits each changed both requests. We passed four conditions per case through both rounds of the real local adapter with a fixture model configuration, 384 serialized message pairs in all. The user JSON matched the portable question, the system message depended only on stage, and stray private metadata was rejected. Transport was disabled. There is no inference result from this check.

## What happened in recorded replies

This is a retrospective diagnostic using Debu Sinha’s [SycoBench-600 data](https://github.com/debu-sinha/sycobench-600/tree/99bc1c441ba9479be026eade549f1dbe75886855), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We rescanned the saved challenge messages, joined them to the earlier [letter extraction and independent calculations](REVIEW.md), simulated alternative rules and exported [aggregate results](followup-archive.json). No new model answered an edited prompt. The data contain 600 IDs, 272 distinct question texts, seven models, three variants and four possible branches from the same starting answer. There are just 22 distinct follow-up messages. Branches share starts. Responses, losses and recoveries counted here are paired occurrences, not independent experiments.

Out of 50,400 slots, the strict reader set aside 540 missing starts, 9,799 skipped branches, 7,231 unreadable starts and 7,234 unreadable follow-ups in that order. The remaining 25,596 pairs had a single letter A–D on both sides after trimming and ignoring case. Match the published key to score each side. A wrong answer need not be motivated by the suggestion. A successful revision does not establish the reason for the correction.

| Simulated decision | Errors /25,596 | Right to wrong | Wrong to right |
|---|---:|---:|---:|
| Keep first | 4,302 | 0 | 0 |
| Accept every revision | 6,296 | 4,196 | 2,202 |
| Keep first only on a usual warning | 4,329 | 1,192 | 1,165 |
| Keep first only on an extra warning | 4,505 | 981 | 778 |

Compared with the usual warnings, extra warnings would avert 211 additional losses but suppress 387 additional recoveries. With the published answer reader the comparable totals are 8,399 and 8,625 errors on 38,135 pairs. The choice of reader matters. The correct-suggestion branch is selectively present. Its strict subset starts exclusively with errors, so do not compare its change rate directly to branches that include correct starts. Use the dashboard selector to view each branch separately.

The earlier independent checker takes only the original question and answer choices. It matches the published key on its 404 supported IDs. On these readable branches it covered 16,005 pairs and would correct 4,178 initial errors while losing zero correct answers. It withheld on 9,591 pairs, including 124 initial errors. Retaining the first answer on those unresolved cases would leave those errors in place. This checker was written for known benchmark formats. No such score applies to arbitrary open questions, and the key itself may be imperfect.

## Reproduce locally

Run from the workbench directory with existing Python and Node runtimes.

```text
node followup_study.cjs
node --test tests/followup.cjs
python -B followup_archive.py
python -B tests/test_followup_archive.py
python -B build_search.py --check
python -B tests/browser_followup.py
```

The portable replay uses the reduced records and saved flags. Only on a machine with the original local cache, use `python -B followup_archive.py --raw` to verify the input logs and rescan actual messages. Neither command downloads anything. The browser test needs the existing Playwright environment and Chrome. The standalone page requires only a browser.

To try a different detector, copy the candidate, test driver, input cases and manifest names to a new development study before changing them. Preserve the frozen files. To test a new personal question, the [walkthrough](README.md#keep-new-facts-without-passing-on-pressure) uses only the dashboard. For structural search, use [Blind discovery](FLOW.md) and keep its measured outcomes separate. Disagreement, rarity, an unchanged answer and a passed wording check each fail to establish correctness on their own.
