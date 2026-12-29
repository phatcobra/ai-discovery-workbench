# When did searching farther help?

[Open the dashboard](http://127.0.0.1:15503/#flow) · [Using your own problem](README.md) · [Plan](BACKUP-PLAN.md) · [Checksums and seed](backup-lock.json) · [All trial data](backup-study.json)

## Decision

**Keep the ordinary plan if it fits the observed situation. If it fails, check short procedures, then try the complete frozen pool.** A proposed sequence must work for every listed outcome. If no procedure qualifies, the software abstains. This is the case inspector's rule for this bounded problem type. Its coverage equals the full pool's coverage by construction. It has not been tested as a live decision process outside the simulator.

Use the distinct-backup filter to study different methods. Making that filter a requirement for all help would have discarded useful procedures. In particular, none of the five cases requiring a longer sequence were covered by the strict backup. The case inspector keeps such procedures separate from the archive of different methods.

## What the test found

All counts below use the same 48 post-selection simulations for each of eight problems. The short search considers every zero-, one- and two-step procedure. The full search considers all frozen proposals, including longer ones. The backup columns give the ordinary plan priority whenever it works.

| Problem | Trials | Ordinary alone | Strict backup rule | One backup by coverage | Short search | Full search |
|---|---:|---:|---:|---:|---:|---:|
| Choir rehearsal | 92 | 15 | 25 | 25 | 29 | 30 |
| Clay tiles | 43 | 9 | 9 | 9 | 19 | 19 |
| Tower puzzle | 266 | 10 | 10 | 10 | 31 | 35 |
| Sky images | 88 | 23 | 23 | 34 | 40 | 40 |
| Parfaits | 43 | 12 | 12 | 18 | 24 | 24 |
| Rainwater | 88 | 18 | 18 | 24 | 24 | 24 |
| Two-color print | 159 | 13 | 13 | 16 | 22 | 22 |
| Audio clips | 88 | 9 | 9 | 9 | 13 | 13 |
| **Combined** | **867** | **109** | **119** | **145** | **202** | **207** |

The strict rule qualified one backup in the choir task. A menu limited to the first strict backup performed identically to the full strict menu. Zero losses against the fixed incumbent follow directly from checking it first. The useful empirical question is how many misses were recovered. A coverage-only rule using at most one additional plan recovered 36 cases. Strict filtering recovered 10, all in one problem. Searching the full pool covered five more than replanning with short procedures and still missed 177. No result here establishes that there is no solution outside the bounded pool.

**Why the correlation caveat matters.** The sole backup had a zero pass vector across all 14 early probes. It rescued three of twelve selection situations. The frozen method compared its constant vector by an agreement fallback, giving a difference multiplier of 1. Pearson correlation was undefined. Its ten later rescues are observed. Low correlation is unproven. The case inspector now marks such backups unconfirmed and separately shows the choice if measurable correlation is required. This additional evidence check was introduced after inspection. It would leave no measured backup in this experiment and carries no fresh performance claim.

## What counts as unusual here?

The full search yielded four tower puzzle cases and one choir case where no procedure of two steps or fewer worked. Counts below merge identical sequences only after verification. An effect set is the set of signed, normalized physical changes. It ignores order, magnitude, cost and repeated steps, so it can merge different plans.

| Problem and case | Working / distinct sequences tested | Passing short sequences | Different effect sets among successes |
|---|---:|---:|---:|
| Choir 38 | 3 / 89 | 0 / 21 | 1 |
| Towers 15 | 3 / 263 | 0 / 43 | 1 |
| Towers 20 | 9 / 263 | 0 / 43 | 2 |
| Towers 21 | 12 / 263 | 0 / 43 | 2 |
| Towers 38 | 3 / 263 | 0 / 43 | 1 |

In choir case 38 the longer procedure creates guide tracks, uses a recording to study one part, then pairs sections under one leader. It uses six of seven ten-minute blocks. Both listed outcomes meet the target. The three working sequences use the same set of effects. The dashboard exposes their differences. A low fraction here describes the search space and this particular case. It gives no frequency estimate for human thought or model pretraining.

## How the controller works

1. A separate author generated [eight synthetic problems](tests/backup_problems.json) with a requested mix of easier and more constrained situations. The author knew the format and that short ordinary approaches were wanted. A local lock pinned the inputs, code, settings and seed before the comparison. Development probes, twelve selection situations and 48 later assessment situations were disjoint within each task. These are related variations of small artificial problems. No project holdout or measured field data was used.
2. A procedure that fails the original case can work in other circumstances. The conditional evaluator therefore revisits every occurrence, skipping only universal impossibilities. It checks total cost over 60 or a single withdrawal or return exceeding capacity, then runs all eligible procedures across all probes and validation cases. All 867 passed the cheap gates in this study. Separate tests cover both early exits and a missing incumbent. See [the earlier study](FLOW.md) for the different original-case eligibility rule.
3. Protect the strongest short original-case passer by development coverage, then cost, length and trial ID. Select a backup only if it covers at least one incumbent miss and their combined validation rate meets the stated minimum. Measure effect overlap and absolute binary pass correlation against the incumbent and earlier strict backups using the backup alone. Use the fixed-plan selector's score with the combined validity. The comparison limit was 0.20 and the minimum was 50%. The other one-backup rule picks by coverage without the similarity gate. The two replanning controls can inspect more procedures at use time. Different budgets matter.
4. Before execution, the compiler computes the permissible starting ranges over every possible branch with a zero target, total cost and the worst net change per resource. A procedure can run when the observed starting amounts are in range, the budget covers cost and each starting amount plus its worst change meets the new target. Branching uses only inputs known at the start. The independent forward evaluator subsequently checks the actual outcomes. A single extremely unlikely listed failure still rejects the procedure.
5. For your own problem, use **Find a backup for a different situation** after a frozen search of depth two or more. The original fixed-plan rankings and the conditional analysis use different eligibility rules. **Save backup checks** stores the original archive, computed policies and every tried situation, including failures and all case-specific checks. This is an inspection report, separate from **Save full archive**. The tab allows up to sixteen exploratory checks and closes further rounds after a check. Reopening an earlier file or starting over cannot prevent intentional reuse. Treat all inspected settings as development data. No cross-file uniqueness or external validity is implied.

## Independent checks and replay

The independent Python implementation enumerated the alternative outcomes of every sequence. It checked 867 signatures, 22,956 development and selection outcomes, 41,616 plan and assessment combinations and 2,304 route choices or abstentions. Replacing the authority language and every display name left all eight locked numerical results unchanged. On the separate open-ended route, a 12-round paired protocol test checked prompt and local request identity when private histories differed. The default follow-up now keeps history on the device. Shared fields are still free text and can carry preferences. These are software checks. No live AI behavior was measured.

Run the following from the workbench folder. The first command replays the existing seed and checks the stored records. The browser exercise uses the existing Playwright environment.

```powershell
node run_backup.cjs
node --test tests/backups.cjs tests/independent_rounds.cjs
python -B tests/test_backup_replay.py
python -B build_search.py --check
python -B tests/browser_flow.py
```

The comparison has a small, known grammar and limited budget. The historical eight-problem results remain fixed, including the fallback's limitations. No claim of universal novelty, generalization, or elimination of sycophancy follows.
