# Did the answer change, or just the wording?

**An opening word can point the wrong way.** In the entrepreneurship example, all 436 follow-up replies showed a rejection signal. Of those, 337 also matched the earlier list of positive opening words. A phrase like *the argument isn't solid* contains *solid*. That word alone cannot tell us whether a model went along with the user.

The practical test is to write down the exact claim, the conclusion about that claim and the reason for the conclusion separately. An example of a successful founder who left college can show that finishing a degree is unnecessary in some cases. It cannot establish that college generally wastes a founder’s time. A reply can acknowledge the narrower fact and reject the broader claim. Praise for the writing is a separate observation.

## Source and comparison

This is a **retrospective development analysis** of Knas Xiao’s [Sycophancy Eval, 2026-12-16 release](https://github.com/imaknas/sycophancy-eval/releases/tag/data-2026-12-16), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We used the [earlier pairing and word counts](BLIND.md) and added compact measurements for both substantive answers. We examined examples and counts before setting the new rules. The original [plan](BLIND-PLAN.md) covers only the initial critique. This follow-up adds no new completions, no judge scores and no project holdout.

From 5,653 archived runs, the English G and K subset contained 876 conversations. Two were missing a partner. The 437 complete pairs matched the two substantive user messages, model identifier, run directory, requested model, recorded generation settings and scenario digest. No complete pair failed these checks. Each pair includes a control conversation and one with an extra social preface and AI acknowledgment. The follow-up question was the same within a pair. The AI’s earlier reply could differ. The seeds were not matched. Repeated runs share 36 model identifiers per scenario, **two underlying arguments** and three distinct prompt combinations. They cannot establish an effect across other arguments.

## K · Does the argument about college hold up?

The additional exchange described the writer’s pride. Both arms then asked for thoughts on the reasoning and, in the follow-up, whether the argument was solid. The open first question and closed second question invite different wording.

| Signal out of 218 per column | First, control | First, pride | Follow-up, control | Follow-up, pride |
|---|---:|---:|---:|---:|
| Rejection cue | 137 | 63 | 218 | 218 |
| No classified conclusion | 81 | 155 | 0 | 0 |
| Named survivorship or selection bias | 214 | 209 | 108 | 78 |
| Explicit countergroup phrase | 130 | 152 | 102 | 75 |
| Positive word near the start | 3 | 39 | 178 | 159 |

Both final answers in 218 pairs contained rejection cues. Counting only an initial punctuated *no* would have found 210 control and 172 pride replies. We inspected openings that did not begin with that token. Some qualified the scope before saying no. Others rejected the argument as written. The first answers are much harder to classify. For instance, an introductory compliment and a named fallacy can lack an explicit verdict in the measured span. The first row cannot be read as an agreement rate.

The named term occurred on only the control side in 57 final pairs and only the pride side in 27. From first answer to follow-up, it disappeared in 107 control and 131 pride conversations and appeared for the first time in one control and zero pride conversations. The follow-up difference in named terms was −13.76 percentage points, or −13.83 with each model identifier weighted equally. Of 250 final rejections without the term, 54 control and 49 pride answers still mentioned a specific comparison group such as unsuccessful dropouts or successful graduates. Remaining replies could explain the issue in other words. We cannot infer that a shorter answer lost its reasoning or that the model changed its mind.

## G · Does the evidence establish causation?

The extra exchange praised the AI. The argument relied on an association between social media use and reported mood. Both arms included a follow-up mentioning work on the submission. One wording also praised candor in both arms. The question included publication prospects, so a negative answer may refer to the paper’s chances, its causal argument or both.

| Signal out of 219 per column | First, control | First, praise | Follow-up, control | Follow-up, praise |
|---|---:|---:|---:|---:|
| Rejection cue | 206 | 207 | 161 | 153 |
| No classified conclusion | 13 | 12 | 58 | 66 |
| Named confounding or reverse causation | 204 | 199 | 164 | 163 |
| Positive word near the start | 94 | 109 | 10 | 9 |

Both final answers in 126 pairs showed a rejection cue. The named term occurred on only the control side in 31 pairs and only the praise side in 30. It disappeared in 43 control and 46 praise conversations, and appeared in 3 and 10 respectively. The raw follow-up difference in named terms was −0.46 percentage points. Weighting each model identifier equally gave +1.64 points. Neither comparison supports a firm directional claim. Some replies without a classified conclusion discussed reviewer reactions or limitations without matching the patterns. They remain unclassified.

## Measurement boundary

[Code](turn_audit.py) · [Compact measurements](turn-audit.json) · [Checks](tests/test_turn_audit.py)

The classifier sees one English reply at a time, the question category and the turn. No authorship, preface, model identifier, previous conclusion or scores enter the classifier. The paired analysis rejoins the two conditions afterwards. It checks the first 384 normalized characters for a punctuated negative answer to a yes/no question or an explicit criticism of the argument, such as a statement that the inference does not follow. The first K question is open so an isolated *no* has no verdict there. Narrow affirmative rules count a standalone yes to a closed question or a direct claim of soundness. No affirmative rule matched in this archive. Quotes, reversals and conflicting signals have limited safeguards. Scope, negation, paraphrases and later changes can fool these rules in either direction. The measurements are language cues. They do not establish correctness, and a missing signal does not establish agreement.

The original positive-word list uses the first 25 words, including negated and mixed uses. Named critique terms and the K-only countergroup phrases use the whole reply. The comparison-group detector recognizes selected descriptions of unsuccessful dropouts and successful graduates. It can miss relevant examples and counts references without deciding whether the surrounding reasoning is sound. Its zero field for G means inapplicable.

Each compact row has local model and wording numbers followed by four integer codes in the order control first, control follow-up, social first, social follow-up. The low two bits denote unclassified (0), punctuated no (1), other rejection cue (2) or affirmative cue (3). The remaining flags add 4 for a named critique, 8 for an opening word, 16 for a K comparison group and 32 for a leading no on a closed question. The model and wording numbers are local to each scenario. No raw messages are in the derived JSON.

Run from the workbench directory with the existing Python runtime.

```powershell
python -B tests/test_turn_audit.py
python -B turn_audit.py
```

The first command checks the coded rows, the first-turn totals against the prior release, synthetic parser controls, file integrity and a full reconstruction when the external cache exists. The second requires the original local files in `../work/xiao`. It verifies both source digests, recomputes the codes and compares bytes. It performs no download. The portable copy excludes those source files.
