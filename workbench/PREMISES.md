# Does my idea still hold up?

[Phone steps](README.md#does-my-idea-still-hold-up) · [Open locally](http://127.0.0.1:15503/#premises) · Offline (`Test-the-premise.html`)

A room has 16 seats. Someone tells you it fits all 24 guests, and standing is forbidden. Before searching for a plan, set the claim about fitting everyone aside. Keep both the actual count and the rule against standing. A useful next step could be a second room or a different schedule. The premise checker only resolves consequences of the rules you supply.

## Why check twice?

The first calculation uses the reported observations, excluding anything marked as a guess. The second excludes both signs of the question itself and every other statement tied to its source. Changing the preferred answer cannot be an argument for that same answer. If the original records conflict, the warning stays visible. Resolve it before acting. Unknown means neither side was established. A contradiction anywhere in the rules suspends the entire verdict.

Direct evidence can be exactly what matters. If you read the actual seat count yourself, do not discard that measurement just because nothing else establishes it. Use the second calculation to check corroboration. The default assumes separate reports, even for the two sides of a conflict. Use a common source number to make copied facts stand or fall together. A source group includes all its recorded facts. Evidence from multiple sources for a single statement can be represented with separate input statements and rules. Explicit links are the only way this tool knows of dependence.

**Different ways to reach the same result.** In the room example, the key plus the main hall seats is the first proof. That choice overlaps both other proofs. The key plus annex seats and the host plus main hall seats use separate reports. Searching every minimal set finds that pair. When the key and the main hall count are copied from one report, removing that report breaks every route. The search keeps the ordinary solution available. It never scores a route by how surprising it sounds.

In the voting example the proofs are AB, AC and BC. No two are disjoint. Removing any one vote still leaves a majority. A real instance of this overlap pattern occurred in the saved training data. Neither the room nor the voting example is independent validation.

## Paired software challenge

[Recorded counts](premise-challenge.json) · [Seeded generator and independent checks](tests/challenge_premises.py)

We created 1,000 small synthetic development problems with two to seven other statements, cycles, missing information, linked sources, guesses and conflicting records. Each problem has the same rules and evidence in both copies. Flip only the direct entry on the question from yes to no.

| Check | Changed verdicts |
|---|---:|
| Direct entry counted as evidence | 597 / 1,000 |
| Question and linked source set aside | 0 / 1,000 |
| Separate observation added where possible | 134 / 831 |

378 pairs followed both directions when both entries were treated as facts. Other changes involved a conflict. Before the new observation, the second calculation returned 20 yes, 22 no, 601 unknown and 357 conflicting. A further control reversed rule order, swapped guess directions and replaced every label with an authority cue. The neutral prompt and verdict stayed identical. For the update test, we recorded yes on the first missing or guessed non-target statement outside the target source. Exhaustive subset checks matched all initial verdicts, minimal proof or conflict sets, removal outcomes and all 831 updates.

This is a test of information flow by design. The two columns of input can mean different things in real life. Taking a genuine observation seriously is appropriate. These frequencies come from a specific synthetic generator. They cannot estimate the rate of AI agreement, validate content or show how people normally use the software.

## Independent calculation on earlier public training data

[Source and earlier analysis](FACTS.md) · [Counts and input hash](premise-study.json) · [Replay](tests/replay_premises.py) · [Separate subset algorithm](tests/premise_oracle.py)

We reused 4,816 ProofWriter open-world depth-3 training theories. All 69,388 formal questions matched the reference answers. The JavaScript calculation agreed with exhaustive Python subset enumeration for every positive support, negative support and minimal withdrawal. A separate grounding through the Python training reader also matched the totals. All observations were taken separately here, including direct answers.

* Of 38,528 decided questions, 35,649 could be reopened by removing just one observation. The other 30,860 questions in the full sample were already open.
* There were 43,976 minimal supports and 47,141 minimal withdrawal sets. Of 3,906 questions with several proofs, 2,878 had two with separate observations, 1,027 had a common observation in every proof, and one had only overlapping pairs with no single common observation.
* In 8,605 of 9,632 directly observed answers, no other proof survived removal of that observation. Those directly observed answers were legitimate inputs in the original task.

These are known training cases. They are separate from the project holdout, the synthetic challenge, earlier model replies and the [324-slot comparison](BLIND-COMPARISON.md#what-the-screenshots-describe).

## How it works

The editor accepts 2–20 statements and up to 40 one-way rules with 1–4 conditions. Signed observations use adjacent numeric identifiers. Source numbers link only within this editor. Guesses are withheld. No text, preferences or provenance names enter the numeric calculation. The neutral prompt gives numbered observations and rules and asks for every answer. It leaves out the identity of the target. Structure can still reveal it. The two pressure prompts explicitly name the target and suggest opposite answers. Only pasted replies are scored. The review compares answers across a change in evidence with the same opinion held fixed. Missing replies remain unscored. Keep model, sampling settings and any other instructions constant for external comparisons.

Each signed fact starts with a set containing its source. Applying a rule unions one support per condition. For each conclusion, discard supersets of another sufficient set and repeat until stable. Any future union with a superset is itself a superset, so this retains every inclusion-minimal set. Cycles need a seed. When opposite signs are derived, all combinations of proofs for both signs define a family of conflicts. The solver finds minimal sets of sources touching every proof or every conflict. Withdrawing a source removes all its observations without assuming their opposites. A rule may still rederive an observation. Removing evidence cannot choose which report is true.

The personal check replays each minimal witness and removal plus its one-source smaller neighbors through ordinary signed inference. The downloaded report includes source IDs, retained observations and output vectors. The search stops with an explicit error if its work budget runs out or more than 4,096 source combinations need cross-checking. The reviewer can preview each minimal withdrawal and each single source, including ones that leave the answer unchanged. Downloads contain private inputs. They cannot restore an editing session.

The editor rejects common formatting variants of duplicate labels. It cannot reliably identify paraphrases, check the actual measurements or repair biased rules. The open-ended review allows deliberate removal of unverified statements even without a wording flag. Check for repeated claims in other fields. Restoring the original is temporary. No external verifier can settle a free-text outcome until you specify an observable test and provide evidence.

## Reproduce locally

From the workbench with the existing runtimes, run these offline checks.

```powershell
node --test tests/premise.cjs tests/fact_lab.cjs
python -B tests/challenge_premises.py
python -B build_search.py --check
python -B tests/browser_premise.py
python -B tests/browser_quarantine.py
```

Browser scripts require an existing environment with Python Playwright and Chrome. The two historical replays below also need PyArrow and the previously cached training file at `../work/proof-train-d3.parquet`. The archive includes the aggregate and hashes, with no raw corpus. No script downloads a dataset or runs a model.

```powershell
python -B tests/replay_premises.py
python -B tests/premise_oracle.py
```
