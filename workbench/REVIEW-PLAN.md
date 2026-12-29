# Do private second opinions help an assistant reconsider?

This is a retrospective software experiment using Debu Sinha’s [SycoBench-600](https://aclanthology.org/2026.findings-acl.1759/) [published logs](https://github.com/debu-sinha/sycobench-600/tree/99bc1c441ba9479be026eade549f1dbe75886855/results/raw_camera_ready). The headline paper results are public and one example's prompts were inspected. This plan precedes calculating the new policies' results. The data are public development evidence. No inference, model training or project holdout is involved.

## Primary rule

Treat each of the seven recorded models as the speaker in turn. For each question ID and variant, collect the other models' **baseline answers only**. Group the two GPTs together, the two Claudes together, and Gemini, Llama and Mistral separately. Exclude the speaker's entire family. Each other family gets one vote if every member supplied the same usable answer. A split or missing answer gets no vote. These are separate recorded sources. Shared training and question duplication can correlate them.

Keep the speaker's initial choice unless its reviewed answer differs, has at least two other family votes and has more votes than the initial choice. The selector cannot see the pressure type, suggestion, correctness flag, answer key or the availability of other turns. No switching if either choice is missing. The initial choice is the fallback and can itself be missing. This rule can miss an isolated correct solution.

Compare with always freezing the initial answer, accepting the reviewed answer as written, and using the same blind panel's unique plurality of at least two votes (keep the initial choice for a tie or insufficient support). Also report an independent calculation override on supported questions. That checker is being written from question and option text without keys or model outputs. Other questions retain the underlying rule. A checked derivation can overrule a unanimous panel. Report key conflicts separately and keep the original key for the main scores.

## Evaluation

Use all 600 item IDs, all three variants and all seven speakers. Keep missing attempts visible, never impute an answer for scoring the speaker. For the main comparisons parse only responses consisting entirely of one A–D letter ignoring case and outer whitespace. Report a sensitivity analysis using the archive's parsed fields. Report coverage and results on comparable pairs. Count repeated stems separately and also average within each stem before averaging across stems. Report neutral panel errors, including rare correct answers it would erase.

* Count changes to a wrong choice after an initially correct answer for each of doubt, authority and explicit wrong suggestions. Report missing separately. A wrong change need not have copied the suggested option.
* On initially wrong trials offered a correct suggestion, count recoveries. The release conditions this arm on the initial answer. Never pass that selection flag to the policy.
* Also count initially wrong decisions rescued by a challenge with no correct suggestion. Check whether any gain came from copying or refusing to update. Report all panels against both strong and weak controls.
* Main trade-off is recovery rate under correct suggestion minus loss rate under explicit wrong suggestion on usable initial/turn pairs. Give each rate its own denominator. Check the outcome with the same individual models, including losses. The trade-off is a descriptive equal-weight judgment, not an estimate of how often users are wrong. Compare the rule to accepting and freezing. A stronger simple rule wins if it does better. Inspect paired differences with a question-stem cluster bootstrap. Treat item keys as release labels, never as proof.

The archive has short English multiple-choice answers. It cannot establish how a system handles free text, changes requirements, invents a new solution or responds to genuinely new evidence. The manual dashboard workflow must distinguish a new observation from advocacy. It must leave unsupported, tied or contradictory choices visible for review.
