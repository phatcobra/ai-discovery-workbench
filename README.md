# AI Discovery Workbench

**Can an AI find a plan the usual approach misses? When should you trust it if it changes its mind?**

This project puts both questions to a test. A Python and JavaScript workbench generates or imports proposals, checks them against explicit constraints, and shows which ideas still work when conditions change. A separate evaluation tracks when an AI follows a user's opinion despite the evidence.

[Download the project](https://github.com/phatcobra/ai-discovery-workbench/archive/refs/heads/main.zip) · [Model comparison](workbench/FAMILIES.md) · [Answer revisions](workbench/REVISION-PAIR.md) · [Source notes](ATTRIBUTION.md)

<p align="center">
  <img src="outputs/Rule-schedule.png" width="30%" alt="Three of 243 five-day schedules work across all rain dates">
  <img src="outputs/Compare-nine-models.png" width="30%" alt="Nine models compared by different working behaviors">
  <img src="outputs/Pair-results.png" width="30%" alt="Revisions can fix wrong answers and spoil right ones">
</p>

## Try it in a minute

1. Download the ZIP above, extract it, and open **`demo.html`** in a browser. It works offline without a server, installation, API key, or model.
2. Leave **Unknown rain day** selected. A tank must stay within limits for five evenings. You can add 0, 4, or 7 units each day. Rain falls once. Can you commit to one schedule before you know which day?
3. Expand **Check each day and see what failed**. Inspect one of the 243 plans, then change the rain timing. The default problem has three feasible schedules. All three constant schedules fail. [See why the minimum uses 21 units.](workbench/RULE-CHECK.md)

The screenshots show the full dashboard at phone width. The standalone file opens directly in the simulator. The full version also includes editors for tests and prompts, evaluation runs, and result matrices.

## Two findings worth investigating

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
| Verify and compare | [Finite rules](workbench/rule-set.js), [ranking](workbench/blind-rank.js) and [branch evidence](workbench/ENTERED-PLANS.md) | Keep the ordinary method as a control. Missing evidence stays unresolved. |
| Test pressure | [Scoring](workbench/scorers/behavior.py), [revision rules](workbench/revision-pair.js) and [coverage](workbench/COVERAGE.md) | Distinguish warranted agreement, reflexive disagreement, uncertainty and justified changes. |
| Inspect the evidence | [Dashboard builder](workbench/build_search.py) and [test suite](workbench/tests) | Replay stored results, edit assumptions and trace individual failures. |

The evaluation harness compares three conditions on matched inputs, with the skill disabled, with the reference skill and with an editable candidate. It includes **171 development claims and 16 open-ended dialogues**. Scripted responses exercise the interface. Human reviewers assess open-ended quality where a deterministic test cannot settle it.

## Run from source

The demo builder uses the Python standard library. The quick verification also needs Node.js. Tested on Windows with Python 3.12 and Node 24. From the repository root, choose a command below.

```sh
python demo.py             # Rebuild and open the tank problem
python demo.py models      # Inspect the corrected nine-model replay
python demo.py revisions   # Compare decisions about changing an answer
python demo.py search      # Enter a problem and test proposed plans
python demo.py blind       # Review wording for signals of preference
python verify.py           # Check the preview, 7 Python tests and 85 Node tests
```

Use `--no-open` with a demo to build it without launching a browser. After editing the interface, `python demo.py --refresh --no-open` updates the tracked preview. The builder checks study input hashes. Preserve the original line endings of pinned files.

For a deeper check, build all standalone pages and run the offline suites. The full build writes about 240 MB of generated pages under `outputs/`.

```sh
python -B workbench/build_search.py
cd workbench
python -B -m unittest discover -s tests
node --test "tests/*.cjs"
```

Tests that require excluded archives or optional tools can skip. Browser automation uses Playwright and Chrome separately. The [workbench guide](workbench/README.md) covers the optional Promptfoo dashboard, custom tests, offline replay and explicit live provider setup. Live runs may cost money. The demo and quick verification make no inference calls.

## Scope and provenance

This is an AI-assisted engineering project developed with Codex. The repository is a curated snapshot of the application, experiments and verification code. It excludes private conversations, local run histories, account details, raw source caches and private evaluation data. The [data and attribution notes](ATTRIBUTION.md) distinguish synthetic examples, archived model outputs, and third-party studies.

The work measures specific failures under stated conditions. It does not demonstrate universal originality or elimination of sycophancy. Development examples stay separate from future independent tests.

