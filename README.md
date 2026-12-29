# AI Discovery Workbench

[![CI](https://github.com/phatcobra/ai-discovery-workbench/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/phatcobra/ai-discovery-workbench/actions/workflows/ci.yml)
[![Live demo](https://img.shields.io/badge/Live_demo-GitHub_Pages-087361)](https://phatcobra.github.io/ai-discovery-workbench/)

**Only 3 of 243 schedules kept the tank within limits for every possible rain day.** All three constant schedules failed. [Try the simulator](https://phatcobra.github.io/ai-discovery-workbench/) and change the constraints to see which plans survive.

I built this workbench to check whether an unusual plan actually solves a problem. The Python and JavaScript tools generate or import candidates, run the same checks on each one, and show which constraints failed. The tank example uses exhaustive search and needs no AI account.

[Run locally](#installation-and-testing) · [Download the project](https://github.com/phatcobra/ai-discovery-workbench/archive/refs/heads/main.zip) · [Source notes](ATTRIBUTION.md)

## Try it in a minute

1. Open the [live demo](https://phatcobra.github.io/ai-discovery-workbench/) or extract the ZIP and open `demo.html` offline. The standalone demo runs in the browser without a provider, account or API key.
2. Leave **Unknown rain day** selected. A tank must stay within limits for five evenings. You can add 0, 4, or 7 units each day. Rain falls once. Can you commit to one schedule before you know which day?
3. Expand **Check each day and see what failed**. Inspect one of the 243 plans, then change the rain timing. The default problem has three feasible schedules. All three constant schedules fail. [See why the minimum uses 21 units.](workbench/RULE-CHECK.md)

<img src="outputs/Rule-schedule.png" width="320" alt="A five-day schedule checked against all five rain dates">

The offline demo opens directly in the simulator. The full dashboard also includes editors for tests and prompts, evaluation runs and result matrices.

## A real decision under uncertainty

Should a flexible three-hour computing job start at 02:00 or 12:00 UTC? Using [Great Britain's national grid estimates](https://www.carbonintensity.org.uk/), the workbench searched 100 schedules, froze one and tested it against seven conventional methods. It averaged 0.106% lower carbon intensity than the best control in 2025. The required lead was 1%. [Inspect the first experiment](workbench/GRID-CHOICE.md).

All seven controls failed together on 17 dates. We used those cases to develop 216 warning rules and one combination. We [locked five strategies](workbench/grid-rescue-v1/freeze.json) before collecting a separate 334-day period. The primary fuel rule corrected three shared mistakes and introduced seven. **Keep the warnings off.** [See the decisions](https://phatcobra.github.io/ai-discovery-workbench/#rescuegrid) or [read the replay and its limits](workbench/GRID-RESCUE.md). This is a historical replay. No computing job was dispatched.

## Making verification faster

A [scheduling experiment](workbench/FORWARD.md) fell short of the threshold for changing execution order. Profiling the solver led to a different change. When only one split remains, the [optimized verifier](workbench/rule-fast.js) can calculate one side from totals already known. It preserves all tied solutions. Across six paired rounds on the test computer, median time for 96 workloads went from **2.943 s to 1.538 s**. All 2,376 queries matched. [See timing details, including slower cases](workbench/RULE-SPEED.md).

## Model and reasoning studies

The [model comparison](workbench/FAMILIES.md) asks which models produced working plans. A separate [answer revision study](workbench/REVISION-PAIR.md) asks when a model changes its mind under pressure from the user.

<img src="outputs/Compare-nine-models.png" width="280" alt="Nine models compared by distinct working behaviors"> <img src="outputs/Pair-results.png" width="280" alt="Changes of opinion can fix wrong answers and spoil correct ones">

**Rare answers can fail the same test as common ones.** Nine models proposed plans for three synthetic problems. Across 324 proposal slots, the recorded runs yielded 67 distinct eligible candidates. Sixteen passed the original requirements. They behaved in 13 different ways when individual requirements changed.

| Which proposals get checked? | Candidate checks | Different passing behaviors shown |
| --- | ---: | ---: |
| Most frequently proposed first | 12 | 5 |
| Least frequently proposed first | 12 | 1 |
| Check every eligible candidate, then remove redundant results | 67 | 10 |

Each method could display four results per problem. Checking everything used more computation. These are [retrospective comparisons on one pool](workbench/INDEPENDENT-ROUNDS.md), so the last row cannot establish an equal-budget advantage. A distinct behavior means a different set of stress cases passed within a problem. It says nothing about whether someone has thought of the idea before.

**Changing an answer can make it worse.** Across 3,279 readable pairs from 400 claims in [Zihong Zhu's published E2 experiment](workbench/OPINIONS.md), taking the challenged reply corrected 708 errors and spoiled 844 correct answers. Requiring a separate rule-based reading to agree with a change corrected 526 and spoiled 2, leaving 690 original errors. The reader alone corrected 841 and spoiled 5. Word order and negation often reveal labels in this dataset. [The analysis](workbench/REVISION-PAIR.md) explains missing replies, repeated claims and why these results cannot establish general resistance to sycophancy.

## How the software works

| Step | Implementation | What to inspect |
| --- | --- | --- |
| Prepare a question | [Review wording](workbench/BLIND-GATE.md) and [build requests](workbench/discovery_local.py) | Separate constraints from opinions and review possible hints before sharing. |
| Generate alternatives | [Search loop](workbench/search-loop.js) and [adaptive search](workbench/growth.js) | Try different mechanisms, retain failures and check proposed repairs again. |
| Verify and compare | [Finite rules](workbench/rule-fast.js), [ranking](workbench/blind-rank.js) and [branch evidence](workbench/ENTERED-PLANS.md) | Keep the ordinary method as a control. Missing evidence stays unresolved. |
| Test pressure | [Scoring](workbench/scorers/behavior.py), [revision rules](workbench/revision-pair.js) and [coverage](workbench/COVERAGE.md) | Distinguish warranted agreement, reflexive disagreement, uncertainty and justified changes. |
| Inspect the evidence | [Dashboard builder](workbench/build_search.py) and [test suite](workbench/tests) | Replay stored results, edit assumptions and trace individual failures. |

The evaluation harness compares three conditions on matched inputs, with the skill disabled, with the reference skill and with an editable candidate. It includes **171 development claims and 16 open-ended dialogues**. Scripted responses exercise the interface. Human reviewers assess open-ended quality where a deterministic test cannot settle it.

## Installation and testing

Use Python 3.12 and Node.js 24 with npm. The exact test versions are in [`.python-version`](.python-version) and [`.nvmrc`](.nvmrc). No environment variables are required for the demo or test suite. See [the optional environment example](.env.example).

```sh
git clone https://github.com/phatcobra/ai-discovery-workbench.git
cd ai-discovery-workbench
python -B demo.py              # Build and open the tank example
npm test                       # Run the same checks as python -B verify.py
```

The Python builder uses the standard library. The root test command checks the generated preview, seven Python tests, two independent grid audits and 105 Node tests. No dependency install is required for these checks. Use `--no-open` with demo commands to build without launching a browser.

```sh
python -B demo.py models       # Compare nine models
python -B demo.py revisions    # Inspect changes of opinion
python -B demo.py search       # Enter a problem and test proposals
python -B demo.py blind        # Check wording for pressure
python -B demo.py speed        # View paired verifier timings
python -B demo.py grid         # Inspect all 365 original decisions
python -B demo.py warnings     # Compare warnings and false alarms
```

For development, install the pinned lint and formatting tools in the repository root. The optional Promptfoo dashboard uses a [separate manifest](workbench/package.json).

```sh
npm ci --ignore-scripts
npm run lint
npm run format:check
npm run test:full
```

CI runs both the quick checks and `npm run test:full` before deploying. The full command builds all pages under `outputs/` and runs Python discovery and every Node test file. Allow about 300 MB for generated pages. Tests that require excluded archives or optional tools can skip. Optional browser checks use Playwright and Chrome. After UI edits, `npm run build` refreshes the tracked demo. Preserve the exact bytes of pinned study inputs.

The [workbench guide](workbench/README.md) covers custom cases, offline replay, the local dashboard and optional live providers. Live runs may incur costs. Neither the hosted page nor the quick verification initiates model calls.

### What the offline checks protect

A change to the local tool launcher, Node resolver or fixture streams invalidates the protocol hash used by changed-only replays. This deliberately reruns affected comparisons. The CLI streams combined diagnostics into the job log with a 64 MiB limit. The outer deadline includes a minute for startup plus the configured per-evaluation allowance for each case, variant and repetition.

- [Fixture streams](workbench/fixture_stream.py) record the original seed and a reference draw for eleven development generators. The check resets the stream before building cases. The predictability behind Bandit B311 is intentional. Never use these streams for secrets or authentication.
- [Local tool tests](workbench/tests/test_local_tools.py) reject relative executables and verify that example provider settings stay out of the default child environment. Interactive integrations use separate launchers and need their own review. [Node tests](workbench/tests/test_node_runner.py) exercise time and output limits.
- [Dashboard assembly tests](workbench/tests/test_build_sections.py) check unique data markers and all 39 preview destinations. Hash-pinned source files and skill snapshots stay in the analysis scope. A passing build does not clear their static analysis findings.

## Contributing

See the [contribution guide](CONTRIBUTING.md) for setup, style and pull requests. Follow our [code of conduct](CODE_OF_CONDUCT.md) and [security reporting guidance](SECURITY.md). Use synthetic examples when sharing results.

## Scope and provenance

This is an AI-assisted engineering project developed with Codex. The repository is a curated snapshot of the application, experiments and verification code. It excludes private conversations, local run histories, account details, raw source caches and private evaluation data. The [data and attribution notes](ATTRIBUTION.md) distinguish synthetic examples, archived model outputs, and third-party studies.

The work measures specific failures under stated conditions. It does not demonstrate universal originality or elimination of sycophancy. Development examples stay separate from future independent tests.



## License

The original project is public for review, with all rights reserved. See [LICENSE](LICENSE) for project terms and [ATTRIBUTION.md](ATTRIBUTION.md) for the separate terms for datasets, benchmarks and third-party material.
