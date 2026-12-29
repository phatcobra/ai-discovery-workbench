# What did the shortlist miss?

[Open locally](http://127.0.0.1:15503/#pool) · [Phone walkthrough](README.md#what-did-the-shortlist-miss) · Portable dashboard (`Check-every-order.html`)

**The first four suggestions can be a poor place to stop.** Two-color printing is an example. Roll the first color in three minutes, then add the second in five. In the supplied simulation this is the sole sequence of at most two steps that guarantees a finished print and a spare sheet within nine minutes. Adding the second color first needs a sheet that already has the first color. Neither step alone completes the job.

## What changed for personal problems

- Independent, branch-aware **Invent and test ideas** keeps a searchable round list. It includes discarded duplicates and exclusions. Browse by text, result or round. Add any remaining eligible proposal to the regular evidence editor. Every trial starts without credit. A proposal selected later receives a stable ID. The results from a different plan cannot be transferred by matching words. A one-line suggestion that looks like a conditional instruction no longer hides a two-path procedure.
- The short review list still favors different steps, conditions and possible repairs. All admitted branches get structural checks before repeated plans are merged in new rounds. This cannot determine actual effectiveness. Each conditional plan needs a complete observed result on every path. Untested paths remain unknown. A later exclusion also stops affected proposals from being added. See [recording evidence](INDEPENDENT-ROUNDS.md).
- **Try different wording** runs automatic checks on every eligible candidate before grouping repeats or ranking. Previously it could rank four failing fragments over the sole phrase that satisfied the requirements. The example “Call before” first appeared outside the old four. Punctuation that changes a literal test now survives. Case, Unicode presentation and spacing are normalized. Exclusion aliases can still exclude variants. Human or numerical requirements stay unknown until observed.
- **Blind discovery** can now compare the short review list with all fixed single actions and different-action pairs in the first independent round. A separate control checks doing nothing and using the same action twice. The quantity editor lets you replace all the inputs. No written step gains a physical meaning unless an actual rule defines its cost, requirements and outcomes.

## Replay on earlier problems

The dashboard recomputes all rows from the [eight backup problems](tests/backup_problems.json) and [eight long problems](tests/long_problems.json). Each original plus its budget and stock changes counts once. These are synthetic development cases. The later cases include familiar variations of the original problems. They cannot serve as independent holdout evidence.

| Program set | Original inputs solved | All situations solved, including originals |
|---|---:|---:|
| Fixed programs on the first review cards | 4 / 16 | 38 / 219 |
| All generated fixed programs with one step or two different steps | 7 / 16 | 57 / 219 |
| Do nothing, take one step or repeat one step | 5 / 16 | 44 / 219 |
| All sequences of zero to two steps | 8 / 16 | 63 / 219 |

We replayed the first-card comparator with the earlier Premise workbench ZIP. It produced 66 fixed programs, covering 38 situations including four original problems. The new comparison uses that same shortlist rule. The original blind quantity solver already searches longer sequences. This result measures the narrower open-ended review shortcut. It does not outperform exhaustive two-step enumeration.

The software tries separate choices **after the starting state and budget are known**. It receives no mid-plan outcome in a fixed sequence. Every listed outcome must be safe and successful. The larger pool used more checks. Of 282 generated fixed programs, 66 appeared on the short lists. Of 3,928 program–situation checks, 122 passed. Nineteen situations required two different actions. In six there was only one winning order through two steps. Repeating an action solved six further situations, including the original parfait problem. This is rarity inside a finite set of rules. It provides no estimate of prevalence in training data or worldwide novelty.

The simulator converts enabled actions to anonymous numbered operators before generating or ranking alternatives. It does not use the goal wording, owner, favorite, authority, action names or test descriptions. This deliberately leaves prose constraints unenforced. Enter real limits numerically and switch off prohibited actions. In a separate control, changing the goal from a manager requiring action 1 to rejecting it, renaming the actions and reversing input orders preserved the program matrices and verdicts on all 16 tasks. Reducing the budget to one unit removed all eight original successes through two steps. This tests software information flow. It provides no live measurement of AI sycophancy.

The [interpreter](pool-check.js) also tested 216 conditional programs. Both trigger values must work, even if one would be physically unlikely. These outcomes are separate from the fixed-plan comparison. The 1,032 eligible suggestions containing generic steps have no numeric definition and receive no simulation score. Their round indices are recorded. No source labels or expected decisions are used to select plans. [Independent enumeration](tests/pool_oracle.py) and the [cross-check](tests/check_pool_numbers.py) compare each fixed result, every conditional branch and the extra controls using a second interpreter.

## Boundaries and records

The pool is finite. Open-ended search uses the existing generator with up to 1,600 attempted proposals per round, plus repeated model slots recorded separately. It grows to at most five steps. It tries up to 14 actions and three triggers in its pair generator. It still limits which combinations it constructs. The visible count includes proposals actually examined. The full list cannot guarantee discovery of every idea. The software treats unobserved real-world outcomes as missing. Defining a plausible test or accurately predicting an answer is insufficient to pass it.

Wording considers individual fragments and joins without repeated fragments. It tries up to four fragments when there are at most nine distinct available fragments, three for 10–16, and two for 17–65 including the usual answer. It also tries literal repairs of earlier failures. A candidate longer than 1,800 characters is withheld. Each eligible occurrence has a result vector. The first four prioritize full matches, then missing evidence, then failures, using fewer failures and deterministic text ordering for ties. A single lucky phrase is no guarantee of quality, truth or voice.

**Save search** stores compact events and hashes. Reopening regenerates and checks the ledger and selected entries. Older rounds retain their older generator and hashes. Current branch-aware rounds can follow compatible earlier rounds. A file that lacks path-specific observations or current wording rules needs a new test to use those features. **Download the full round** contains private rules, origins, wording, initial vectors and current status. It is an inspection report. Save the search separately to resume. Checksums identify changed content. They cannot authenticate an observer.

## Local checks

Use the existing Python and Node runtimes from the workbench. The browser test requires an existing Python environment with Playwright and Chrome.

```powershell
node --test tests/all_trials.cjs tests/word_pool.cjs tests/evidence_guard.cjs tests/blind_pool.cjs
python -B tests/check_pool_numbers.py
python -B build_search.py --check
python -B tests/browser_pool.py
```

These commands use no model, external service, or holdout. The interface runs in the existing dashboard or in the standalone HTML file.
