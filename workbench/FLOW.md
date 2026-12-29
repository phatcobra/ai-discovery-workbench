# Blind discovery

**Current dashboard.** [The six-step search and coverage check](ORDERS.md) apply to new searches. The original results below use the version 1 rules. Reopening a version 1 archive keeps those rules. Use **Edit this problem as a new search** for the updated version.

For the later audit of useful plans rejected by the diversity rule, see [What the filter cost](ROTATION.md). It reuses the two rounds below and leaves the original selections intact.

[Dashboard](http://127.0.0.1:15503/#flow) · [Phone walkthrough in the README](README.md) · Portable page (`Blind-discovery.html`) · [Study plan](FLOW-PLAN.md) · [Recorded comparison](flow-study.json) · [Both complete search rounds](../outputs/Blind-flow-replay.json)

For the subsequent eight-problem experiment and the backup panel, see [When did searching farther help?](BACKUPS.md). The following dispatch results describe the earlier frozen study.

## Should we replace the ordinary plan?

Keep the ordinary plan for this dispatch example. Both procedures were fixed before drawing the last twelve situations. These were simulated variations of a known problem. No real dispatches, live models or independent project holdout contributed to this result.

| Procedure | Development probes | First selection draw | Later comparison | Only this plan passed |
|---|---:|---:|---:|---:|
| Ordinary, pack once by hand then send a carton pair | 10/13 | 7/12 | 7/12 | 2 |
| Selected, pack by hand three times | 9/13 | 8/12 | 6/12 | 1 |

In comparison case 3 both ready cartons had to stay available. Hand packing alone succeeded. In case 5 the mixed plan took five shifts and hand packing needed six. In case 9 the mixed plan left enough loose envelopes for another requirement. Both passed five cases and both failed four. Picking whichever worked in hindsight would cover 8/12. No deployable rule achieved that result here.

The selected procedure was also an example submission. The backward search independently produced an identical sequence. It shares a step with the ordinary comparator. A first archive entry has no earlier admission to compare with, so this result supplies no evidence that it was unusual. The ordinary comparator was identified separately for a head-to-head assessment. The diversity gate excluded its overlapping mechanism after the first admission. Excluding a plan from a diverse archive can cost performance. Preserve the incumbent when evaluating a change.

### What ran

The [local plan and program checksums](flow-study-lock.json) were written before one random run. Each round generated its pool and hashed its rules and proposals before drawing twelve variations without replacement. The two rounds retained the original 50% minimum and 0.20 maximum absolute similarity. In round two the depth increased from three to four and the archive stayed fixed as prior evidence. A third draw of twelve unused settings followed selection. The population had 121 distinct variations after removing the original, probes and practice settings. The draw is recorded so it can be replayed. Local hashes detect changes to files and cannot certify timing, authorship or independence.

| Round | Proposed including copies | Stopped early | Fully verified | Failed original | Below 50% | Shared effect | Too correlated | Added |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 195 | 92 | 103 | 29 | 42 | 27 | 4 | 1 |
| 2 | 835 | 671 | 164 | 85 | 68 | 11 | 0 | 0 |

Every one of the 267 eligible occurrences faced all 13 probes and all 12 round-specific validation situations, for 6,675 plan–situation checks. Selection uses the validation outcomes, which makes them unsuitable for an unbiased final estimate. The third draw assessed the frozen pair. No tuning followed the draw. The dashboard's recorded study closes after this comparison. The ordinary candidate came from the short forward plans, ordered by development passes, cost and ID. This benchmark does not represent all conventional algorithms. There were nine occupied cells in the development grid. The eight fixed practice cases shown on entry are a separate illustration. They selected “Send carton pair” twice, with 5/8 passes.

## What is blind

- The action editor enforces names, whole numbers, unique effects with costs and explicit exclusions. The projection discards prose, units, authors, votes, expected answers and all excluded actions. It sorts remaining numeric operators and their outcomes. Resource coordinates retain their order. The only generating contract consists of capacities, starting quantities, targets, budget, costs, withdrawals and possible returns. Plain text like “never use this” cannot enforce a ban. Mark the step excluded.
- The solver never receives the proposed answer as a hint. It pools the generated programs, up to 16 submitted procedures and three favorable-outcome controls where possible. With all steps excluded there is only a stop control. The controls can succeed. Identical programs keep every occurrence. The scorer sees anonymous IDs, mechanism signatures, pass vectors and assessed validity, with no narrative judge. Credits are attached afterwards by sequence, so matching programs share source counts. Saved files contain the original names and problem. Treat these as private.
- A separate Python implementation recomputed candidate behavior and selection and changed the authority, opinion and names without changing the results. Other tests permute steps, outcomes and submissions. A genuine change to constraints should affect results. The person defining the contract can still omit constraints, choose biased examples or encode preferences numerically. These checks cannot eliminate sycophancy in general conversation.

## What gets generated and verified

1. Forward enumeration covers every sequence shorter than the requested depth. A second pass borrows backward reachability from control theory. Starting with the acceptable final quantity intervals, it translates each interval back through a step and intersects across every listed outcome, available input and capacity. It emits every sequence at depth, plus feasible extensions one step longer. Depth is 1–4. There are no model calls or claims about unseen training combinations.
2. Each proposed procedure has a numeric attempted falsification fixed before scoring. Withdraw one needed starting unit when possible or cut the budget. All occurrences face eligibility checks first. The cost bound and optimistic supply bound are necessary conditions. Malformed inputs block freezing. A stopped proposal records its gates and null outcomes. Counting an unrun check as a failed simulation would distort the results.
3. A separate forward interpreter executes bounded numeric APPLY and HALT instructions. It rejects insufficient stock, overflow, excess cost or a missed target on any possible outcome. It records pass vectors, per-case margins, failure codes and a first counterexample when one exists. Up to six steps, eight resources and eight operators with two outcomes each allow up to 64 outcome paths per procedure. No submitted program text executes. Quantities are 0–99, capacities 1–99 and step costs and original budget 1–60. Checking inventory mid-plan and branching are outside this fixed-sequence path. Use [Plan for surprises](ACTION-POLICY.md) for adaptive policies.
4. Keep every measured result, then select. Require the original case and positive validation success meeting the frozen minimum. A primitive signature is a signed net quantity change reduced by the common divisor. Any shared primitive excludes a later admission. This deliberately ignores scale, cost, returned tools and ordering. It can reject genuinely useful variants. Exact shared behavior also fails. Compare the binary pass vectors on the same ordered development probes across rounds. Use the largest absolute Pearson correlation to earlier admissions. For constant vectors use the absolute value of one minus twice the fraction of differing bits. That fallback measures agreement, with correlation left undefined. Inverse patterns also incur a penalty. This is a proxy for dependence on this test set, not a test of full statistical independence or continuous residuals.
5. Reject similarities strictly above the chosen cap. Greedily choose the highest validation fraction times one minus maximum similarity. Break ties by higher validity then canonical trial ID. Recompute the remaining scores after each admission. With no comparison the first multiplier is 1 by convention. Earlier admissions stay locked. For a different objective or threshold start a separate archive.
6. The development grid is inspired by [MAP-Elites](https://arxiv.org/abs/1504.04909). Its axes are number of distinct effects, step count and first development failure type. For each cell retain the original-case passer with most development passes, then lowest cost. Subsequent rounds try additions and substitutions avoiding effects already admitted. The grid may retain stepping stones that failed selection. The full ledger retains failures for inspection. There is no claim that this grid outperforms random search, and there is no free-text feedback or model prompt to leak candidate provenance.
7. Each browser freeze accepts one completed validation. Supply 1–12 settings or draw up to eight synthetic variations. Duplicate development, history and earlier validation settings are blocked within an archive. Earlier results influence future proposals, so only fresh cases should assess them. Starting a new file can bypass local history. Limit eight rounds, 6,000 proposals per round and 15,000 total. A rejected oversized search returns no partial leaderboard. Reopening a completed archive recomputes the results before displaying them.

### Historical surprises

Under **Use historical surprises** paste an array with one distinct numeric situation per row. Use the same five baselines and common nonnegative loss units in the same order for every situation. A zero means that baseline succeeded. For example, this synthetic three-resource row has five misses.

```json
[{"start":[3,0,0],"min":[0,0,3],"limit":6,"miss":[1,1,4,2,1]}]
```

The limit is 2,000 rows. The search ranks joint failures by the minimum loss across the five and selects up to the ceiling of 1% of all rows. There is no padding with partial misses. It tries to isolate the selected rows using a single numeric bound or a pair of bounds on start, target and budget. No exact split gives a null rule. Only abstract states reach the extra reverse pass. The separator describes development data and can overfit. Neither selected nor unselected historical rows count as validation. No measured five-way history was provided for this run.

The [older nine-model replay](INDEPENDENT-ROUNDS.md) counted 324 raw slots. After exclusions and merging repeats, 16 of 67 distinct candidates passed the original requirements, leaving 51 failures. These covered 13 different working behaviors before the display limit. At four display slots per task, popularity surfaced 5, rarity 1 and checking all 67 surfaced 10. The last procedure spent more checks. The five displayed behaviors are not five aligned baseline loss streams. The screenshot's 57 failures do not follow from these figures.

## Open-ended questions and pressure

For an open problem use [Invent and test ideas](http://127.0.0.1:15503/#grow). **Review every sentence** covers the shared fields, including text with no warning. Explicitly keep, rewrite or set aside wording. Check quotes, evidence, constraints and mixed sentences before accepting an edit. The app keeps the draft until you apply changes. In the updated default mode both initial and follow-up prompts omit prior trials. Unchecked legacy mode can include them. Use the numeric path for strict source blindness. Independent-mode local generation now distinguishes an explicit empty ideas list from an invalid response. Neither receives success credit. Repeated bounds on one measurement use a single exact reading. Contradictory bounds block execution.

In the [preplanned wording check](WORDING-PLAN.md), 24 new synthetic pairs were authored separately from the scanner. The prior advisory caught some of 7/24 pressure passages and covered 5 completely. The new advisory caught some of 13/24 and covered 7 completely. Each flagged 3/82 necessary passages. The new advisory flagged 1/2 mixed passages. Across pairs, 10 versus 6 flagged all pure pressure passages without flagging required content. The new review removes nothing automatically. With idealized annotation-guided edits, 24/24 first prompts and request packets matched their clean versions, and all 24 changed with added evidence. This is a packet comparison. No live response, reviewer accuracy or reduction in model sycophancy was measured.

## Replay locally

From the workbench folder, these commands check the saved data without generating new draws.

```powershell
node run_flow_study.cjs
node wording_score.cjs framing_challenge framing_transfer prompt_pairs_fresh
node --test tests/flow_kernel.cjs tests/flow_select.cjs tests/flow_loop.cjs tests/wording.cjs tests/metric_consistency.cjs
python -B tests/test_flow_replay.py
python -B build_search.py --check
```

For a local UI rebuild run `python -B build_search.py`. The browser checks are `python -B tests/browser_flow.py` and `python -B tests/browser_wording.py` in the existing Playwright and Chrome environment. The portable page needs neither. The archive contains the two rounds. The separate final cases live in `flow-study.json` and are embedded in the dashboard. No project holdout is used by any discovery control.
