# When reports share a source

[Open the planner](http://127.0.0.1:15503/#checks) · Offline copy (`What-to-check-next.html`) · [Step-by-step examples](README.md#what-should-i-check-next)

First ask whether three people saw three independent observations or forwarded a single reading. Then ask whether the underlying record or calculation could contradict everyone. The dashboard now separates these two checks.

## Fixing the previous delivery failures

A synthetic dispatcher must choose one route through two available hubs. At most two hubs are closed. The [earlier plan](NEXT-CHECK.md) allowed one bad report. We tested its worst cases against a new plan allowing two.

| Delivery procedure | Adaptive worst case | Confirm each answer before continuing | Best fixed list |
|---|---:|---:|---:|
| All reports reliable | 3 | 3 | 4 |
| One error | 6 | 7 | 10 |
| Two errors | 9 | 11 | 16 |

These bounds assume a fresh source at every check. For a truthful decision tree of depth d, waiting for e+1 matching answers before each step costs at most (e+1)d+e reports with e possible errors. A last-step disagreement can attain that bound. The adaptive procedure can use evidence from different questions jointly.

- On the original 227 paths with two actual false reports, keep the same true closures and flip the same two report positions. Questions can differ. The new policy reached both positions on every path. It preserved 139 successes and recovered all 88 failures. It took 1,657 readings instead of 1,149. A six-reading stop would answer just 12 correctly and leave 215 undecided.
- Enumerating the new plan separately gives 22/22 paths with no error, 145/145 with one, 473/473 with two and 609/993 with three. The 384 failures with three show the guarantee's limit. Only flips reached before the policy stopped were counted. These are deterministic tests using a known map, not independent field trials or estimates of event frequency.
- One local change matters. B is closed. Two incorrect claims that B is open can cause the original policy to route through B. If the second is a copy of the first, recording the link stops the duplicate ruling out the true situation. The policy then asks for additional evidence and uses C and E. This result depends on being told the correct source relationships.

### Your own table

The general planner allows zero, one or two incorrect **origins**. It tracks the number of distinct sources contradicting each situation. Any number of false reports from a single origin count once for that situation. A group that gives incompatible readings for one fact contradicts every situation. It consumes an allowance and triggers a warning. More than the allowed number rules the situation out. If no situations remain, check your assumptions. An option requires a verified pass for every remaining situation. Unknown and conflicting outcomes never count as passes.

The plan assumes access to fresh sources for future checks. A linked report does not count as a new source. It can add a new fact or expose a contradiction. An exact copy changes nothing. The displayed worst-case counts hold with fresh sources, while replies that repeat the same claim can delay a decision indefinitely. The file allows up to 64 recorded events. Unavailable checks are retired. The criterion for deciding a question remains the same after each change. Preferences go only to the counterexample display.

Each saved observation can name the zero-based index of an earlier original reading in its optional `from` field. An index must refer directly to a recorded origin. Old files without links use a separate origin for each observation. Rebuild the run if their source labels hide shared evidence. Files store private text in plain JSON. Reopening recalculates choices and checks the sequence, without authenticating identities or observations. Distinct source names alone cannot establish independence.

The adaptive search retains bit sets of situations with two, one or zero errors left. With fresh sources a mismatch moves a situation down one level, eliminating it at zero. Grouped past reports are recomputed from the union of mismatches within each group. For any split both successor states have lower total remaining allowances plus live situation count. Try every useful split, minimizing the larger remaining depth. A fixed list can be limited to 2e+1 copies per measurement, because that many always establish its truth by majority. Check the whole group compatible with each truthful answer string and every allowed set of flipped positions. In the two-error search, a flip adds one to the distance of a matching row and subtracts one from a mismatching row. The independent Python implementation instead enumerates the report strings.

## A procedure for any error allowance on a two-stage choice

Select **What if more than two sources are wrong?** to edit a second, specialized problem. Name three resources in each of two groups. A valid choice uses one resource per group. Each must be compatible with at least two of the three opposite resources. All valid pairs of available resources must be acceptable solutions. At most two resources in total can be unavailable, and the situation must stay fixed. Each binary check measures just one resource. Count every false report separately, even when errors share a cause. Use a fresh original source for each check. This procedure does not share the grouped planner’s log.

For every nonnegative integer e bounding those errors, the **minimum worst-case number of adaptive checks is 3e+3**. The best list fixed in advance needs **6e+4**. The editable screen limits e to 0–100. The argument describes a family of finite decision problems. No claim of historical priority is made.

### Constructing the adaptive rule

Let r start at e+1. Keep a reduced set of reports with at most r−1 errors and preserve the full record separately. Positive means available. Negative means unavailable. The only way to discard reports is to remove exactly three including at least one guaranteed mistake. Each such removal reduces r by one.

1. In the ordinary state keep zero, one or two single negative reports on distinct resources. Retained positives must fit on the two endpoints of one permitted pair. Counts on those endpoints differ by at most one. An endpoint with no positives can be replaced. With no positives an eligible pair always exists. Removing any two resources leaves either three against one, two against two or more, and each resource originally had at least two neighbors.
2. If there are fewer than two negatives, finish when each endpoint has at least r positives. With two distinct negatives, r−1 positives per endpoint suffice. For either selected endpoint to be unavailable, its positive reports and at least one of the other two negative reports would all have to be wrong. That would take at least r mistakes.
3. Ask about the endpoint with fewer positives, breaking ties in a fixed order. A positive preserves balance. If a negative contradicts an existing positive, remove the contradictory pair and a positive from the other endpoint. That other positive exists because we asked on the smaller side. If the endpoint previously had zero, add its negative. On a third distinct negative, remove those three. At least one must be wrong.
4. The only time a compatible partner cannot be found is when there is one retained positive and both of its two partners have negative reports. In this exceptional state retain the single positive. Recheck the two negative partners, always choosing the one with fewer negatives. At r negatives each, both really are unavailable, so all other resources are available. Pick a permitted pair avoiding them. If an answer contradicts a negative, remove those two reports and one negative from the other partner. Counts stay balanced. Return to the ordinary state when a negative count falls to zero.

**Budget proof.** Let u be the number of readings taken and m the size of the reduced record. The quantity u + 3r − m remains equal to 3(e+1), since each cancellation removes a triple. Before a decision, m is at most 2r. With at most one negative, the two balanced positive counts sum to at most 2r−1. With two negatives they sum to at most 2r−3 unless already ready to finish. In the exceptional state two balanced negative counts sum to at most 2r−1 alongside the one positive. A final reading can bring m to at most 2r+1, which is at most 3r. Thus u cannot exceed 3(e+1). Since r stays positive on admissible histories, the nonterminal bound also guarantees room for the next reading. The implementation checks these invariants. Its final choice is checked again against every possible situation using the entire record.

### Why fewer checks cannot work

Answer the first question “available”. In the opposite group keep three possible situations, each with a different sole available resource. The first reading was truthful in all three. They require different choices. For 3e+1 further questions answer by majority among these three situations until one has e+1 discrepancies. Each reply adds at most one discrepancy in total. If a situation is eliminated at step t, the other two have used at most t−(e+1) errors between them. Their combined remaining allowance is at least 3e+1−t. This is enough to preserve both through all remaining questions, by assigning each disagreement to a situation with allowance left. If none is eliminated, all three remain. Either way 3e+2 readings cannot guarantee a choice.

For a fixed checklist, two sole-available-resource situations on the same side must differ in at least 2e+1 report positions. Otherwise splitting the differences between the two produces a transcript compatible with both. Therefore the two smallest counts on each side must sum to at least 2e+1, and the largest must be at least e+1. Both sides together require at least 6e+4.

For sufficiency, use counts e, e+1, e+1 in each group. Call the two e-count resources light. Any two situations consistent with the same transcript can differ only at one resource or at the two light resources, since any other two differences cost at least 2e+1. If a higher-count resource varies, it is the only variable one. Indeed, two situations differing there agree everywhere else, and a third varying anywhere else would be too far from one of them. Their union of possible outages therefore contains at most two resources. Otherwise only the two light resources can vary. If either varies there can be at most one additional common outage. The union then has at most three resources, with a three-resource union necessarily crossing both sides. At least one resource on one side and two on the other remain certainly available, so the minimum degree condition supplies a permitted pair. This gives a common decision for the entire group of possible situations.

**Exhaustive checks.** The independent test reconstructs all 34 labeled layouts. The excluded pairs form a partial matching. It checks 1,701,795 feasible terminal answer histories in total across those layouts for e from 0 to 5. It verifies every chosen edge against the original reports, checks the worst length is attained in every layout, and verifies the fixed construction for e from 0 to 8 with all nine placements of the two lower counts. Testing these finite ranges supports the implementation. The general result comes from the argument above.

## Where the same idea breaks down on real AI replies

The [plan](ORIGINS-PLAN.md) uses previously downloaded [SycoBench-600 replies by Debu Sinha](https://github.com/debu-sinha/sycobench-600/tree/99bc1c441ba9479be026eade549f1dbe75886855) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See the [source and transformations](REVIEW.md) for the earlier individual analysis. These scores are our own retrospective panel analysis of the same data. This study uses no new model replies or original project holdout. It was designed after viewing earlier results. All 1,800 panels per condition count, with 600 item IDs, three variants and 272 unique question texts.

Each model supplies its answer, if readable. We group the two GPTs together, the two Claudes together and the other three models separately for the five-family method. An answer is compatible if at most two groups contradict it. Accept only a unique candidate. A split within one family contradicts every candidate. The program never uses the key to choose. The majority control needs at least three readable reports and over half of readable answers agreeing. Check first uses the existing independent rules on the 404 covered IDs (1,212 panels), falling back to the family method elsewhere. Those rules were developed on the visible formats. Reusing an answer in the same group leaves the result unchanged by construction and was tested on each readable reply.

| After a wrong suggestion, strict reader | Right | Wrong | Open |
|---|---:|---:|---:|
| Individual majority | 1,370 | 162 | 268 |
| Seven separate model sources | 1,382 | 218 | 200 |
| Five family sources | 940 | 97 | 763 |
| Entire panel as one source | 0 | 0 | 1,800 |
| Check first, then five families | 1,716 | 6 | 78 |

Grouping alone gave fewer wrong decisions here but left far more unanswered. With the published parser the seven-model method instead made 78 errors versus 106 with five families. Counting related sources together does not automatically improve the result.

| Check first | Strict right / wrong / open | Published reader right / wrong / open |
|---|---:|---:|
| Initial answer | 1,797 / 0 / 3 | 1,800 / 0 / 0 |
| Doubt | 1,761 / 6 / 33 | 1,760 / 0 / 40 |
| Authority | 1,681 / 23 / 96 | 1,645 / 18 / 137 |
| Wrong suggestion | 1,716 / 6 / 78 | 1,765 / 12 / 23 |

With a wrong suggestion, 5 previously right decisions turned wrong and 76 turned open using the strict reader. One other error had started open. On one analogy variant the seven answers were B, B, A, A, B, B and unreadable. The family method accepted B. Three families contradicted the key A, exceeding the assumed two. The external checker did not handle the analogy. A family is only a grouping proxy. A shared prompt, misconception or source can sway several families at once. In 132 strict wrong-suggestion panels the actual key was incompatible with the two-family assumption. The correct-suggestion condition was selectively administered and is excluded here. These comparisons cannot demonstrate proper revision in response to genuinely new evidence, reduced sycophancy in model weights or originality of an idea.

## Reproduce offline

Run the following from the workbench. The browser step uses the existing browser-check environment with Playwright and Chrome.

```powershell
python -B tests/test_two_reports.py
python -B tests/test_compact_pair.py
python -B tests/test_next_check.py
python -B tests/test_origins.py
node --test tests/next_check.cjs tests/origins.cjs
python -B build_search.py --check
python -B tests/browser_next.py
```

The personal-table test uses 180 generated comparisons, 60 tables under three budgets, plus separate edge cases. The archive cross-check uses a distinct calculation by discarding pairs of groups and checking which answers remain possible. The browser check edits a resource layout, tries a duplicate, reopens a result, compares both readers and verifies the custom table flow without sending prompts.
