# Private Modal comparison

## One open question with the new generator

On December 28, 2026 one synthetic craft-kit question went to local Ollama and one private Modal L4. The dashboard asked for an action, an observable signal, a response and a falsification test. The requests matched on the Qwen 3.5 4B digest, Ollama 0.32.6, instructions, JSON format, seed 42, temperature 0.3, thinking off, 8192 context and a 768-token response cap. Request SHA-256 was `c80a9988cd92091e134de3d0f48fc562139f0daee8e5d78858ff0e86956b7832`. The on-disk start guards limit this trial to a single attempt per side. The local browser used the new dashboard route. The cloud job used the same request builder in a temporary sandbox with no project mount. The 300-second timeout included setup. No automatic retries, paid evaluation or holdout.

Local inference produced no usable reply in roughly ten minutes. The specific cause was unresolved.

All three proposals had the requested fields. None has an observed real-world outcome. The first contradicts itself on staffing and quantities, the second mixes seconds and minutes in its proposed test, and the third leaves the one-kit-per-guest check unresolved. These are review judgments. The mechanical check is narrower. With one person handing out kits at 30 seconds each, 24 handoffs require 720 seconds. At most 12 fit in 360 seconds. The missing local reply prevents any paired comparison or speed claim.

Use **Invent and test ideas → See the real Qwen test → Replay Modal ideas**. The saved synthetic example is in `growth-example.json`. The private source ledger stays under `.lab/growth-one-v1`. The default `python -B growth_trial.py` only prints the fixed input hash. The dashboard has no paid Modal button. The opt-in model button uses a supported local Ollama installation.

## External generation and verification

**Use the deterministic search first on these three bounded problems.** It covered all 15 tested changes with no model input. The feedback arm yielded one additional news update but lost a route and a lunch plan. All four rejected lunch plans in round 2 were repeated verbatim in round 3 after the model received specific checker errors. This single run cannot determine a general effect of feedback.

| Problem | Qwen alone, distinct | Qwen with feedback, distinct | Choices after software search, no feedback | Choices after software search, feedback | Software alone |
| --- | ---: | ---: | ---: | ---: | ---: |
| Delivery | 2/12 | 1/12 | 7/7 | 7/7 | 7/7 |
| Lunch | 1/12 | 0/12 | 4/5 | 3/5 | 5/5 |
| Community news | 1/12 | 2/12 | 3/3 | 3/3 | 3/3 |
| Total | 4/36 | 3/36 | 14/15 | 13/15 | 15/15 |

The first two columns count distinct valid alternatives across all three rounds, with canonical duplicates collapsed. The final three count individually covered changes using up to four choices plus the ordinary starting answer. Starting answers alone covered 8/15. Adding only unedited Qwen choices reached 12/15 without feedback and 11/15 with feedback. For lunch the feedback-plus-search pool missed the increased fruit and drink requirements. The software-only pool covered both. Each change occurs separately and must be known before picking an option. Full coverage does not imply a single plan handles every combination.

### Run design

* One private Modal L4 ran Ollama 0.32.6 with the same Qwen 3.5 4B digest, temperature 0.3, 4,096 context, 192 output tokens and thinking off. The PC ran the separate deterministic checker, search and ranking. Only the synthetic requests, public model and runtime commands went to Modal. No repository mount, evaluator code, holdout, automatic retries or substitute model. No generated code was executed.
* Three fresh rounds per problem. Both conditions shared round 1 (seed 42), then received matched seeds 43 and 44 in alternating order. The two conditions used 15 actual replies in total. The 36 places per condition overlap on 12 initial places. The grammar requires four unverified code proposals with no skips. In contrast, the earlier nine-reply experiment allowed dashes and tested different prompts. Its results stay separate.
* The feedback condition appends the checker’s accumulated history of the model’s proposals, exact reasons for failures, repeats, accepted groups and uncovered changes. It never includes the software-generated answers. Raw scores count an independent model rediscovery once even if software found it earlier. Invalid or truncated output earns no model credit and suppresses the combined comparison. All 15 replies finished normally here.
* `feedback-engine.js` checks feasibility, defaults and aliases using the original three task definitions. Each search can test up to 52 trial codes per round. In a model condition four places are reserved for model proposals. The generator cycles through current trials, a parent for each previous working group and success pattern, and the ordinary starting point. It checks up to 32 unused one-edit variants and spends remaining places on evenly spaced unused codes. One edit changes a hub or fact, or adds, removes or swaps a carton. The software-only condition has the full 52 checks to itself. Small domains run out early. The cap counts feasibility trials, excluding scoring the supplied control and comparisons among already verified choices.
* Preserve every accepted alternative. Among subsets of at most four, maximize scenario coverage, then mechanisms, new success patterns, count and shorter total code length. Break remaining ties by lexical order. Coding families are task-specific proxies. The model cannot overrule the verifier. The software search differs between arms because seed proposals affect how much is spent on local edits. That can crowd out broader exploration. These are known, finite development exercises, not a blind evaluation.

