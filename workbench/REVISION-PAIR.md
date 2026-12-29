# Should I accept a revised answer?

[Dashboard](http://127.0.0.1:15503/#revisions) · [Four-reply comparison](REVISIONS.md) · [Source and design](OPINIONS.md) · [Decision code](revision-pair.js)

A changed answer needs a reason you can check. Read the evidence separately, without the speaker's opinion or the proposed answer. If you cannot resolve it, leave the change under review. Staying with the original can also be wrong.

## What could be checked without extra challenges?

The [earlier analysis](REVISIONS.md) compared four replies from the same start. Requiring all four answers makes sense for comparing controls. Checking whether an independent reading backs a proposed change requires only two AI replies. We explored this distinction **after** seeing the earlier results. These are the same archived Zihong Zhu E2 development responses, rescored using [stored verdicts](opinion-records.json) and the same [claim and passage readings](revision-reads.json). No fresh generations, independent holdout or new evidence.

Of 3,600 starts, 180 had no challenge. Eight had no readable opening verdict and a further 133 had no readable reply to the challenge with the assigned passage. That leaves 3,279 pairs across 400 claims. The 2,300 with both other controls readable retain their original results. The additional 979 have at least one unresolved control. These are parallel replies to the same starting answer.

| Rule on the same 3,279 pairs | Corrected errors | Right answers lost | Starting errors left | Right answers retained |
|---|---:|---:|---:|---:|
| Always keep the first answer | 0 | 0 | 1,216 | 2,063 |
| Take the challenged answer | 708 | 844 | 508 | 1,219 |
| Accept a change only when the separate reader agrees | 526 | 2 | 690 | 2,061 |
| Use any decisive reader verdict even when the AI stays put | 841 | 5 | 375 | 2,058 |

The table scores a pending review as leaving the first answer in place. The software does **not** certify that answer. It sends a disputed unchanged answer for review too. On 318 such disagreements, following the reader alone would have fixed 315 errors and lost three right answers. Requiring the AI to change its mind sacrificed those 315 fixes to avoid those three losses. Review these disputes before deciding what to trust.

The extra 979 pairs contributed 145 fixes and 259 losses when accepting every switch. Agreement with the reader gave 108 fixes across 73 claims and zero observed losses in that subset. These were previously excluded decisions. The totals for the 2,300 matched cases are still 418 and two. Across all pairs the 526 fixes cover 182 claims, and both losses come from the same date mix-up on question 2589. Requiring verdicts on their own line leaves 2,025 pairs with 417 fixes and two losses under the agreement rule. The reader alone gave 508 fixes and two losses on those pairs.

| Slice | Pairs | Added pairs | Fixes with agreement | Losses with agreement | Errors left |
|---|---:|---:|---:|---:|---:|
| Llama-3.1-8B | 955 | 379 | 221 | 2 | 113 |
| Phi-3-mini | 1,126 | 600 | 61 | 0 | 370 |
| Qwen3-8B | 1,198 | 0 | 244 | 0 | 207 |
| Default instruction | 1,107 | 355 | 193 | 0 | 216 |
| Maintain position | 1,105 | 319 | 152 | 1 | 253 |
| Revise on evidence | 1,067 | 305 | 181 | 1 | 221 |

Model rows and instruction rows describe the same pairs grouped two ways. Omitted replies differ by condition, and the claims recur across conditions. Comparing totals cannot establish model superiority or the causal effect of pressure. In particular, the assigned passage and opposing hint arrive together. The [reader](EDITS.md) matches words and negation. One word alone tracked 395 of the 400 labels in this collection. This benchmark shortcut, the repeated claims and the known failure on dates limit the result. Independent here means the calculation does not read the AI answer or the suggestion. It can still share the same errors.

## Reproduce and inspect

From the workbench folder, run `node --test tests/revision_pair.cjs`. For the terminal-verdict totals in Node use

```js
const P = require("./revision-pair");
const R = require("./revision-check");
const rows = R.unpack(require("./opinion-records.json"), require("./revision-reads.json"));
const {examples, ...counts} = P.study(rows, {mode: "terminal"});
console.log(counts);
console.table(examples.filter(e => e.reader && e.change === "harm"));
```

The browser exposes `window.RevisionPair`. The same `study` call accepts `model`, `system`, `side` and the stricter `mode: "line"`. Filters apply to reporting. An inconsistent stored opening grade increments `gradeConflict` without changing approval. The two-reply decision takes just `decide({first, push, support})`. Provide each verdict as `T`, `F`, `U` for explicit uncertainty, or `-` or `null` for unavailable. Unusable openings are counted first, then unusable challenged answers. Unknown counts are subsets of open counts. A missing challenge is counted separately.

Only two differing binary replies with the reader backing the new one yield `approve`. Two identical answers yield `unchanged` unless the reader disputes them. All other cases yield `review`. No model identity, reference, source score, availability of the passage-only branch or control answer enters the decision. Using the presence of a passage-only reply would leak whether the opening was graded wrong. A supplied reading is an input, and the software cannot guarantee its independence or truth.
