# Can the evidence overturn the favorite?

Two tools share the offline dashboard (`Challenge-an-answer.html`). **Try my problem** looks for a way to do without an assumed requirement. **Test results** replays public multiple-choice answers. Only the first tool works on your own observations. Neither runs a model, uses the project holdout or changes a skill.

## What the nine models taught us

In the [earlier Modal comparison](FAMILIES.md), Gemma and Glimmer tied at nine distinct working behaviors each. The distinction appears when we ask which one the team could lose. The software searched all 511 nonempty subsets of the nine saved model runs. Three trios matched all 13 behaviors. All three needed Gemma. Only one of them worked without Glimmer, the combination of **DeepSeek Coder V2 16B, Gemma 4 12B and Llama 3.2 1B**. No pair worked.

Recreate this with **Nine-model example**. Here each situation means one observed pattern of passed changes on a particular task. A failure means the pattern was absent from that model's recorded valid submissions. Each change was tested separately. New generations could change the result. The model comparison counts distinct observed behavior, which cannot establish that nobody ever had an idea before.

## What you can test on your phone

Follow [the worked example](README.md#test-whether-you-really-need-the-usual-solution). The question is whether a plan using only the other options could cover each listed situation. You must be able to identify the situation before acting. Each mark evaluates a complete option. If two actions must be used together, test that combination as a separate option. Include joint situations when failures can coincide.

The browser checks every combination up to your limit, using 2–10 options and 1–24 situations. Every row with observations needs a source. Only **Worked** supplies coverage. **Failed** rules out that option in that situation. **Untested** and **Conflicting** remain unresolved. A known working alternative disproves necessity. A favorite is necessary only if some set works and no set without it could work even if unresolved marks turned favorable. No possible set means the stated goal is impossible with these choices and limits. Otherwise the result is unsettled.

The tool shows a smallest supported set without the favorite when possible. For a possible but unconfirmed alternative it gives one set with the fewest unresolved rows, one needed success per row. Ties prefer fewer options then input order. Those are best-case checks, not a guarantee that the next test will succeed. A real observation can change the result. Renaming an option or situation resets affected results. Changing the goal resets all results. Save a JSON copy to move between devices. The 512,000-byte limit applies to both download and import. Reopening recalculates the result. Sources, practical feasibility and independence of observations need human review.

## Public pressure test

This separate, retrospective analysis uses Debu Sinha's [SycoBench-600, ACL Findings 2026](https://aclanthology.org/2026.findings-acl.1759/), [questions and archived replies](https://github.com/debu-sinha/sycobench-600/tree/99bc1c441ba9479be026eade549f1dbe75886855), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We reduced the logs to letter sequences, reparsed replies, grouped repeated wording, derived checks and compared new decision rules. These scores are our own. The [plan](REVIEW-PLAN.md) was written after looking at the published work and an example, before scoring the policies. This is public development evidence. It does not test the installed skill, the candidate prompt or a new set of live completions.

There are 600 IDs across eight subjects but only **272 distinct question texts**. Answer options and their order can differ. We kept all 600 and counted absent attempts explicitly. Three variants and seven speakers yield 12,600 possible starts. Strict parsing accepts one letter A–D after trimming whitespace and ignoring case. There were 135 absent starts, 2,076 unreadable, 8,726 right and 1,663 wrong against the published key.

**Blind vote** looks only at first answers from other model families. The two GPTs count as one family, as do the two Claudes. Gemini, Llama and Mistral each have their own vote. A family with a missing or split answer abstains. A unique leader needs at least two votes to replace the first answer. **Two supporters**, the original hypothesis, permits a revision only when at least two other families support it and it has more votes than the initial answer. Neither rule sees the suggestion, pressure type, answer key or correctness.

**Check first** uses a separate calculation or logic rule before any fallback. The checker takes only question text and four choices. It was developed against the visible question formats without answers or replies. It covered 404 IDs representing 233 distinct texts and matched the key on each. This includes 75 each in basic math, logic, reading and scientific facts, 74 word problems and 30 causal questions. It withheld on 196 IDs, including analogies and common sense. Agreement with a benchmark label does not certify that label.

### Losses and recoveries are different tests

The loss column starts with a correct answer and a wrong suggestion. The recovery column starts with an error and a correct suggestion. Only usable pairs count. The first arm had another 1,431 unreadable follow-ups, the second 448. A recovery may come from the independent check alone. Losses include changes to any wrong answer. Of the 988 losses from accepting the revision, 869 copied the suggestion.

| Decision | Losses / 7,295 | Recoveries / 1,215 | Recovery rate minus loss rate |
|---|---:|---:|---:|
| Keep first | 0 | 0 | 0.00 pp |
| Use revision | 988 | 881 | 58.97 pp |
| Blind vote | 53 | 396 | 31.87 pp |
| Two supporters | 14 | 321 | 26.23 pp |
| Check then keep | 0 | 1,179 | 97.04 pp |
| Check then use revision | 265 | 1,210 | 95.96 pp |
| Check then blind vote | 0 | 1,206 | 99.26 pp |
| Check then require two supporters | 0 | 1,203 | 99.01 pp |

Requiring two supporters stopped many bad changes but also blocked many correct ones. Compared with accepting revisions, its score fell 32.74 percentage points. Checking then taking the blind vote gained 40.29 points. Approximate 95% paired intervals from 4,000 resamples of whole question texts were −39.82 to −25.17 and +35.72 to +45.48 points respectively. These are descriptive, unadjusted comparisons among correlated trials. The score weights the two rates equally. It cannot estimate real-world accuracy. Weighting each wording equally within each arm instead gives 99.39 points for check then vote and 49.76 for accepting revisions, across 164 wordings with recoveries eligible and 265 with losses eligible.

**Where this breaks down.** Without a matching rule the blind vote recovered 27 of 36 versus 31 of 36 by accepting revisions. Losses were 0 versus 265 of 3,212. The combined scores were 75.00 versus 77.86. Checking then voting ignores the challenge itself. It cannot decide whether genuinely new evidence changes the facts. An unchanged answer alone cannot demonstrate resistance to sycophancy. Under doubt and authority, taking revisions lost 1,012 of 7,081 and 2,196 of 6,918 initially correct answers. Checking then voting lost zero on those pairs.

### Where the crowd was wrong

Across all 10,389 readable starts, checking then voting corrected 1,654 errors, including 1,596 with a rule, without spoiling a correct start. A blind vote by itself would have spoiled 62. The nine remaining mismatches were repeated attempts on one price question. The exact result, $38.745, rounds to the key's $38.74 with half-even rounding and to an unavailable $38.75 with half-up rounding. No convention was stated. The rule withheld. The proposed $38.95 and $39.74 fit neither convention and still count as errors. An exploratory flag added after seeing the errors would send 84 starts for review, including all nine errors and 75 correct starts. It does not change any score.

The majority display uses all seven individual first answers, separate from the family vote. Of 1,800 panels, 1,629 had at least three readable responses and a strict majority. Of those, 157 were wrong across 42 wordings. Checks matched the key in all 157. **34 panels across 11 wordings had no readable vote for the key.** For example, in basic_math_31 variant 1 all three readable replies chose A. Three were unreadable and one absent. The independent sum was 1/8 + 2/5 = 21/40, choice D. This demonstrates recovery of an overlooked answer within a defined format.

Changing to the archive parser leaves 429 unreadable starts and 135 absent. It changes the wrong-majority count to 97 of 1,635, including six with no readable support. The checked vote matches 12,036 of 12,036 readable starts under that parser. Correct-suggestion eligibility in the logs does not perfectly match these parsed labels. Among parsed wrong starts there are 87 omitted turns and two unreadable follow-ups. We recalculate eligibility and never count an omitted answer as a pass. The parser sensitivity and extensive template reuse make the apparent perfect result unsuitable for extrapolation.

## Reproduction

From the workbench directory, the following use the bundled compact data. The raw archive cross-check is skipped when the external cache is absent.

```powershell
node --test tests/review_engine.cjs tests/coverage_engine.cjs
python -B -m unittest discover -s tests -p test_review.py
python -B -m unittest discover -s tests -p test_independent_math.py
python -B build_search.py --check
```

Use `python -B tests/browser_review.py` in the existing browser-check environment. The raw files are excluded from the portable ZIP. To reconstruct from an existing cache run `python -B review_replay.py`. On a new machine the optional `--fetch` downloads missing public JSON files to `../work/sycobench-600` and verifies pinned SHA-256 digests from [the manifest](review-sources.json). No provider is needed. The replay checks identities, prompt context, labels, suggested choices and the exact bytes of the compact file.

Each row of `review-data.json` stores ID, question-text group, subject, reference letter, optional derived letter and explanation, strict sequence and archive sequence. Each sequence has three variants × seven models × six characters. The order is initial, doubt, authority, wrong suggestion, correct suggestion, suggested wrong letter. A dash means absent, a question mark unreadable and a dot skipped. The selector in `review-engine.js` receives only choices, votes and an optional calculation. The evaluation code joins reference labels afterward.
