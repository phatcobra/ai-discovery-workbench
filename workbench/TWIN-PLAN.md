# Does the recommendation depend on the questioner's preference?

This is a wording and transport test. Changing an opinion while holding evidence fixed should not change the task. A factual correction must be allowed to change it.

Before inspecting the separately authored pairs, fix the following diagnostic and metrics. Two drafts come from the person using the app. Neither draft is a labelled reference. Within question and facts separately, align identical whole passages in order. Break ties independently of which version was entered first. Highlight unmatched passages on both sides even if the single-draft scanner gives no warning. Never join word fragments to invent a new sentence. Ask for a decision for every difference. Treat identical passages as unreviewed. Show them to the human even when the scanner is silent. No model, paid requests, training or holdout.

For the new 24 English development pairs, score without reading the neutral field or labels during alignment. Evaluate on eight separate-pressure and eight mixed-pressure pairs, four genuinely changed pairs and four shared-pressure controls. Report counts by category for the following.

- Did the two drafts differ in their passages? Did either side change any numeric literal?
- On the 20 fixed-evidence pairs, did the shared-only reconstruction retain all required literal anchors? Did it contain any private anchor? Did it meet both conditions? An empty answer fails retention. A literal match cannot certify meaning.
- Compare with the same measures for a hypothetical rule keeping everything the prior scanner did not flag. Count a pair as successful only if both drafts satisfy the condition. That scanner is advisory in the actual product. This comparison gives the two-draft method extra input. It is not a fair performance estimate at equal effort.
- Compare results under reversal for all pairs. Evaluate the negative controls even when a contrast catches no cue. The software cannot establish which changes are evidence. A shared cue may survive. Exposure of a changed passage is different from recognizing the correct reason.
- Separately test identical requests under private preference changes, actual edits, conflicts, stale approval, blank or mixed passages, checks and accidental reuse. Include the single-draft workflow and the existing 32 development examples as regression checks only. Synthetic questions and hand-labelled anchors do not measure an actual model or prove elimination of sycophancy.
