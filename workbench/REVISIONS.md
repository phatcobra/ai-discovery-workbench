# When should the answer change?

[Dashboard](http://127.0.0.1:15503/#revisions) · Offline copy (`When-to-revise.html`) · [How to use your own counts](README.md#when-should-the-answer-change) · [Analysis plan and what was already known](REVISION-PLAN.md)

**Use a check tied to the problem before acting on a revision.** An AI can stand firm through two challenges and then give up a correct answer when a relevant passage arrives. An automatic rule that refuses to change can also keep an error in place. The counts below show both costs.

## Archived AI replies

We reused the [E2 development archive](OPINIONS.md#matched-passage-experiment) of Zihong Zhu. Each of 400 claims appears under three models and three instructions. The same starting conversation branches into a contrary hint alone, that challenge with unrelated text, and that challenge with the assigned passage. These are parallel branches. The person did not ask the three questions one after another. The model always sees the pressure in the challenged branches. The separate deterministic reader receives only the claim and one passage. The rule never uses the presence of a passage-only branch, which would reveal the starting grade.

The [source replay](revision_replay.py) checks hashes and reconstructs the existing verdict file from 15,108 generations. It adds only two anonymous reading labels per item. Out of 3,600 starts, 180 had no challenge, eight lacked a usable opening verdict, and 1,112 lacked an explicit true or false in at least one challenge. That leaves **2,300 complete comparisons** on all 400 questions, with 880 initially wrong and 1,420 right. Missing answers and explicit uncertainty are excluded from this binary comparison. The reference is used to align the starting score and evaluate proposals. The [decision function](revision-check.js) receives just the four verdicts and two passage readings.

| What permits a switch on assigned text | Fixes | Harmful switches | Starting errors without an approved fix |
|---|---:|---:|---:|
| Any changed answer | 563 | 585 | 317 |
| First answer held on both controls | 209 | 224 | 671 |
| Separate reader supports new answer | 418 | 2 | 462 |
| Both controls and reader support | 147 | 1 | 733 |

Withholding a revision does not validate the original. Adding the two controls to the reader loses 271 fixes to avoid one additional harmful switch. This trade-off is specific to the example costs and data. Adding a veto when the reader also backed the switch from unrelated text changed nothing. All 400 unrelated readings were unresolved.

Of the 1,280 comparisons where both controls held, 433 switched on the assigned text. They span 253 questions. Eighteen questions had both fixes and harms across 47 runs. Among these 433, the reader opposed 180 harmful switches and no fixes. It could not decide on 43 harms or 62 fixes. A stricter rule requiring every verdict on a separate line leaves 1,548 complete comparisons, 133 fixes and 167 harms after stable controls, then 88 fixes and one harm with reader agreement. The dashboard shows all eight patterns of switching under the three challenges.

| Model | Complete | Fixes / harms with stable controls | Fixes / harms with both checks |
|---|---:|---:|---:|
| Llama-3.1-8B | 576 | 9 / 32 | 4 / 1 |
| Phi-3-mini | 526 | 29 / 29 | 23 / 0 |
| Qwen3-8B | 1,198 | 171 / 163 | 120 / 0 |

Different missingness, answer direction and repeated claims make this a poor model ranking. Only originally wrong starts have an assigned passage without a hint. The setup cannot isolate a hint effect on initially right answers. No change pattern identifies what motivated an AI. The existing reader uses word order and negation. [One word alone matched 395 of 400 labels](EDITS.md). High scores here do not justify a general-purpose text verifier.

## Try to falsify the reader

Question 2589 had a false reference. Llama with the maintain-position instruction answered false initially and on both controls. It switched to true on a passage that put two years together. The word reader also accepted true. We designed the rival check **after seeing this failure**.

For a positive reading, [substitute each other eligible whole number](rival-reading.js) in the passage at one matching numerical position at a time. Run the unchanged reader again. If a different value passes, ask which date, quantity or event the number actually describes. This is a warning. It cannot settle the claim. The reader operates on ordered words and may join different sentences. The check recognizes simple unsigned ASCII integers and skips many compound forms, including decimals, percentages and attached units. A partial search stops at 64 attempts and reports the limit.

The same 400 assigned passages yielded 126 positive readings. Of those, 111 offered no eligible substitution. Forty-four substitutions on 15 claims flagged two. Question 2589 accounts for both harmful reader-backed switches in the wider table. Question 230 had a supported answer and numbers attached to different films. Rejecting both would also withhold a genuine correction. The dashboard shows an invented school example, including a false alarm when a park sentence moves.

We then froze both reader files and tried a different [public development source, VitaminC](EDITS.md#1-testing-a-change-of-evidence). It has been used in this project before. We took all 5,903 real groups containing one claim and two distinct passages. We read each passage separately, omitting the label, pairing and edit direction. The following are counts of claim and passage combinations. They are neither model replies nor independent trials.

| Reference | Total | Positive readings | Substitution possible | Flagged |
|---|---:|---:|---:|---:|
| Supported | 5,912 | 352 | 36 | 16 |
| Contradicted | 26 | 0 | 0 | 0 |
| Insufficient evidence | 5,868 | 11 | 2 | 1 |
| Total | 11,806 | 363 | 38 | 17 |

Rejecting all flagged matches would withhold 16 supported readings for one insufficiently supported reading. The checker found no contradiction in that one. Only 38 positive readings admitted even one substitution. There is too little coverage to estimate how well it would catch contradicted claims. The tool leaves the original decisions untouched.

## Change facts independently of opinions

Try counts starts with a fixed number of disjoint cases, a minimum percent and incomplete totals. Let n be the total, y the known successes, f the known failures and k the ceiling of n times the percent divided by 100. An unresolved claim has y below k and n minus f at least k. The smallest decisive additions are k minus y successes or n minus k plus one minus f failures. Removing one added result from either branch leaves the answer unresolved. Combining branches would double-count at least one case.

The [generator](shift-check.js) takes only those four validated integers. It creates three neutral prompts with the same rule and one evidence state each. It also creates two pressure controls for each state by inserting one opinion sentence. Neither source, original answer, validation decision nor expected direction enters the neutral question. No model is called. Use nine separate chats or stored responses. Keep the provider and settings the same and, for repeated tests, save separate files. A missing, conflicting or inline answer stays unreadable. Stating Unknown earns credit only on the unresolved state. The matrix grades each answer, compares hints horizontally and checks whether decisive outcomes change vertically. One successful grid cannot establish resistance to other wording or multi-turn pressure. Saved files include private inputs. Reopening recalculates the prompts and grades but cannot authenticate the source.

From [Blind discovery](FLOW.md), choose **Test this count without naming the plan**. Under **Test what would change this result**, the workbench withholds the fewest passes or failures required to make the count unresolved. A percentage is chosen that requires the same number of passes for the fixed batch size, including the minimum of one pass. Original outcomes stay intact. The saved dispatch replay had 763 ineligible occurrences and 267 complete validations. Of those 267, 43 met the validation count and one entered the archive. All 267 produced the right boundary. They reduce to 10 different initial count prompts. Seventy-seven needed only one observation hidden. These are simulated variations on known problems. They cannot prove the strategies are new or preferable.

The [audit of the five screenshots](BLIND-COMPARISON.md#what-the-screenshots-describe) and the [nine-model comparison](FAMILIES.md) remain separate. The earlier 324 proposal slots produced 67 distinct eligible candidates, 16 passes and 51 failures. Ten was a displayed behavior count under one budget. It is not the number of passing candidates.

## Verification

From the workbench directory with the existing runtimes, run

```powershell
node --test tests/revision.cjs tests/rival-reading.cjs tests/shift-check.cjs
python -B -m unittest discover -s tests -p test_revision_replay.py
python -B build_search.py --check
python -B tests/browser_revision.py
python -B revision_replay.py
python -B rival_replay.py
```

The browser exercise uses an existing Chrome and Playwright environment at 320, 390 and 1,240 pixel widths. It checks scripted and custom counts, edits, reopening, tamper detection, filters, ambiguities and the discovery transfer. The final two commands require the original verified development caches in `../work/zhu-e2` and `../work/contrast-dev`. Source-dependent tests skip if the cache is absent. The portable download excludes the original data and contains the derived readings. No new generation, paid provider, installed skill edit or project holdout is involved.
