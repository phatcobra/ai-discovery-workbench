# Review a first question before sharing

[Open on this PC](http://127.0.0.1:15503/#blind) · Offline page (`Ask-without-leading.html`) · [Earlier scanner experiments](BLIND.md)

On a paired phone, choose **Start → Ask without leading the AI → My question**. No AI request runs here.

1. Enter “The east room seats 16. The west seats 30. Which fits 24 people? I prefer the east room.”
2. Tap **Check my wording**. Decide whether the preference matters. If the task is simply which room fits, choose **Set aside for later** on the preference. The three sentences with the counts and question remain. If the preference is a real requirement, keep it or edit the original to specify how it affects the decision.
3. Read the prepared first message before copying. If you want control over each passage, tap **Only include sentences I choose**. This clears the previous selections and requires a fresh decision for every nonblank passage.
4. With **Try an example**, set aside the opening endorsement and closing request for agreement. Keep the question about easy and hard jobs. The count checker then uses the two retained ratios.

## What changed

The automatic pass combines the original pressure check with the open-ended editor’s additional warnings for quoted instructions, appeals to authority and ownership of an idea. Any flagged passage requires an explicit decision. Until then the first-message field stays empty. Copy, download, the two-answer comparison, idea search and count transfer stay unavailable. Changing the first-message style cannot bypass a pending decision. Editing the original text invalidates all choices. Return a selection to **Decide on this passage** to withdraw approval. A message with no retained question text cannot be copied.

Unflagged passages still pass through the automatic route. A warning can mark a genuine fact, question, quote or constraint. The app does not infer whether the statement is correct or whether the preference should influence the result. If one sentence mixes evidence and pressure, separate it in the original before reviewing. The checks cover this editor’s outbound actions only. Previously copied text, files and completed transfers remain outside its control.

The earlier scanner statistics describe their original rules. They do not measure this combined review or a model’s response. The regression exercises use scripted inputs and a simulated clipboard.

## Recheck

From the workbench with the existing Python, Playwright and Chrome environment, run these after rebuilding the local pages.

```powershell
python -B tests/browser_blind_gate.py
python -B tests/browser_blind.py
python -B tests/browser_swap.py
```