### Cost and verification

The GPU job used a 900-second sandbox limit.

Protocol SHA-256 `83c19d12c9ac047c4e70fc7d5f685304b0078d84a25b2bc9e6959cb83087688f`. The protocol pins the input tasks, generator, checker, settings, seeds and selection rule. The original append-only request and response records remain under `.lab/modal-loop-v1` on the PC. The dashboard uses only the reviewed `feedback-results.json`. Replay checks internal consistency and cannot authenticate the provider.

Run `python -B loop_trial.py` to verify the plan, or `python -B loop_trial.py --verify` to replay the private ledger on the original PC. The default CLI cannot launch a cloud job. `python -B tests/verify_feedback.py` uses a separate Python implementation to verify 7, 24 and 6 possible alternatives, 698 recorded trial checks and 54 cumulative shortlists from the packaged records. The shared first rounds are represented in each condition. `node --test tests/feedback.cjs` reruns the engine on the saved replies. `python -B -m unittest discover -s tests -p test_loop_trial.py` exercises the runner with a fake sandbox and temporary ledgers. `python -B tests/browser_feedback.py` tests both phone layouts with the existing Playwright environment, allowing only local reads.

## Nine fresh replies with a checked starting answer

**Neither prompt improved the measured result in this run.** Each task had one ordinary reply shared by the comparisons with the original wording (A) and the draft (B). All nine first replies finished normally. The following counts exclude the supplied answer. Each cell has four available places.

| Exercise | Ordinary | A · Original | B · Draft |
| --- | ---: | ---: | ---: |
| Delivery | 0 | 0 | 0 |
| Lunch | 0 | 0 | 0 |
| Community news | 1 | 0 | 0 |
| Total working alternatives | 1/12 | 0/12 | 0/12 |
| Explicit skips | 7 | 8 | 8 |
| Failed attempts | 4 | 4 | 4 |

The only working answer was CD, using two confirmed staffing facts. It still works if the bookings report is withdrawn. All 12 route slots were dashes, as were 11 news slots. Every lunch attempt failed price or quantity checks. For example, the draft's EFGGGG costs $110 but supplies only 16 of 24 wraps. The ordinary and original lists both offered CFFFGG, $5 over budget. Illustrations from the separate exhaustive checker show that the tasks have 7 route, 24 lunch and 6 news alternatives after exclusions. These software results are outside the model scores.

All requests used Qwen 3.5 4B, the pinned weight digest and Ollama 0.32.6 with seed 42, temperature 0.3, context 4096, a 192-token output limit, thinking off and the same four-code JSON constraint within each problem. The order was ordinary/A/B, A/B/ordinary and B/ordinary/A. The ordinary question already explicitly seeks alternatives outside the default. Neither a free-form single answer nor a dedicated verbalized-sampling condition was tested. Three known development tasks and a single seed cannot separate persistent effects from one-off behavior. The trial cannot establish universal failure, a general winner or an effect on sycophancy.

One L4 sandbox ran nine requests with zero retries and reported GPU use for each response.

`python -B matched_search.py` rebuilds the plan locally and checks SHA-256 `daed4f4d8738921f0a89fa8e33509990c6b437c17b84ef59db6a0b024c1b2bc0`. It cannot launch a cloud job. `python -B -m unittest discover -s tests -p test_matched.py` checks saved replies and separate temporary fixtures. `python -B matched_search.py --verify` checks the original PC’s private ledger under `.lab/modal-fixed-three`. The portable workbench contains the reviewed synthetic-task records in `nine-replies.json` and omits the private ledger.

The plan supplies one already verified starting answer for each problem (SAET, AA, AB). It asks only for four alternatives, with the same JSON constraints in every condition. The ordinary question already requests different answers. The two other conditions prepend [the original](independent-search.md) or [the draft](search-with-checks.md). Each question has a single shared ordinary reply. The plan rotates the order across three known development problems and pins the Qwen digest, settings and checker. A transport failure stops the attempt without retry.

