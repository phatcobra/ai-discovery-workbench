# Does combining sources fill shared gaps?

Retrospective test on the existing CHATS-Lab open-ended QA archive. The model names, the prompts and earlier within-model results are known. Fix this comparison before computing cross-model results. No provider requests and no project holdout. We will report failure if the unrestricted choice does no better than the strongest single-model allocation on total recovered groups across held-out subject families.

Give each question a common reference consisting of the first ordinary list from each of eight models (160 planned slots). In the main test, count distinct key groups in four additional lists that were absent from the entire reference. The reference is charged equally to every method and never enters a decision on that question. A key match is a finite external test. It does not establish the independent truth or originality of any answer.

Use public_qa.py and its pinned aliases and clipping rules on the 40 questions. Match all slots to the reference key first. Missing and unknown slots earn nothing. Do not reject familiar candidates before scoring. Count each alias group only once for distinct coverage. Also count distinct answers including those seen earlier and matching slots with repetition. Use lists 2 to 5 for each source, reserving the first VS list for a reference sensitivity check. One source means one model and one method, numbered 2m for ordinary and 2m+1 for verbalized sampling in public_qa.MODELS order.

Score every nondecreasing four-source tuple, allowing repeats. Average uniformly over subsets without replacement within each source, independently across sources. Hold out all questions of one subject family at a time using allocation_replay.FAMILIES. Maximize the sum of expected new distinct answers on all other families, then matching slots on those families, then the lexicographically earliest tuple. Neither owner, model prestige, prompt preference nor a candidate's reported probability gets a vote. A model identity still links historical performance across topics. The dashboard should show losses as well as wins.

- ordinary uses one source four times, ordinary only.
- vs uses one source four times, VS only.
- single permits both methods on one model.
- ordinaryPool permits any four ordinary lists.
- vsPool permits any four VS lists.
- pool permits all 3,876 schedules.
- breadth uses four different models and can mix methods.
- standalone maximizes total distinct answers without subtracting the reference, then matching slots, then earliest tuple.

Primary contrast is pool versus single, including ties and losses by question, a breakdown by subject and both other score columns. Repeat with the first eight VS lists as reference, and separately the union of both references. For a second sanity check of performance without a starting panel, compare standalone to the best single model using the same total-coverage objective (soloTotal). Use the same four candidate lists per source throughout. Report complete-list sensitivity using the same decisions. These alternate references, the panel-free target and topic breakdowns are diagnostics. Avoid drawing a general causal conclusion from this one historical recombination.
