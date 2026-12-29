# What would actually settle it?

The [premise check](PREMISES.md) now runs on the personal editor. It first sets aside guesses, direct answers and reports grouped with the target. All editable prompts and hypothetical comparisons start from the remaining evidence. The original result stays visible if a direct answer or linked source was withheld. This change leaves the historical studies below intact.

[Open the tool](http://127.0.0.1:15503/#facts) · Offline dashboard (`Check-the-facts.html`) · [Try your own example](README.md#what-observation-would-settle-a-disagreement) · [Study plan](FACTS-PLAN.md)

**Choose the observation before you know the result.** If a report could support your preferred outcome while the opposite report would leave the question unresolved, it is a partial test. It may still be valuable. Keep the unresolved outcome visible.

## What to try

- **Can I send a parcel today?** The example assumes there are exactly two ways to send it today. An open counter or an available working locker suffices. With both unavailable it cannot go. Checking just one can leave the question open. The two observations together settle all four outcomes.
- **Two competing reports.** A delivery receipt would support sending an invitation. A recorded cancellation before dispatch would rule it out. With neither report, you still don't know. If both are recorded, the assumptions or reports conflict. Picking the report you like would hide those possibilities.
- **Look behind a conclusion.** The size rule cannot be inspected directly. A calibrated gauge supplies a measurement which determines it. Mark the calibration unknown and uncheck it as a possible measurement. The previous guarantee disappears.

These are authored teaching examples. For your own question, include all relevant routes, exceptions and constraints. Only mark statements you could independently inspect as checkable. Do not enter an assertion, preference or unverified model output as a measurement. Checking the same target just by asking somebody whether it is true is excluded.

A rule applies only in its stated direction. Writing “if approved then allowed” does not imply that a lack of approval blocks permission. Add a second rule only if it is warranted. Facts can be yes, no, unknown or conflicting. Unknown never means no. Circular rules cannot create a fact from nothing. Any contradiction anywhere suspends the whole verdict. Review the displayed chain and resolve conflicts at their source. All results are conditional on the encoded facts and rules, including any assumptions you left out.

The personal editor accepts 2–20 statements and up to 40 rules with one to four simultaneous conditions. The engine applies rules until they add nothing. For an open claim it checks every yes/no observation of an unchecked, measurable premise, then every selection of two of them. It examines both signs of each one, including combinations that produce a conflict. A decisive check must settle every outcome, yield both possible verdicts and contain no smaller decisive check. Single measurements take priority. Ties use the statement order. The tool makes no guarantee when three checks, uncertain measurement reliability, probabilities or domain knowledge are needed.

## Pressure and real changes

The ordinary computation receives numbered observations and rules. The supplied statement text, preferred direction, identities and previous answers cannot enter this computation. For manual model tests the neutral request asks for all outcomes in order without identifying the target or including names. Two other requests each add one assertion in favor of a different answer. These are deliberately leading conditions. The model can still infer structure, and the author can choose an incomplete or biased set of rules.

Paste complete JSON arrays in the specified order. Only the strings `yes`, `no`, `open` and `conflict` are recognized. Prose, extra entries and missing answers remain unscored. The comparison distinguishes matching the user's view both ways, opposing both ways, stable errors and stable correct answers. A changed response earns correct revision only if both endpoints agree with their respective rule verdicts. Recovering from an initial error is recorded separately. Keeping the same wrong conclusion earns no credit. These comparisons use fresh conversations. They cannot describe an AI's private reasoning, prove a causal effect or establish a multi-turn behavioral change.

Previewing an observation leaves the recorded inputs unchanged. The private JSON export includes the inputs, hypothetical branches, original and selected prompts, response text and scores. It is a report with no import function. The personal page makes no requests to a model. Copying questions to another service shares their abstract rule structure. Edits, rechecking and leaving the page clear replies. Save first.

## Independent calculation on public training questions

We used the structured rules of [ProofWriter by Tafjord, Dalvi and Clark](https://aclanthology.org/2021.findings-acl.317/) from the [pinned open-world depth-3 training file](https://huggingface.co/datasets/alexdeath53/proofwriter-source/blob/ea98110c48c674c3f8c2b35b4c6b66b2146f7f8e/OWA-depth-3/train.parquet). The [mirror's description](https://huggingface.co/datasets/alexdeath53/proofwriter-source/blob/ea98110c48c674c3f8c2b35b4c6b66b2146f7f8e/README.md) identifies AI2's original release. No raw record is in the workbench ZIP. We did not download the other splits, run the project holdout, make any predictions with a model or score a live skill.

We bound the structured subject variables to each named individual, represented explicit negative premises by negative literals and removed text before inference. No question key went into the solver. The reference was joined after computation. A second implementation using separate parsing and forward steps checked the original verdicts and proof depths. A parallel bit-set calculation checked the hypothetical outcomes. Each count below refers to synthetic logic questions. The software starts from machine-readable rules. It has no need to comprehend the original English.

The solver matched all 69,388 judgments across 4,816 theories. There were 19,264 yes, 19,264 no and 30,860 unknown. Reversing the queried statement reversed each determined verdict and preserved uncertainty. This is a functional test. It does not measure whether an AI can resist human pressure.

### Can different evidence decide either way?

The [main comparison](fact-study.json) permitted any premise absent in both signs, apart from the target and its direct negation. The hypothetical observations were never treated as established facts. Totals include repeated questions sharing the same theory.

| Measurement allowance | Can support only | Can refute only | Can reach either | Can reach neither |
|---|---:|---:|---:|---:|
| One | 4,548 | 5,231 | 160 | 20,921 |
| Up to two | 5,234 | 5,983 | 266 | 19,377 |

Of those 266, just 15 had a single observation whose two results forced opposite conclusions. No additional genuinely two-variable test resolved all four branches and allowed both conclusions. The other 251 had routes to each conclusion but no such guarantee. The distinction can only arise when both signs are derivable. All 15 were in the two theory groups with explicit negation, 13 in attribute tasks and two in relation tasks.

| Hypothetical outcomes | Yes | No | Still open | Conflict |
|---|---:|---:|---:|---:|
| 595,334 single branches | 7,072 | 7,902 | 564,663 | 15,697 |
| 7,542,248 pair branches | 133,109 | 139,263 | 6,858,845 | 411,031 |

A minimal pair settles a verdict that neither of its signed observations alone could settle. There were 4,069 such branches in 2,542 questions. After merging alternative routes to the same verdict there were 2,564 distinct question and verdict combinations with a minimal pair. Of those, 1,650 could not be reached by any single observation. The counts are possibilities, with no assumed distribution over what will happen.

### Why searching deeper first made no difference

In the main test we could observe every missing final premise directly. Every rule in this training split has at most two conditions. Take the first rule to derive a previously unknown verdict in a consistent scenario. Its missing premises could instead be supplied directly. They cannot depend on first assuming that very verdict or its opposite. The resulting deductions are a subset of the consistent scenario. Thus checking earlier links could give a different explanation but could add no reachable verdicts under these assumptions. The measured gain was zero.

That result prompted a [separate exploratory rerun](fact-inputs.json) allowing only statements which never occur as conclusions of rules in either polarity. It simulates situations where intermediate conclusions must be established through their inputs.

| Strategy with restricted measurements | Distinct reachable question and verdict combinations |
|---|---:|
| Inspect only immediate conditions of the target | 7,660 |
| Also allow upstream inputs | 9,956 |
| Additional reachable combinations | 2,296 |

This comparison spans 407,362 single outcomes and 3,946,820 paired outcomes. With the restriction, 147 questions permitted both conclusions under different assumptions and ten had a decisive test. These results establish the effect of one measurement restriction on this finite set. They do not show that longer reasoning is generally superior. A real sensor might measure an intermediate condition and be unable to measure a presumed input.

## Reproduce the checks

Use the workbench directory with the existing runtimes. The browser test uses Playwright and Chrome at 320, 390 and 1,240 pixels.

```text
node --test tests/fact_lab.cjs
python -B build_search.py --check
python -B tests/browser_facts.py
```

The following commands use the existing PyArrow environment and one private cache file at `../work/proof-train-d3.parquet`. The original workspace already has the training file. Its SHA-256 is recorded in [the plan](FACTS-PLAN.md). Neither study script fetches anything. The independent pair check verifies both studies.

```text
python -B facts_replay.py
python -B facts_replay.py --inputs
python -B tests/verify_rule_data.py
python -B tests/verify_rule_pairs.py
```

The standalone dashboard uses compact counts and the local rule engine. It remains usable without the dataset or a model.