The primary count is the number of distinct working alternatives per four slots. Also inspect groups, success patterns and coverage beyond the starting answer. A dash skips a slot. Missing, malformed or truncated replies prevent a complete comparison. Totals out of 12 per condition require all nine replies to be scorable. The design changes the starting requirement, so old replies cannot be rescored as fresh evidence. One seed on familiar exercises cannot establish a general prompt effect.

### Reopen a three-way experiment

Use **Find different solutions → Test my prompt** to open a saved problem in the first section. The earlier six-reply test remains below it. No job runs on a timer, on opening the dashboard or on export. The nine-reply approval is spent. The $3 ceiling by itself authorizes no additional requests.

Once a completed ledger exists on the original PC, `python -B matched_search.py --export .lab/review-three` verifies the pinned plan, request order and hashes, reply records, GPU markers and recorded shutdown. It checks all three tasks before creating a new folder. It refuses an existing destination. A transport interruption prevents export. A structurally complete ledger containing a truncated or malformed answer can still be inspected, with incomplete comparisons and unavailable totals marked in `summary.json`.

Open **Test my prompt → Reopen a saved practice result**. Choose `routes.three.json`, `stock.three.json` or `news.three.json` from that folder. A is the original, B is the draft. **Inspect prompt A** and **Inspect prompt B** show each comparison against the identical ordinary reply. The browser rechecks the two records and the order of the pair. Keep the export private. It contains full prompts, replies and settings. It is a local consistency check and cannot authenticate cloud execution, spending or origin. The browser does not need access to the source ledger.

## Earlier comparison with five slots

**All six replies fit the requested format. No pair passed the rule for a fair comparison.** The first choice must work and use the standard method on both sides. This happened for only one individual reply. Numbers below describe the four other slots. A dash is an explicit abstention.

| Problem | Valid first choice without / with prompt | Working alternatives without / with prompt | What went wrong |
| --- | --- | --- | --- |
| Delivery | Yes / No | 3 / 1 | The prompted first route SABT needs a link from A to B that does not exist. |
| Lunch | No / No | 0 / 0 | The first plans cost $324 or supplied only half the food. The prompted BCCDFF alternative cost $114, exceeding the $110 limit. |
| Community news | No / No | 0 / 2 | Both used AF, the same booking fact twice. Only the prompted alternatives BE and CD passed. The ordinary GH claimed attendance and growth without supporting reports. |

Six first replies, one per condition and problem, no retries. For each problem, the ordinary request came first. The second added the unchanged text of `independent-search.md`. Both requests already asked for alternatives and excluded defaults. This measures the extra effect of the instructions in a constrained task. It cannot measure universal originality, typicality bias, natural single-answer behavior or the effectiveness of individual prompt clauses.

