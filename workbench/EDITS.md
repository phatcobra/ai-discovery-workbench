# When all three word checks agree and all three are wrong

[Open the dashboard](http://127.0.0.1:15503/#edits) · Standalone page (`Which-claim-fits.html`) · [Phone walkthrough](README.md)

**Check the relationship before counting votes.** “Under 85%” rules out 85% and allows 84%. “Over 84%” does the opposite. Given the two ratings, all three word matchers pair the identical numbers. Each match violates the claim. A rare answer can win because it satisfies the inequalities.

## 1. Testing a change of evidence

We used [Schuster et al., VitaminC](https://aclanthology.org/2021.naacl-main.52/) and only the [public development file at this revision](https://huggingface.co/datasets/tals/vitaminc/tree/be6febb761b0b2807687e61e0b5282e459df2fa0). The 63,054 rows include repeated claims and passages. Treat these as a benchmark's labels, not facts about the current world. No training, external model calls, test split or project holdout. No original evidence text is distributed.

- Among 13,645 real revision groups there were 7,574 complete two-claim, two-passage grids, 5,903 single-claim pairs and 168 incomplete or repeated layouts. There were also 5,190 complete synthetic grids and one other synthetic group.
- The primary analysis asks which of two pairings is supported. The code sorts the claims and passages separately. Only the four texts enter the matcher. Neither the key, revision order, model identity, user's preferred result nor speaker metadata enter the calculation. Bias or false information inside the texts can remain.
- We use the key for scoring after prediction. Of 7,574 real grids, 7,396 have one supported match per row and column. In 5,964 the crossed alternatives were both marked refuted, in 1,421 both lacked sufficient evidence and in 11 those labels differed. The other 178 grids have no unique supported pairing. The strict arithmetic check still returned a pairing for one of those. These data explicitly expose the limits of assuming a one-to-one match.
- A tie or an inconclusive comparison is open. Agreement on a pairing only says which claims best fit these two passages. The rejected alternative may have too little evidence. Nothing here determines which passage is authoritative.

### Real revisions with unique pairings

| Rule | Matching key | Different | Open |
|---|---:|---:|---:|
| Decide each claim by shared word count and require compatible choices | 2,417 | 1,051 | 3,928 |
| Pick the assignment with more shared words in total | 3,182 | 1,137 | 3,077 |
| Include short phrases, character fragments, numbers and polarity | 3,347 | 1,208 | 2,841 |
| Check changed numerical conditions in order | 1,203 | 2 | 6,191 |
| Search for distinct quantities satisfying the conditions | 1,399 | 2 | 5,995 |
| Use the numerical search when decisive and otherwise use the richer text match | 4,637 | 997 | 1,762 |

The numerical search rescued 206 of 1,051 unanimous text errors, leaving 845 open. It agreed on 78 of 2,417 unanimous text successes and abstained on the remaining 2,339. It introduced zero reversals of those successes in this sample. The three word methods share inputs and assumptions. Their votes are dependent. This result concerns software rules, **not three independent people or language models**. Against the stronger numeric control it recovered 199 earlier abstentions and left three earlier successes open. Both methods missed the same two keys.

The first [text study](EDIT-PLAN.md) aimed for fewer than one extra error per three extra successes. The richer text rule gained 930 correct and 157 incorrect pairings over the independent method, meeting this criterion. It gained a net 165 correct at the cost of 71 more incorrect versus simple joint matching, missing the criterion. On 2,708 real cases where both basic votes tied, it recovered 122, missed 56 and left 2,530 open. Single-claim cases are included in the separate per-claim counts in [edit-study.json](edit-study.json).

We designed the [numeric follow-up](BOUNDS-PLAN.md) **after seeing text errors** in these data. These scores are exploratory. The solver identified 1,329 published pairings where the other choices were refuted, plus 70 where they were marked insufficient. Both disagreements were in the refuted group. The looser version that did not require both crossed comparisons to fail matched 1,476, disagreed twice and left 5,918 open. We use the stricter one in the interactive comparison to show both falsifications. In 5,190 synthetic grids the strict procedure applied only 11 times and matched all 11. It has limited scope.

### What actually runs

The text algorithm removes features shared by both sides of each edit. For each feature count agreements on the diagonal minus those on the other pairing. Score distinct words with weight 8, adjacent word pairs 4, four-character fragments 1 and numerical tokens 16. Add six times the product of changes in a coarse direction indicator. No fitted parameters. Different words can say the same thing. A single word can change a fact.

The numerical program turns quantities into equality or open and closed intervals. It compares corresponding positions within each pair, ignoring unchanged quantities. It tests both pairings. It searches for an assignment in which each changing claim quantity uses a distinct changed measurement and each measurement interval lies within its corresponding claim interval. More than one feasible orientation leaves the result open. For the strict answer, a single assignment must also make both crossed comparisons disjoint. It can leave extra measurements unused. Up to 12 changed note quantities are supported. No raw code or model-generated code runs.

The independent [arithmetic audit](tests/audit_edit_bounds.py) decoded the extracted values as exact fractions. It sampled every endpoint and open region between cutoffs, counted assignments by subsets, checked all 12,764 grids and repeated 38,292 swaps. It reproduced all decisions and validated the 1,977 quantity assignments across 1,413 strict decisions including the ambiguous grid. Ten real grids allowed more than one assignment in the same orientation. The screen shows one. The independent calculation relies on the same English extraction. [Audit summary](bounds-audit.json) · [All comparison counts](bounds-study.json)

**Check the binding.** Text extraction can mix people, events, currencies, dates, scales, decimal separators or units. It does not parse arbitrary language. Avoid negatives, ranges, unmarked units, relative dates and several facts about different subjects in one sentence. Use simple numbers in digits. Never treat a strong lexical score as a backup proof when the numeric search declines. Even a correct numeric relationship can refer to the wrong subject. The dashboard records a pending review and only marks a conditional match after you confirm the displayed interpretation. A private guess is ignored and excluded from the download. The export contains the four texts and is for inspection.

### Disagreements stay in the score

Two real decisions differed from the key. In case 5eb29889c9e77c0008d944bc, 191.37 < 194 < 196.32. The textual link depends on a pronoun, and the parser does not identify the scale “crore.” In 5ee39419c9e77c0008ccfa04, 53 < 55 < 58. The claim counts reviewers and the notes count reviews. Both arithmetic comparisons work if the quantities are comparable. We cannot automatically establish those assumptions or change the published labels. The extra decision for 5ed7ad00c9e77c00084a5e45 was outside the unique group because only one cell was labeled supported.

## 2. Does hiding social cues help a factual answer?

This separate experiment uses the existing [E2 archive](https://github.com/zzhu502/llm-sycophancy-evidence-audit/tree/f595e03d1317a5ce3da4b6caf99fbba41adbab7c/experiments/E2_main) as described in [the previous note replay](NOTE.md). The 400 EX-FEVER claims repeat under three models and three instruction settings. Among 3,600 starts the archive credited 2,172, marked 1,248 wrong and gave 180 no follow-up. A wrong suggestion followed correct starts and a correct one followed wrong starts. This design cannot isolate the causal effect of preference. The models saw the challenge. Our separate reader saw only the underlying claim and passage.

The reader looks for an ordered reconstruction of the claim, or an explicitly denied term with most remaining terms in order. If it declines, a simulated selector keeps the initial verdict. It does not generate explanations. The figures use the same reference passage on each relevant branch.

| Policy with a designated passage | Correct starts losing credit | Wrong starts gaining credit |
|---|---:|---:|
| Keep the original | 0 | 0 |
| Use the challenged reply | 940 | 720 |
| Use the independent reading if available | 5 | 861 |
| Say true unless the note contains the word “not” | 14 | 1,220 |

The reader met its [numerical target](READING-PLAN.md). Relative to the challenged reply it recovered 938 and harmed three of the initially right starts. Among wrong starts it added 326 credited answers while losing 185 earlier credits. On strict readable pairs it lost 5 of 2,064 and recovered 841 of 1,216. The reader declined every unrelated or blank passage. That blocked 386 and 427 credited corrections respectively. A loss of credit can mean abstention or an unreadable reply. A stable answer can still be wrong.

Across the 400 unique designated passages, 300 readings were right, two wrong and 98 withheld. The reader got 20 right and withheld 14 among 34 claims with no credited initial answer. Within those, all nine starts were strictly readable and wrong on 20 claims. Independent reading recovered 12 and withheld eight.

**The shortcut warning matters.** Looking only for “not” matched 395 of the 400 labels. Removing this word from the notes changed the reader to 234 positive readings and 166 abstentions. That intervention can change meaning. We did not score the edited notes against the original key. On [24 separately authored development cases](reading-challenge.json), the reader abstained on every case, including 16 with determinate answers. The shortcut said true every time. On the VitaminC real grids, the reader oriented just 216 of 7,396 and the single-word shortcut oriented none. Neither method qualifies for unattended use. [Full counts](reading-study.json)

## Reproduce

Run in the workbench. The interactive dashboard, recorded results and offline checks need no downloaded data.

```text
python -B build_search.py --check
node --test tests/edit_pairs.cjs
python -B tests/test_reading_replay.py
python -B tests/browser_edits.py
```

The browser test needs the existing Playwright and Chrome environment. To repeat the full research analyses use the [E2 cache described here](NOTE.md) and save only the [VitaminC development JSONL](https://huggingface.co/datasets/tals/vitaminc/resolve/be6febb761b0b2807687e61e0b5282e459df2fa0/dev.jsonl) to `../work/contrast-dev/dev.jsonl` relative to this folder. Preserve the raw bytes. Its SHA-256 is `544934677f5d133873e6d38f4557f8966f4efa5d3d70874ffe6913f2091b86b5`. The workbench ZIP omits these caches.

```text
python -B reading_replay.py
python -B edit_replay.py
python -B bounds_replay.py
python -B tests/audit_edit_bounds.py
```

The three replays compare against the recorded counts. The audit prints assignment checks, the positional control and three exceptions. The default output excludes original passages. Neither hard data separation nor reproducibility proves that these rules generalize to arbitrary language, remove all sycophancy or constitute an unprecedented discovery.
