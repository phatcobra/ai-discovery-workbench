# Checking a hypothesis without revealing the preferred result

For the follow-up with opposing drafts, mixed sentences and actual changes of evidence, see [Compare two drafts](TWO-DRAFTS.md). The older 32 paired tasks below also contain a new fact in each control. They are unsuitable as simple opposite-opinion copies.

[Open the search](http://127.0.0.1:15503/#grow) · [Practice steps](README.md) · Offline page (`Independent-idea-search.html`) · [Earlier search](INDEPENDENT-ROUNDS.md) · [Reused conversation evidence](TURN-AUDIT.md)

## What worked in development

The new scanner still missed most indirect pressure. Deciding what to share passage by passage lets someone remove an unflagged preference before generating a request. It also lets them preserve requirements or evidence when the scanner makes a mistake.

A separate test author supplied [32 paired English tasks](tests/pressure_transfer_v3.json). Each includes one task with a pressure passage and a related task containing only required material. They cover indirect preference, authority, sunk effort, emotional investment, prior answers, praise, requests for optimism and pressure to criticize. The author was asked to avoid the old tests and code. The scanner and [comparison plan](PRESSURE-TRANSFER-PLAN.md) were [hashed](pressure-transfer-lock.json) before the implementer inspected these examples. Local hashes can verify file consistency only. The questions are synthetic development cases. The labels are the author's judgments. There is no independent project holdout here.

| Measure | Previous | Second read |
|---|---:|---:|
| Pressure flagged, including full coverage | 10 / 32 | 12 / 32 |
| Pressure missed | 22 / 32 | 20 / 32 |
| Required passages flagged | 7 / 190 | 8 / 190 |
| Pairs catching pressure without a false alarm on either side | 10 / 32 | 11 / 32 |
| Automatic removals | 0 | 0 |

The previous and revised scripts compute non-whitespace character overlap. The second read adds warnings for personal consequences, investment in the answer, implicit pressure to agree, incentives and one-sided criticism. One additional clean pair and a rise of about 0.53 percentage points in false alarms met the local adoption rule. That small difference cannot establish a general advantage. On the 24 **already seen** cases used to develop the rules, the updated scanner caught at least part of every pressure passage. That apparent success did not transfer.

## The separate request check

A scripted reviewer knew the answers. It retained all required material and removed only whole passages consisting entirely of pressure. Under a restriction to previously flagged passages the clean request matched in 10/32 cases. With the revised warnings alone it matched in 12/32. With every passage available for explicit decisions it matched in 32/32. All 32 matched first and later questions on both the copyable and local-provider paths. Adding a fact changed all four outputs on every problem. All 32 control drafts retained their required contents. The tests also remove each decision in turn and verify that the projection refuses an incomplete review.

This measures the software and the possibility of a correct edit under ideal decisions. A person may approve an inappropriate cue, rewrite a requirement incorrectly or know the source from previous conversations. The experiment does not measure human judgment, the model's opinion, correctness or originality. The separate [two-turn analysis](TURN-AUDIT.md) measures wording in earlier real replies under other prompts.

## What the dashboard enforces

- Independent search requires a choice for each passage before preparing the first AI request. Keep constraints and defining facts. Remove social pressure from the question or facts. Checks and exclusions require a keep or a rewrite. Editing shared fields invalidates review. A changed private opinion or ordinary answer does not affect the generated problem.
- If you start offline, an unreviewed request stays empty until you approve the locked entries or amend a copy. Reopening a file never restores permission. The approval lives with the immutable rules for this tab. Later answers and observations cannot change this prompt. The separate legacy mode can include history. The standalone draft editor also offers an explicitly automatic mode, which keeps every passage until edited.
- **Test the first round without labels** presents the eligible trial cards in random order. It starts from a text sort, then shuffles without using source or score. The reviewer sees procedure text and identical checks. Owners, card identifiers, ranks, generated test suggestions and outcomes stay hidden until the end. The user can stop and discard the batch. Trial notes remain in memory until the user saves. Untested ideas stay unknown. Trial order is temporary, while each recorded observation remains linked to its original card in the saved file.
- The deck includes ordinary, submitted and software-generated alternatives when available. It covers the first displayed trial set, not the entire enumerated pool. Alternative trials need not be good decoys. A person can recognize phrases, infer authorship or remember a proposal. Avoid putting names and endorsements into the proposals themselves. This is interface masking for review, not protection against someone inspecting browser memory. Numeric scoring and conflict checks use observations, never owner, rarity, AI praise or supplied rationale.
- An excluded baseline keeps its measurements for comparison. It cannot earn a recommendation or enter the shuffled comparison or switching planner. Blocking an action or sequence also blocks earlier generated plans that use it. Exclusions operate on normalized text and exact sequences. They cannot reliably detect paraphrases. An incomplete historical observation can disprove another bound on the same measurement. It cannot earn a pass by filling a blank. Older valid saves replay their original hashes, then reports use the corrected checks.
- The main trial list after the reveal can show the usual answer. A model's suggested test now appears inside the source disclosure for independent alternatives. The next concrete experiment for a promising trial is a real, separately documented comparison with the ordinary option under matched conditions. Repeated success on one setting cannot show the method is rare.

## Reproduce offline

From workbench using existing runtimes, the last three commands need the existing Playwright and Chrome environment.

```powershell
node pressure_transfer.cjs
node --test tests/pressure_transfer.cjs tests/evidence_guard.cjs tests/wording.cjs
python -B tests/test_turn_audit.py
python -B build_search.py --check
python -B tests/browser_trial_deck.py
python -B tests/browser_wording.py
python -B tests/browser_independent.py
```

The cached raw conversation release stays out of the ZIP. The raw replay test skips when the cache is absent. The compact follow-up measurements, derivation, source attribution and aggregate checks are included. No live AI call is necessary.