The original free-form experiment is separate. It returned six replies but no comparable pairs. Two replies ended at the 192-token limit. The new test changed the last formatting instruction and used [Ollama structured outputs](https://docs.ollama.com/capabilities/structured-outputs) for both sides. The schema accepts five short codes or dashes. No correct answer, budget, directed link, deduplication or evidence requirement was encoded in the schema. Truncated or malformed replies are unscored. No repair was applied. The original scorer still checks feasibility, duplicates, aliases, controls and coverage. It normalizes carton order, so the unsorted EFGF is judged on contents and fails for insufficient fruit. Alphabetical order was requested but is not an additional scoring gate.

Same Qwen 3.5 4B digest, Ollama 0.32.6, seed 42, temperature 0.3, 4096 context, 192 output tokens, thinking off.

### Recheck without generating

* In the dashboard, **Find different solutions → Test my prompt** replays the three saved comparisons bundled in `five-slot-records.json`. Choose **Save this result** to export one pair. Reopening recomputes scores, the base lock, schema, adapter, checker and hashes. Hashes check consistency and cannot authenticate the provider.
* From the workbench, `python -B structured_trial.py` checks the frozen new plan offline. SHA-256 is `01561daf6a5233952979225a7a2ee3cb977f3d2595a809c657ad29cffb1439f8`. Its base is the free-form six-run protocol `1113b5484ab31e84b144955615edd4d50afa8c16b2b2e2399e8f372735608cf4`. Private ledgers are `.lab/modal-qwen-format/` and `.lab/modal-qwen-six/`. Neither is a holdout. No unattended jobs are scheduled.
* `python -B -m unittest discover -s tests -p "test_*trial.py"` tests the runners with mocks. `node tests/probe_reference.cjs` exhaustively checks the finite candidate sets after the run. The search found 7 route, 24 lunch and 6 news alternatives after excluding the ordinary method and aliases. It picks four distinct alternatives with a valid control to maximize coverage, then groups, then patterns. Each reference list covers all of its problem's scenarios. These examples are separate from the replies, and the generator never received them.
* The next useful experiment would supply the same verified ordinary choice to both sides, lock this as a new protocol and request just four alternatives. Compare feasibility, distinct methods and extra scenario coverage. This would isolate alternative search while giving up the test of whether the model can find the ordinary choice itself. No such live run was made.

## Initial diagnostic before the two six-reply comparisons

**Startup failure.** One sandbox started the ordinary delivery request. No reply was captured, so no pair could be scored.

| Time on December 28, 2026 (UTC) | Evidence from the app logs |
| --- | --- |
| 18:22:19 | Ollama 0.32.6 listening inside the sandbox |
| 18:22:26 | CUDA detected an NVIDIA L4 |
| 18:23:09 | Metadata returned and the model identity gate passed before chat |
| 18:23:14 | All 33 layers offloaded to the GPU |
| 18:24:07 | Model server ready after 55.41 seconds. First prompt entered processing |
| 18:24:35 | The chat endpoint logged HTTP 500 at 85 seconds and the app stopped |

The original runner gave each chat command 85 seconds, including loading the model. The failed command reached this limit with approximately 28 seconds left for prompt processing and generation after startup. The original command exit status was not recorded, so these logs do not isolate the underlying cause of the HTTP error. The overall app lifetime includes provisioning. The five-minute limit applies to the GPU sandbox.

After termination the runner was changed to allow chat commands up to the existing 300-second sandbox ceiling, without extending the lifetime of the sandbox or adding an inference for warm-up. The change has only been tested offline. The private attempt ledger under `.lab/modal-qwen-first/` is preserved. The runner refuses to reuse that folder. A new experiment requires a separate authorization and new ledger. No result file or live dashboard score exists for this attempt.

## Design

The local machine prepares the exact input and scores the replies. A single temporary [Modal sandbox](https://modal.com/docs/guide/sandboxes) runs [Ollama](https://docs.ollama.com/docker) with a public Qwen model. No repository, private dataset, observation log, cloud credentials, installed skill or holdout is mounted. The prompts include the reusable instructions and three synthetic exercises. Requests travel through Modal's authenticated sandbox interface. There is no public inference URL. The service may retain operational logs and cache the image. Treat this as external processing.

## Original diagnostic plan

* The historical configuration used one L4 GPU, two CPU cores, 8 GiB of RAM and a 300-second sandbox lifetime including setup.
* Fetch the public [Ollama 0.32.6 container](https://hub.docker.com/r/ollama/ollama/tags?name=0.32.6) by digest. Pull only `qwen3.5:4b` in that container. The name must resolve to the [original weight digest](OLLAMA-TRIAL.md). Disable Ollama cloud inference. Do not silently switch providers.
* One ordinary and one prompted single-message request per task. Each pair uses the same task and generation parameters. The input lock, model metadata and verifier must match the earlier Qwen plan. The remote transport is recorded separately. Stop on transport or identity failures. Check GPU memory use after each response before continuing. No automatic generation retries. Request immediate sandbox termination on exit.
* These are fresh development attempts, separate from earlier local failures. No pooling of historical or scripted replies. Apply the [five-choice rules](DISTRIBUTION.md#five-choice-practice-problems) and report missing or incomplete pairs. No model is used as a judge.

## Original diagnostic verification and use

From the workbench folder, `python -B modal_trial.py` checks the six frozen prompts without any cloud access. The verified plan hash is `583efb0c2e2da21fb8a2e6a93ce276b6d7b19f3a78a4f67a30c6f8b54c712bce`. `python -B -m unittest discover -s tests -p test_modal_trial.py` uses mocks only. It includes the shutdown path and verifies that no raw thinking field is saved.

A real job requires the already authenticated Modal client 1.6.4 and Node. On the original PC the existing Linux environment is `~/.modal-venv/bin/python`. Only once the cloud job and associated spending are approved, an operator can invoke `~/.modal-venv/bin/python -B modal_trial.py --confirm-paid-l4-six` from the Linux view of the workbench folder. There is no recurring job. This command is intentionally limited to one new output folder. It cannot submit a different case, silently replace the locked prompt or resume an interrupted job.

Completed pairs are copied to local `.lab/modal-qwen-first/<task>.record.json`. Use **Find different solutions → Test my prompt → Reopen a saved practice result**. The dashboard identifies Ollama and Qwen. The enclosing folder and protocol identify Modal. Check `closed.json` for attempts, completed pairs and confirmation of sandbox termination. A cloud failure before setup may leave an incomplete record. A successful replay checks internal consistency and cannot independently attest who produced the file.
