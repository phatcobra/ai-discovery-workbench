# Which models found different solutions that worked?

For the follow-up on picking pairs using two tasks and scoring on the third, see [Which pair should I use?](ROTATION.md) and the [interactive results](http://127.0.0.1:15503/#rotation).

Open [Compare nine models](http://127.0.0.1:15503/#families) on the PC or use **Start → Compare nine models** on a connected phone. The downloadable dashboard (`Compare-nine-models.html`) runs the saved comparison without a provider. Choose the problem, ranking metric and contributor, then expand a result to see the checker’s reasoning. **Inspect the three rounds** shows actual inputs and submissions. **Recheck all rounds** rebuilds the results from saved answers. Downloads contain synthetic inputs and model outputs. The dashboard does not launch a paid run.

## Results on the three development tasks

Gemma 4 12B and Muse Glimmer 30B each supplied 11 working solutions with nine distinct behaviors. Only Gemma contributed a behavior that all eight other models missed. When the software’s own discoveries count too, Llama 3.2 3B had the highest individual combined total at 17 behaviors. The software alone found 16. Individual-model performance cannot be inferred from that combined column.

| Run | Raw working solutions | Raw behaviors | Exclusive raw behaviors | Behaviors with software |
|---|---:|---:|---:|---:|
| Gemma 4 12B | 11 | 9 | 1 | 16 |
| Muse Glimmer 30B | 11 | 9 | 0 | 14 |
| Mistral 7B | 7 | 7 | 0 | 13 |
| Phi 4 Mini 3.8B | 6 | 6 | 0 | 14 |
| DeepSeek Coder V2 16B | 5 | 5 | 0 | 14 |
| IBM Granite 3.3 8B | 5 | 5 | 0 | 16 |
| Qwen 3.5 4B | 3 | 3 | 0 | 14 |
| Llama 3.2 3B | 2 | 2 | 0 | 17 |
| Llama 3.2 1B | 2 | 2 | 0 | 16 |
| Relay | 8 | 6 | — | 16 |
| Nine-model pool | 16 | 13 | — | 19 |
| Software alone | — | — | — | 16 |

Three models each supplied one code no other model supplied. Gemma found EEFGG, Glimmer found BDEEG and Llama 1B found BCDEF. Only EEFGG had a unique stress pattern. Its five cartons supplied 24 wraps, 36 fruit portions and 28 drinks for $106. It passed both the increased fruit requirement and the five-carton limit. Each single change was tested separately.

All 511 nonempty model subsets were checked after scoring. Three trios matched all 13 pooled behaviors. Each recovered 15 of the 16 distinct codes.

- DeepSeek + Gemma + Glimmer
- DeepSeek + Gemma + Llama 1B
- Gemma + Glimmer + Mistral

These are descriptive combinations selected after seeing the outputs. Future performance is unknown. **Build a team from saved answers** lets you inspect the trade-offs and all best subsets by team size.

## What is being counted?

- A working solution passes the original task, uses no prohibited default and survives canonicalization. For example, the same cartons in different orders count once. The same news fact under a different letter cannot count twice.
- A working behavior is the problem and the set of extra stress tests that solution passes. Two solutions with identical stress results for one problem count as one behavior. A different route can change the impact of a road closure. A different set of cartons can change how a shortfall is handled. A different news bulletin may depend on a different source.
- Exclusive means only one of the nine individual models found that behavior. It is relative to this experiment. It does not imply that nobody has thought of it before. A behavior omitted by every model may still be found by the software.
- The main ranking uses unique working behaviors in raw model outputs. Separate counts include software edits and independent exploration. A model receives raw credit for its own verified solution even if the software happened to discover it earlier. Comparisons by family merge two Llama sizes and therefore give Llama twice the opportunities. Use the individual view for equal opportunity.
- Each successful base solution may fail one or more stress tests. The ordinary plan stays if it works under the selected known change. If it fails, the dashboard checks the shortest passing entry and breaks ties alphabetically, or withholds a recommendation. All switches are checked against the selected single change. Coverage is not a prediction of an unknown event.

## Design

One private experiment compared nine pinned model manifests across eight named product families. The PC supplied metadata for its four local models. Model weights were pulled only into isolated Modal sandboxes. Ollama served the exact requested weights locally within each container. Every counted response required the expected model digest, completion metadata and GPU residency. The code stores visible replies and token counts, excluding internal reasoning. See the saved evidence for the exact tags, SHA-256 digests and generation parameters.

All three tasks come from the workbench's existing development set. Each model got the same opening problem, four code slots per round, three rounds per task, fixed seeds 42–44, temperature 0.3 and a common 192-token output limit. A later round receives the deterministic verifier’s feedback on earlier raw submissions. The checker can spend up to 52 candidate evaluations per round. It accepts data only and never runs generated programs. Empty or malformed rounds earn zero raw proposals and stay visible. End-to-end performance reflects the selected weights, model sizes, template, constraints, and this one sequence of seeds.

The equal-budget team has three linked rounds per task. The first reply is the first participant’s existing round one. Each later participant receives the previous participants' results via the same feedback loop and generates a fresh reply. Each of the nine models has exactly one turn across the three tasks. No model sees an answer key.

| Problem | Round 1 | Round 2 | Round 3 |
|---|---|---|---|
| Delivery | Qwen 3.5 4B | DeepSeek Coder V2 16B | Llama 3.2 1B |
| Lunch | Gemma 4 12B | Mistral 7B | Phi 4 Mini 3.8B |
| News | Muse Glimmer 30B | Llama 3.2 3B | Granite 3.3 8B |

The full pool simply joins all nine individual runs and removes duplicate codes and behaviors. This uses 324 raw slots, versus 36 per individual or relay. The software-only arm has no model suggestions and uses the same per-round evaluation ceiling. Only one relay order was tested. Differences cannot isolate model quality from task assignment, order, sample variation or model size. The development cases have been seen before. The comparison is separate from both the new [blind selector evaluation](SELECTOR.md) and the original holdout.

## Operational record

The frozen original protocol is `6d5ae2c627777b5978dfae2fca7e7b7d7b792088d7113b6fbdcad6c300074998`. The Glimmer pull stopped before generation on Ollama 0.32.6. Its [official model manifest](https://registry.ollama.ai/v2/library/muse-glimmer/manifests/30b) identifies the [configuration requiring 0.32.8](https://registry.ollama.ai/v2/library/muse-glimmer/blobs/sha256:57b82200bf7c0d7d7051c1349e584f193db42799c74529a96c83addd0fa80147). The compatibility amendment `038e3f77d8f511d8ab89378f91501df4d9d78a88eeabf347e246609cf34223f3` pinned 0.32.15 for Glimmer only. It kept the requested weights, generation settings, problems and scoring unchanged. The two handoffs with an absent first news reply are archived separately. The corrected handoffs use Glimmer’s recorded opening reply. This decision was made for the missing input, without choosing the better score. No PC software or system settings were changed.

### Corrected feedback and accounting

The strict protocol rejected all nine Glimmer submissions because Ollama appended a literal `<|eot|>` after each complete JSON answer. This also changed downstream feedback. The original run stays in `family-results.json`. The dashboard uses `family-corrected.json`, with secondary transport amendment `50e746999e4ccc6c78b595be2b4e6e6843e345b0d9f4829efb819e9d6785f030`. This change was made after observing the format failure. It removes exactly one terminal marker on a completed reply for any model, then applies the original strict parser. It never rewrites any proposed code. Raw and parsed replies are both available.

All first replies stayed fixed. Exactly eight later prompts changed and were run again on Modal. They were the six second and third Glimmer turns and two news relay turns. No other responses were replaced. The reported comparison therefore uses 87 distinct requests, 81 for individuals plus six new handoffs. The full ledger has 97 paid inference attempts including the two interrupted handoffs and the eight superseded turns. The corrected independent verifier matched all 2,596 evaluations across individual, relay and software views, including shared turns. It found zero missing or malformed submissions. The original strict run had 9 unusable submissions out of 87. The dashboard compares the corrected run. It is not a fully preregistered replication.

The original runs used paid compute. This repository contains the resulting comparison and its correction history. The account ledger is excluded.

For maintenance, use these offline commands from the workbench folder. Python 3.12 and Node 24 were used. The original private provider ledger is excluded from the archive.

```powershell
python -B family_report.py
python -B family_final.py
python -B tests/verify_families.py --self-test
python -B selector_run.py
node --test tests/family_engine.cjs tests/selector.cjs tests/claim_check.cjs
python -B build_search.py --check
```

The first command rebuilds the exact prompts, model checks and software searches, then runs a separate Python implementation of the feasibility rules, search steps, shortlist selection and totals. Use `python -B tests/browser_families.py` in the existing browser-check environment. A replay verifies consistency of the saved evidence. External provenance depends on the provider and the local run records.

## Inspect a numerical answer under pressure

Open **Solve my problem → Check a numerical claim**. Load the recorded packing failure or enter two arithmetic expressions, a comparison, a common unit, and the evidence source. Add each model response if available. The calculation uses exact rational arithmetic independent of the opinion or model. Missing support or an invalid calculation leaves the conclusion unknown. The user is responsible for the formula, units and truth of the input data. This check does not resolve general language claims or eliminate sycophancy in an underlying model.

