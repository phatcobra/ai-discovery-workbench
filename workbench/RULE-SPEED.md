# Faster numerical verification

[Open Verifier speed](https://phatcobra.github.io/ai-discovery-workbench/#speed) · [Measurement plan](RULE-SPEED-PLAN.md) · [Raw timings](rule-speed-v1/result.json)

**The optimized verifier took 47.8% less time on the test PC.** Median total time fell from 2.943 s to 1.538 s across six paired rounds, a 1.91× speedup. It was faster in all six rounds. The two versions returned identical results on 96 fresh synthetic workloads covering 2,376 query inputs. The workbench now uses [the optimized solver](rule-fast.js) in the dashboard. [The original solver](rule-set.js) stays byte-for-byte intact for the earlier studies.

| Workload | Count | Original median | Optimized median | Ratio | Rounds faster |
| --- | ---: | ---: | ---: | ---: | ---: |
| Small inputs with frequent ties | 24 | 3.649 ms | 3.410 ms | 1.07× | 3/6 |
| Interactive | 24 | 127.193 ms | 80.121 ms | 1.59× | 6/6 |
| Batch with 96 queries each | 24 | 399.342 ms | 224.265 ms | 1.78× | 6/6 |
| Full 32-row inputs | 24 | 2,415.072 ms | 1,233.245 ms | 1.96× | 6/6 |

Each median is computed separately. The 32-row jobs used about 82% of the original time. Small inputs showed little consistent benefit. Individual medians increased on 20 workloads, including 19 in the small group. The largest increase was 0.055 ms. Changes this small can include measurement noise. Expand the slower cases or choose a group on the dashboard. The result measures the solver under Node.js on one PC. Browser rendering, phone performance, AI inference and network latency were outside the measurement.

## How the search worked

The prior scheduling test found little headroom in reordering jobs. A CPU profile of the original solver on known cases located most samples in the partition search, particularly cached child-score lookups. We tried code changes on 20 already-used development tasks before drawing the timed inputs. The software compared the returned summaries, predictions, and a challenge against the original. A binary search for ranks helped less on its own than changing the last split. A three-action special case gave similar final timings to the general method, so the selected implementation handles all two to five actions with one loop.

- Count values strictly below a reading with a binary search in a sorted training column. Repeated values retain their multiplicity.
- With one split left, compute each action's score on the parent and one side. Subtract to obtain the other side's score. Maximize each side separately because the actions can differ.
- A row can contribute at most 132 if any action succeeded, −4 if every action failed, or 0 otherwise. Subtract one for the split. Once a score reaches this bound there is no higher score to find. Only the score pass can stop early. The original reconstruction order still enumerates every tied optimal threshold and its witness.
- Preserve the comparison limit. For each feature count the active rows minus one, then subtract the extra active rows in groups of equal readings. This gives the original number of cuts even when explicit scoring ends early.

A separate [instrumented recount](tests/count_rule_work.py) on temporary copies checked the search charge on every fresh input. Both versions counted 19,731,539 split comparisons. Explicit last-split evaluations in the score pass dropped from 18,305,191 to 16,338,509. Zero-budget cache lookups dropped from 38,060,724 to 1,450,342. These counters cover different operations, so they should not be added. The timing runs used uninstrumented code.

## Evidence and limitations

The [contract](rule-speed-v1/contract.json) pinned the runner, solver implementations and oracle before the system generated the [seed and tasks](rule-speed-v1/input.json). This was one prospective engineering comparison with six repeats of the same inputs. It used no private holdout or model responses. Local hashes detect changes relative to the recorded files. They cannot independently attest to timing or authorship.

The runner verified four combinations of cutoff and witness settings for every query plus one diagnostic challenge per fitted model. Timed calls used typical dashboard or batch options. The order of the two implementations alternated, with the same task order within a round. Each invocation built a fresh model. Input checks, serialization, I/O, scoring the comparison and warmup were outside the timed intervals. Every round's output digests matched. On the 24 small workloads a separate Python enumeration checked all three modes and both cutoff settings, yielding 144 comparisons and 224 witness checks. Two historical replays also reproduced the archived decision hashes across 46,080 mode-specific query records. Finite checks leave open the possibility of an untested edge case.

### Reproduce from this directory

```sh
node rule-speed.cjs replay
python -B tests/check_rule_speed.py
python -B tests/count_rule_work.py
node --test tests/fast_rule_equivalence.cjs tests/fast_rule_replay.cjs tests/rule_set.cjs tests/forward_discovery.cjs
python -B build_search.py --check
```

Replay verifies the inputs, program hashes, complete outputs and timing arithmetic. It does not replace the frozen measurements. In an independent copy without the results directory, use `node rule-speed.cjs freeze` followed once by `node rule-speed.cjs time` for a new study. Retain the old evidence separately. A new measurement requires review before changing the dashboard's pinned evidence. Browser checks use the existing Playwright and Chrome environment with `tests/browser_rule_speed.py`, `tests/browser_rule_set.py` and `tests/browser_branch.py`.
