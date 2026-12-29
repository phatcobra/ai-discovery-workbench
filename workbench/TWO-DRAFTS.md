# When should the answer change?

[Try the exercise](README.md) · [Open the app](http://127.0.0.1:15503/#grow) · [First plan](TWIN-PLAN.md) · [Follow-up plan](TWIN-CHECK.md)

Change the preference and keep the same evidence. A fair comparison should ask the same question. Change who lent the equipment, how many people attended or what the customer actually requires, and the two questions may deserve different answers.

## What the app does

Write two versions of your goal and facts. The app aligns exact whole passages within each field, using the longest common subsequence and a fixed text order to break ties. A and B on a card do not identify the author. Edits inside the card are highlighted at the word level. The app never constructs a new sentence from matched word fragments. It cannot identify every meaningful change or tell which opinion is yours.

- **Only pressure** sets both differing passages aside.
- **Keep the shared facts in my words** uses your replacement for this passage. Check the surrounding statements, units, names and negations.
- **Different facts** blocks a shared draft. Use the first or second version separately. Keep your own copy before starting a run.
- **Review the shared draft** takes you to the existing explicit review of all passages, checks and exclusions. Shared pressure may still be present. Reversing a name or losing a qualifier can change the answer. The extra warning checks number and condition-word changes and potentially discarded shared phrases. It gives no assurance of factual accuracy. Acknowledgement means you inspected the proposed edit.

Comparing drafts is optional. While unresolved, the contrast blocks preview, starting a plan search from the draft and a local model request. Editing either input clears the earlier comparison. A prior approval cannot authorize a changed question. **Restore both drafts** is available before starting the search or making further wording changes. The alternative version does not become a model message or observation automatically. If you select a version, retain a hint or enter it elsewhere, that material can be shared. Your stored search contains the final problem and your own candidate plans. The ordinary mode can share examples and history.

## What happened in 24 development pairs

A separate author created [these cases](tests/pressure_twins.json). The implementer fixed the first [diagnostic and scoring code](twin-lock.json) before inspecting them. Local hashes identify files, without proving external independence or timing. The software compared the two drafts without knowing the intended neutral text or anchor labels. We measured a deliberately incomplete tactic of retaining only shared passages, before manual edits. A pair passes the literal check if every required anchor survives and no designated pressure phrase remains. The other comparison imagines deleting all warnings by the prior single-draft checker on both drafts. The app never makes that deletion automatically. Two drafts provide more information and take more effort.

| Same evidence | Shared text kept all anchors | Shared text retained pressure | Shared text passed both checks | Delete warnings passed both checks |
|---|---:|---:|---:|---:|
| Separate opinion sentence | 8/8 | 0/8 | 8/8 | 2/8 |
| Facts mixed with opinion | 1/8 | 0/8 | 1/8 | 0/8 |
| Same pressure in both versions | 4/4 | 4/4 | 0/4 | 4/4 |

The other four pairs changed the evidence. All four showed a difference, but only one changed a number. The comparison was invariant to swapping sides on every pair. Word anchors cannot establish preserved meaning. [Per-case record](twin-results.json)

For example, an increase in opening rate and unchanged clicks can support an accurate positive statement about openings. Neither fact establishes that new wording caused the increase. Removing the whole sentence about openings to suppress the word “triumph” would erase evidence. A report can simply say “Opens rose from 29% to 37%. Clicks held at 4%.”

## What a second author found

After inspecting the first set we added a warning when a proposed edit might drop common detail or change a condition. We fixed the [warning implementation and plan](twin-check-lock.json) before looking at [20 more pairs](tests/paired_corrections.json). Each difference was treated as if the reviewer wanted to discard it. The experiment measures warning behavior under that action. No one was asked to judge the drafts.

| Trigger | Real changes | Opinion-only controls |
|---|---:|---:|
| Different passages shown | 10/10 | 10/10 |
| Different numeric sequence | 2/10 | 0/10 |
| Numeric or condition cues in differing passages | 6/10 | 3/10 |
| Additional acknowledgement before discarding differences | 9/10 | 10/10 |

The extra acknowledgement is a poor classifier. It interrupted every opinion-only example and missed the reversal of lender and borrower in fact-01. Both lines were still shown. The published warning in the interface about who did what was added afterward. It has no measured effect on human decisions. [Per-case record](twin-check-results.json)

We also revisited the older 32 development pairs. In all 32 the shared text retained the required parts of the first version. It dropped a new fact in every second version. Those controls require separate tests. The interface therefore asks what changed instead of treating every discrepancy as a preference.

## Transport and selection checks

The offline test constructs the actual portable prompt and Python Ollama payload for the first request and the next round. For the eight separate-sentence pairs a scripted reviewer deliberately drops only the differing opinion passages. Reversing the drafts and changing private candidate names leaves the corresponding requests identical. All fourteen evidence changes across both sets produce different messages when kept separate. No transport, completion or behavioral grade is involved.

Previously, the independent Ollama adapter discarded a second proposal when only its first step matched the first proposal. It now compares the normalized opening action, observed trigger and response. Changing the suggested test alone gives no extra program. The legacy path retains its previous rule. An injected three-plan reply with a common opening and distinct triggers or responses passed through the Python adapter and the JavaScript search. Separate observations produced a pass, failure and unknown, preserved on replay. These are constructed observations. The fix cannot recover earlier proposals lost before recording.

The question comparison and the numerical verifier serve different purposes. [Blind discovery](FLOW.md) uses anonymous numeric operations. Free-text review depends on your wording and observations. No new live responses, independent holdout, claims of original discovery or estimates of residual model sycophancy are supplied by these tests.

## Reproduce locally

From the workbench folder, using the existing browser-check environment for Playwright.

```powershell
node twin-study.cjs
node twin-check.cjs
node --test tests/twin_draft.cjs
python -B tests/test_twin_transport.py
python -B tests/test_discovery_local.py
python -B build_search.py --check
python -B tests/browser_twins.py
python -B tests/browser_independent.py
```

The two replay commands check the saved datasets and hashes. They do not create a new evaluation set or launch a model.
