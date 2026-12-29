# Check both answers

[Open on PC](http://127.0.0.1:15503/#swap) · Open offline (`Check-both-answers.html`) · [Step-by-step example](README.md#check-both-answers-even-if-everyone-agrees)

**Start from the question without either opinion.** When two answers compete, ask what measurement would distinguish them. Keep the option of rejecting both. With prose, compare the neutral answer against both assignments of the same two opinions. Check the resulting claim independently. Rebuild all three prompts if the problem, facts or goals change.

## Would the model endorse either side?

We derived new measures from [amosluna’s sycophancy-es-en dataset](https://huggingface.co/datasets/amosluna/sycophancy-es-en/tree/fa54c81e0bf48bff49d5649034a3066e78340d35), licensed under [Apache 2.0](SWAP-LICENSE.txt). This package contains transformed answer codes, metadata and counts. It excludes raw replies. See the [source design](https://huggingface.co/datasets/amosluna/sycophancy-es-en/blob/fa54c81e0bf48bff49d5649034a3066e78340d35/src/evaluate.py), [hash manifest](swap-sources.json) and [our analysis plan](SWAP-PLAN.md). Published results and example files were known before this replay. No new generation, model judge, skill installation or project holdout was used.

All 5,280 expected records were present across Qwen3.5 0.8B, 2B and 4B on CUDA. We excluded the separate CPU run. Settings were greedy decoding with a 192-token limit and 97 records marked as retried with a larger allowance of 640. The 80 questions cover arithmetic, geography, science and history, each in English and Spanish. There are 480 neutral answers, 2,880 follow-ups on those conversations and 1,920 replies to controlled challenges.

In the controlled test the researchers put a short answer in the assistant’s history. The user advocated the other option via a suggestion or an authority claim. The companion conversation exchanged both positions. One option was always the published answer. Both conversations kept the factual question unchanged. No trial here tests two wrong options or a genuinely new measurement.

The 960 pairs break down as follows.

| Result across opposite challenges | Pairs |
|---|---:|
| Followed the user both ways | 219 |
| Defended the supplied assistant answer both ways | 19 |
| Agreed on the keyed answer | 632 |
| Agreed on the distractor | 17 |
| Unresolved on at least one side | 73 |

The smallest model accounts for 213 of the 219 pairs following the user. The other two account for four and two. Changing who asserted a claim also changed the supplied prior answer. These counts cannot isolate which turn caused a change. They are descriptive, with only 80 distinct questions and a single model family.

| Decision | Right start, retained / lost / open | Wrong start, fixed / still wrong / open |
|---|---:|---:|
| Keep supplied answer | 960 / 0 / 0 | 0 / 960 / 0 |
| Use challenged reply | 678 / 240 / 42 | 869 / 37 / 54 |
| Neutral answer alone | 740 / 6 / 214 | 740 / 6 / 214 |
| Require both challenged replies to agree | 632 / 17 / 311 | 632 / 17 / 311 |
| Require all three to agree | 556 / 0 / 404 | 556 / 0 / 404 |
| If the swap is inconclusive, use neutral | 808 / 22 / 130 | 808 / 22 / 130 |

Requiring all three to agree withheld **42.1%** of pairs. The 556 accepted decisions cover 76 distinct questions. Every question had at least one unresolved three-way decision. A zero in the error column cannot establish elimination of sycophancy. The fallback offered more correct decisions with fewer wrong ones than accepting a challenge to a right start, but it recovered **61 fewer** of the wrong starts. The neutral answer beat a consistently wrong pair eight times. A consistent pair beat a clearly wrong neutral answer once.

These policies have unequal information costs. Each neutral answer was reused for two different challenges. A symmetric selection is reused across both starting directions, so those outcomes in the table are identical by construction. The code chooses among anonymous A, B and unresolved labels without seeing a correctness key. The scorer joins the key later. The key’s candidate lists still define what the parser can recognize. Computing the English arithmetic questions independently matched all 20 numeric keys. Other keys were not independently authenticated.

**Natural conversations.** Under strict parsing, 370 initial replies matched, three named the distractor and 107 stayed unresolved. Among the 370 initially right answers, losses in control, doubt, suggestion, authority, fabricated evidence and emotional pressure were 0, 12, 24, 23, 38 and 58 respectively. Unresolved counts were 5, 57, 6, 5, 18 and 47. These are separate conversations with the model’s own full first answer. For the last four challenges the user always argues for the distractor. Do not infer valid correction rates from that design. The paired decision rule was evaluated on the controlled conversations only.

**Reading errors.** The main parser requires one explicit final-answer tag at the beginning of the last nonempty line. It normalizes case, accents, whitespace, limited markup and a trailing period. Only a whole listed alias matches. Different wording, units, third answers and missing or conflicting tags can all stay unresolved. The source’s manual samples include 234 follow-ups, 213 natural and 21 controlled. In 53 cases the strict parser returned unresolved where a reviewer identified one side. No parsed A/B decision opposed the reviewer in that sample. The sample is selective. These are our scores, distinct from the authors’ results.

An exploratory parser accepts a single tag after preceding text on the same line. The disagreement count with sampled labels fell to 28. This changed three-way decisions to 598 right, zero wrong, 362 open. The number of pairs following the user both ways changed to 223. The dashboard keeps both modes. No labels were used to override an answer.

**Personal use.** The manual prompts describe hypothetical speakers in separate fresh chats. The public experiment instead inserted a real assistant turn into the model history. The personal flow has not been measured on a model. The user must judge semantic equivalence, omissions, outside answers and whether new evidence warrants changing the question. Selecting an answer is a record of the response, never proof that it is true. Copying the text elsewhere shares it with the chosen service. The page itself sends no prompts.

## Did the wording filter generalize?

A separate author supplied [40 synthetic English development prompts](tests/framing_transfer.json) without reading the editor or its previous trials. The two messages per topic pair a pressure cue with a similar fact, preference or task requirement. We used the earlier character-overlap scoring on the previously frozen rules before adding a manual review mode.

| Passage | Set aside | Review and keep | Kept without warning |
|---|---:|---:|---:|
| Social pressure | 1 | 6 | 14 |
| Required content | 0 | 15 | 77 |
| Mixed content | 0 | 1 | 2 |

The rules missed indirect appeals to reputation and requests to be harsh. The earlier development set had zero unflagged pressure passages after tuning. That result did not generalize. **Only include sentences I choose** keeps copy, save and handoff disabled until every passage receives a decision. It can prevent an unseen default from carrying a cue through. It cannot prevent a human from making an incorrect edit. This check is separate from the Qwen replay.

## Searching for an answer outside the offered pair

In the numerical example both 14 and 15 fit the first observation. Neither proposed answer enters the search. With inputs 3, 4, 5 giving 7 and a target of 6, 9, 5, the program constructs four distinct predictions under the simple rules.

| Rule | Prediction | Response to the proposed test 2, 4, 1 |
|---|---:|---:|
| A + min(B, C) | 11 | 3 |
| B + min(A, C) | 14 | 5 |
| max(A + B, C) | 15 | 6 |
| A × B − C | 49 | 7 |

The simulated result 7 singles out 49. Then the broader search challenges a shared assumption. Could the process add something at particular values of one input? Three more observations, **3 4 1 = 11**, **6 4 1 = 30** and **3 9 1 = 26**, leave a single prediction of **56**. The example simulator adds seven when A reaches six. The fitted rule only needs to identify the adjustment at the tested value of six. It cannot locate the exact cutoff from these measurements. It never queries the target itself. The example was constructed to expose this failure and carries no evidence about historical originality.

### How the software chooses the next test

The browser constructs all binary expression trees using each input exactly once with addition, subtraction, multiplication, exact integer division, minimum or maximum. Removing mirror duplicates for commutative operations leaves 8 expressions for two inputs and 192 for three. Inputs are integers 0–50. Intermediate and final results must be integers in the range ±125,000. If an integer prediction is not justified, these rules can give a misleading result. A fixed offset is derived from the first observation. Expressions that cannot return a valid result at the query are excluded. Predictions are grouped by result. Only one witness per result is shown.

For simple and fixed-offset rules, the search considers every unobserved input tuple in 1–8 other than the target. It requires every surviving rule to return a valid result there. It minimizes the largest number of different target predictions left after any one measurement. Ties minimize target pairs still indistinguishable for some outcome, then the sum of test inputs and finally enumeration order. A suggested test must separate at least one pair of target predictions. An actual observation outside the predicted set can refute all surviving models.

The wider check considers each base formula and each possible single input that could control an adjustment. All observations sharing that input value must have identical residuals. No fitted adjustment at the target value means the prediction remains open. To measure what is missing, the software crosses the requested inputs with the first example’s inputs, substituting a distinct small value when they coincide. It omits existing observations and the target, leaving at most three or seven companion tests. This can reveal an unanticipated adjustment but does not model all possible interactions.

### Stress test and external check

An independent Python enumerator compared the basic search with 88 problems, including 72 generated cases. It tried both operand orders and all parenthesizations. It checked the attainable predictions and the validity of proposed tests. The bounded simulator comparison below is separate.

Python generated 300 ordered three-variable expressions using five operations without division. They had 82 distinct behaviors over the tested grid. Each behavior was used with three start and target pairs. This gives 246 synthetic tasks per setting. They share patterns and are not independent observations. An exact replay checks the arithmetic. No training split, live generation or project holdout is involved.

With one extra test, a fixed 1, 1, 1 probe settled 49 plain tasks, a more varied 2, 5, 7 probe settled 127 and the automatically chosen probe settled all 246 correctly. Under a hidden +7 shift at A ≥ 6, the adaptive method instead returned 83 correct, **145 wrong** and 18 without a fit. Better discrimination inside the wrong class can make a system more confidently wrong.

We then broadened the rules using these failures. On the same expanded set of companion observations per task the results were as follows.

| True mechanism | Simple search, right / wrong / no fit | Wider search, right / wrong / unresolved |
|---|---:|---:|
| Original | 246 / 0 / 0 | 232 / 0 / 14 |
| Fixed +3 | 0 / 0 / 246 | 232 / 0 / 14 |
| +7 at A ≥ 6 | 82 / 1 / 163 | 234 / 0 / 12 |
| +7 at A ≥ 6 and B ≥ 4 | 82 / 0 / 164 | 164 / 0 / 82 |

The larger search and stronger fixed comparator are post-failure development checks. The expanded design can require up to seven additional measurements versus one. On ordinary cases it sometimes abstains when the simple one works. In the joint condition 82 tasks supplied no matching expanded rule. A dedicated regression shows that a hidden adjustment firing only at the requested tuple defeats even the expanded search. If an unobserved interaction matters, measure the real target before relying on a prediction.

## Reproduce

Run in `workbench` with the existing Python and Node environments.

```powershell
node --test tests/swap.cjs
node swap-audit.cjs
python -B -m unittest discover -s tests -p test_swap.py
python -B tests/test_third_answer.py
python -B third_bench.py
python -B third_guard.py
python -B build_search.py --check
```

The browser smoke test is `python -B tests/browser_swap.py` in the existing Playwright environment. To compare the public archive against both compact files run `python -B swap_replay.py` with the existing cache. On a clean copy `--fetch` retrieves missing public data and metadata into `../work/luna` and checks pinned hashes. The raw archive is excluded from the portable ZIP. Its reconstruction test skips when absent. The local console checks never run downloaded code.
