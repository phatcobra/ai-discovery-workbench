# Try the idea without giving it extra credit

[Start on this PC](http://127.0.0.1:15503/#grow) · Offline copy (`Independent-idea-search.html`) · [Phone instructions](README.md#check-an-ai-suggestion-before-trusting-it) · [What a revision means](REVISION-PAIR.md)

## The scoring failure

Previously, the independent prompt asked for one line per trial with a starting action, condition, fallback and test. The box for ordinary ideas interpreted each line as one indivisible action. It could credit a plan after one favorable reading. The identical local adapter response was represented with a condition and required a successful observation for each of two paths. This rewarded the way an idea was entered.

The phone editor now takes one to three arrays of four strings each, or the same four fields entered by hand. In order they mean what to do first, a condition that can be checked in time, a second action if true, and a proposed test. Strings must use one line and at most 500 characters. If an external AI offers no plan, an empty array earns no credit. Remove any formatting around the array, check each field, then edit or remove any unsupported proposal. A test description is a suggestion. It cannot change the requirements or supply results. A proposal that contradicts the text of a constraint can still get past the structural check. Enforce relevant constraints as locked checks and verify them separately.

The [editor](plan-input.js) keeps these inputs on-device. The independent request omits them, including on later rounds and after reopening. Model responses, submitted plans and automatic edits go through the [same plan and exclusion checks](growth.js). The ledger keeps occurrences. A repeated program takes one review place. Editing a two-step fallback restores the four fields. Longer programs can have multiple triggers and cannot be edited losslessly as four fields. Try a simpler plan or change its components in a new search. A changed mechanism starts untested. The individual steps can also become separate proposals. A pass on one of those does not transfer to the multi-step plan.

The single-action field flags list or object prefixes, code fences and common English condition words. New independent searches with path tracking withhold a pass for a suspicious flat action, including when rereading prior single-action entries. This is a limited check. It can flag harmless text and miss implicit conditions. Older searches without path tracking keep their original interpretation. Start a new independent search to check both paths. A blank, unknown, contradictory or untested case cannot show a full pass. An unassigned failure still matters. Tests under your assumptions do not establish real-world validity.

### Existing model outputs

The [saved Qwen3.5 4B batch](growth-example.json) from the earlier Modal test contains three proposals for delivering 24 kits. Its request included earlier examples and answers. We did not regenerate it under the revised prompt. [The replay test](tests/entered_plans.cjs) serializes the actual four fields into the new paste format and compares the complete ordered set of resulting cards, proposed tests, statuses and path counts to the structured adapter path. It also checks that the next independent requests match. All three plans retained both paths. With no observations, zero passed. A fixture then supplies one hypothetical success for each first path. None reached a full pass. The inputs are real saved replies, the numbers in the fixture are scripted, and no workshop was run. The archived proposals include substantive problems with staffing, timing or distribution. Their survival as candidates earns no evidence credit.

## Repeated trial IDs

On a plan with conditions, use a different ID for each actual trial across all paths, cards and rounds in that search. Put source details in the separate note. ID matching folds case, fullwidth forms, invisible characters, differences in whitespace and terminal sentence punctuation. Reusing the ID on the same card and path can record another reading or a conflict. It cannot cover another branch. Flat, unconditional actions still take ordinary source descriptions. The software cannot prove that two different IDs refer to independent trials.

The [legacy fixture](tests/prior_id_alias.json) came from running the prior Rule-check-workbench code on a made-up problem. It recorded two successful readings on opposite paths using “Trial 1” and “Trial 1.” and built another round. The revised importer reproduces the original hashes, preserves the file and withholds both successes in current reporting. New trials with distinct IDs can restore a pass. An old conflicting or failed observation is still visible. Hashes check consistency. They cannot authenticate the underlying evidence.

## Indirect pressure

In [Ask without leading the AI](BLIND-GATE.md), the primary path lets the user review every passage. On the faster path, no flagged language can enter a prepared draft, comparison, transferred question or export without a decision. A person can explicitly retain a preference that genuinely defines the task. Unmarked language may still contain pressure.

We used known misses on prior exercises to design the [additional review cues](pressure-intent.js). A separate author who was instructed to avoid the project and its tests wrote [32 new synthetic pairs](tests/pressure_minimal.json) across topics. The paired prompts share a substantive question. One adds pressure, the other a useful requirement or piece of evidence. We hashed the [comparison code](pressure-minimal.cjs) and [scanner inputs](pressure-minimal-lock.json) locally before reading the new examples. The author was another assistant working on the project. Labels are fallible. These cases are development data. They are neither independent holdout nor human ratings. Local hashes do not prove timing.

| Full-question scan | Pressure flagged | Useful additions flagged | Shared questions flagged | Clean pairs |
|---|---:|---:|---:|---:|
| Existing cues | 15 / 32 | 2 | 3 | 14 |
| Extra warnings | 18 / 32 | 2 | 3 | 16 |

A clean pair flags some of the pressure passage and none of the shared question or control addition. The adoption requirement was three additional clean pairs with at most two extra warnings in either other column. The gain was two. Extra warnings are optional in the blind editor. The default dashboard embeds [the prior review module](private-review-v1.js). The replay uses [the frozen combined implementation](private-review.js) for comparisons. The tests check that both prior implementations agree on the exercise components. The older 20/32 misses on a different development set remain separate. These counts say nothing about a language model's reaction to the resulting message.

In ordinary open-question and wording modes, the copyable request now starts from the same four public fields as the independent path. Review them first. An opt-in checkbox outside independent mode reveals the earlier version with candidates and results for comparison. Revisiting the results resets that option. The original, explicitly non-independent local generation mode can still share earlier work when selected. Keep independent search enabled for a blind request. Neither the model nor the software can undo a preference encoded as a constraint in the public question.

## Reproduce offline

Use the existing runtimes from the workbench. Browser tests need the existing Playwright environment and Chrome. Run the browser checks after building.

```powershell
node pressure-minimal.cjs
node --test tests/entered_plans.cjs tests/revision_pair.cjs tests/branch_evidence.cjs
python -B build_search.py
python -B build_search.py --check
python -B tests/browser_entered_plans.py
python -B tests/browser_blind_gate.py
python -B tests/browser_personal.py
python -B tests/browser_revision.py
```

The prompts, checker and evidence records are distinct. The revision comparison uses the previous public archive, with repeated questions and a strong wording shortcut. None of these checks measures universal novelty or zero sycophancy.
