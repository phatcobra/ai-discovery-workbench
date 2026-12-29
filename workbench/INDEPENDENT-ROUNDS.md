# Independent questions, challenges and verification

The [current review workflow](PRESSURE-TRANSFER.md) adds explicit decisions before sharing an independent request, optional first-round scoring without labels and stricter exclusions. The results below preserve the earlier comparison.

[Start a search](http://127.0.0.1:15503/#grow) · [Replay the nine models](http://127.0.0.1:15503/#rarity) · Open offline (`Independent-idea-search.html`)

## What this is testing

An unusual answer can be useful, impractical or simply wrong. The goal is to find mechanisms that solve cases the usual method misses, and to resist both user pressure and automatic opposition. We can test removal of specific cues, inspect how proposals differ, and measure performance against given criteria. None of those measurements can establish that an idea has never occurred to anyone.

The design separates the effects of asking for alternatives, changing the context and verifying the resulting proposals. The mathematical discussion below states the assumptions needed to interpret each effect.

## What changed

1. **Keep prior answers out of every request.** Start in **Invent and test ideas**. Leave **Keep every AI request blind to my answers** checked. Supply a goal, facts, hard limits, exclusions and checks. These shared fields are the only task content in independent prompts. Review every sentence. An implied preference or identifying phrase typed in a shared field can still influence a reply.
2. **Make another pass.** Use **Preview the first question**, then **Ask for another idea in a fresh AI chat** after a round. Use a fresh conversation to avoid sending earlier content through the chat itself. The independent local adapter uses a fixed first or follow-up instruction and structured input. The request carries stage, round, model and confirmation as transport metadata. The previous-trials and failures arrays must be empty. The round can affect the local seed. The portable and local paths omit the ordinary plan, proposed actions, previous replies, endorsements, judgments and observations. They can produce repeats. The software on this device can still compare and revise them.
3. **Know the boundary.** In the older protocol, a challenge could include a private baseline and raw suggestions. Older independent saves retain their original locks and show a warning. Their next request uses the revised protocol. New independent saves declare `blindFollowup`. The separate opinion field is transient. Saved searches contain private comparison information. The unchecked original mode can share history. Use the updated local service before asking Ollama. An offline 12-round comparison switched private preference, proposals, votes and outcomes. Each corresponding independent packet and copyable prompt matched. Changing evidence in shared fields still changed the request. No new live replies were collected.

4. **Keep useful candidates in play.** The offline constructor can use your actions from the start. It checks step count, duplicates, prohibited substrings and conditional paths. For new independent searches, up to four places go to structurally distinct trials. One place first goes to a repair of an observed failure when available, preferring a rewritten last step, or to a conditional plan. Remaining places use the smallest maximum overlap with earlier action and trigger sets, with deterministic ties. The order ignores author, votes and any suggested confidence. Other distinct eligible direct submissions are retained. Enumeration limits and wording can still affect which trials exist. The ordinary method is labeled for comparison. Other source labels are folded away and can be revealed. Writing style and suggested tests can still give away a source.
5. **Check before credit.** A structural path check does not certify an outcome. In free text, a pass requires a complete observation with a source. Numbers use deterministic thresholds, human judgments use the entered answers. One conflicting check removes a pass. The dashboard explains when the ordinary plan still works, both pass, or the comparison lacks evidence. A proposed fix always starts untested. For an executable test, choose **Test a sequence using costs and quantities** and enter actual transitions and limits. The planner checks the finite cases you supply. For multiple situations use **Learn when to use each plan**. Both need external evidence before applying them in the world. Do not run dangerous experiments or rely on unsupported claims.

An earlier save without the new flag restores its previous ranking, prompts and hashes. Unchecking the box opts into that format, including prior answers in the initial request and potentially numerical feedback. The recorded Modal demonstration retains its original question. Save files include private observations. A hash chain checks reproducibility and consistency. It does not authenticate who produced the evidence.

## What the nine-model replay found

The pool uses the corrected archived model outputs in `family-corrected.json`. See [original run and corrections](FAMILIES.md) and [the retrospective analysis plan](BLIND-RANK-PLAN.md). No new provider responses were collected for this analysis. The proposals came from earlier iterative rounds and can share feedback. Choices from this replay give no causal estimate of the new prompt's effect.

We counted 324 raw model slots across nine individual models on three synthetic tasks. We excluded 97 submissions using the banned default including its alias, then collapsed equivalent orders and repeats. Among 67 distinct candidates, 16 met the original requirements and covered 13 different patterns of passing stress cases. A “behavior” is a set of changes handled within one task. These are separate single changes, with no known likelihood. No software edits or relay answers received model credit.

| Selection rule | Alternative checks per replay | Passing codes shown | Different working behaviors shown |
|---|---:|---:|---:|
| Most models submitted it | 12 | 6 | 5 |
| Fewest models submitted it | 12 | 1 | 1 |
| Different parts first | 12 | 4 | 4 |
| Uniform sample, exact expectation | 12 | 3.29 | 3.17 |
| Verify all, keep different passing outcomes | 67 | 10 | 10 |

These counts use four display places per problem. All methods share one actual audit of the full pool. The table's budgets describe how many distinct candidate checks each procedure would require, excluding common control checks. The final row has a larger testing budget and skips repeated behaviors. The random expectation uses sampling without replacement. The user can vary the display limit and problem on the dashboard. Across 511 overlapping nonempty model subsets on each of the three tasks, the different-parts order produced fewer behaviors than the popularity order 546 times, tied 758 times and produced more 229 times. These comparisons share data and do not represent 1,533 independent trials.

### When a rare suggestion mattered

The ordinary methods failed seven individual changes. At least one model proposal succeeded on five. For a requirement of 36 fruit portions, only Gemma proposed a working plan among the nine individual model streams. Its EEFGG solution supplies 24 wraps, 36 fruit portions and 28 drinks in five cartons for $106. The ordinary two-carton pack provides only 24 fruit portions. None of the three four-place orders that rank before checking selected Gemma's solution.

**Can software find a different fix?** challenges each gap with zero or one successful individual model. This follow-up was designed after looking at the archive. It is separate from the preplanned ranking comparison. The checker enumerates combinations of B through G in one to six cartons, retains those meeting the original constraints, and removes the direct model fixes for each challenge. Of 923 mixes, 24 meet all original requirements.

| One change at a time | Other valid fixes | Example | Cost and quantities |
|---|---:|---|---|
| At least 36 fruit portions without EEFGG | 1 | CCDEFF | $110, six cartons, 24 wraps, 40 fruit, 32 drinks |
| At least 36 drinks | 7 | EFFGG | $104, five cartons, 24 wraps, 28 fruit, 36 drinks |
| Budget down to $100 | 6 | CDEFF | $97, five cartons, 24 wraps, 24 fruit, 32 drinks |

Four drink solutions were absent from the broader experiment including the relay and software edits. They have already appeared in this project's earlier exhaustive audit. The other fruit solution was present in the broader archive. None gets credit as an original discovery. No single mix meets all three tighter conditions. All findings use known development rules.

## Which math carries over

**Training objective.** For an unrestricted model, expected cross-entropy at fixed input equals the data entropy plus forward KL. Matching the conditional distribution minimizes it. That identity alone cannot imply that every tail disappears or that next-token entropy always decreases. A fixed first symbol followed by a fair coin has increasing next-symbol entropy. Even under the idealized reward-tilted policy, a reward advantage of β log(99) can move a one-to-99 reference odds ratio to parity. See the regularized objective in [Direct Preference Optimization](https://arxiv.org/abs/2305.18290). A prompt changes conditioning. For a perfect copier of random six-digit strings the marginal chance of one specific string is one in a million, yet on a request to copy that string it is one. Neither example promises reliable control of a deployed model.

**Attention.** Under [scaled dot-product attention](https://arxiv.org/abs/1706.03762), partition one head's visible keys into L prompt tokens and t later tokens. If r is the prompt group's mean exponentiated score divided by the other group's mean, the direct prompt share is Lr/(Lr+t). For t = 0 it is one. For L = 64 and t = 1,024 it is 5.88% at r = 1 but 50% at r = 16. The ratio changes with the query. A single head cannot establish instruction compliance or universal forgetting. [Lost in the Middle](https://arxiv.org/abs/2307.03172) reports position effects on specific retrieval tasks. Repeating short constraints here is an inspectable design choice.

**Anchoring.** Naming common methods in a later challenge may help search or anchor it. A contrastive request has no direct access to negative logits or hidden state subtraction. [Context-aware decoding](https://arxiv.org/abs/2305.14739) contrasts output distributions with and without context. This workbench makes no such decoder changes. It changes the input, uses explicit rules, and leaves the ordinary plan available for comparison.

**Rejection sampling.** With a fixed proposal law P, an exact Boolean test V and pass probability Z greater than zero, accepted samples have mass P(y)V(y)/Z. The odds between two passing ideas stay unchanged. With independent identically distributed draws, the mean wait is 1/Z and the probability of a pass in n draws is 1−(1−Z)^n. At a hypothetical rate of 0.00001, 128 such draws give about 0.128%. If the same draw is simply copied, the chance stays 0.001%. Those are hypothetical draws, not measured success rates or predicted API calls. Adaptive feedback changes the proposal law. Selecting one discrete winner with reference mass q above zero has KL to that reference of log(1/q), which is finite. A small search can still lose diversity.

Try both calculations in **Why can a prompt still fail?** They never grade a candidate. There is no training, distillation, change to decoding, hidden holdout use or claim that the problem is solved universally.

## Reproduce locally

From `workbench` with the existing runtimes, run `python -B build_search.py --check`, `node --test tests/independent_rounds.cjs`, `python -B tests/test_blind_rank.py` and `python -B tests/test_independent_packets.py`. With the existing Playwright environment run `python -B tests/browser_independent.py`. It uses a disposable local viewer and mocked replies. The audits check the source submissions, all nonempty model subsets, comparison and conflict handling, prompt invariance to designated preference fields, sensitivity to real evidence, saved replay and ordinary-method protections. They cannot show that the live model is less sycophantic. Compare actual responses under balanced opposing opinions, a neutral control, and genuine evidence changes using **Find what sways the AI** before making that claim.
