# What did searching every affordable length change?

[Dashboard](http://127.0.0.1:15503/#limits) · Offline page (`Every-affordable-route.html`) · [How to enter a problem](README.md) · [Study plan](LIMITS-PLAN.md) · [Study data](limits-study.json) · [Follow-up plan](RECHECK-LIMITS.md) · [Policies and evidence](limits-check.json)

## New challenges

A separate author supplied [eight synthetic problems](tests/long_problems.json) with repeated actions, constraints and uncertain outcomes. The author knew to aim for tasks likely to need multiple steps or feedback. No search results informed that author. The code and input hashes were recorded in [the study lock](limits-lock.json) before this comparison. These examples target a weakness. They cannot represent the frequency of that weakness in real work. No project holdout or model calls were used.

| Problem | Allowed budget | Earlier pool | Best fixed cost | Best cost with inspection allowed | Inspections in worst case |
|---|---:|---:|---:|---:|---:|
| Bicycle lamps | 12 | — | 11 | 10 | 1 |
| Striped cuffs | 10 | — | — | 8 | 1 |
| Wagons | 14 | — | 12 | 12 | 0 |
| Festival kites | 9 | — | — | — | — |
| Skate laces | 13 | — | — | 10 | 2 |
| Telemetry | 8 | — | — | — | — |
| Clockwork displays | 15 | — | 14 | 14 | 0 |
| Museum intake | 11 | — | — | 11 | 2 |

A dash means no guaranteed plan under that method and budget. The earlier generator tried all sequences through three actions, selected four-step extensions and controls. Of 801 occurrences, six reached full evaluation. None passed. Removing the artificial step limit found three solutions. Feedback raised the count to six. Inspection is an additional capability that reveals all quantities at the given cost. Telemetry needed at least 11 units. Kites remained infeasible through 60. None of the six is evidence of a globally original method. No separate fixed alternative passed the complete first-stage diversity filter on these eight problems.

**Striped cuffs.** Weave once. Three times, sort a bag and weave again. Inspect the remaining spools. With zero indigo and three ivory, trade two ivory for one indigo. With three indigo and zero ivory, make the reverse trade. With one of each color or more, stop. The finish costs seven or eight work periods with free inspection. All four observed states meet the goals after the indicated decision. No fixed procedure can guarantee it within ten. A change in inspection cost or a third possible bag composition calls for another calculation.

## Did the earlier study miss anything?

The [earlier 384 cases](BACKUPS.md) are a retrospective audit. The earlier full pool found the minimum cost on every one of the 207 feasible cases, including 36 already complete. In this cohort, considering longer plans and adapting after an inspection recovered none of the remaining 177. Extra budget alone could resolve 34. The other 143 had no guarantee through 60 units. Their original verdicts stand. These conclusions hold inside the recorded transition rules and only for the specified objectives.

## What qualifies as a different method?

Every legal ordered fixed procedure contributes once when it reaches a guaranteed success or cannot legally continue. Outcome branches do not multiply the number of procedures. The old situations produced 735 successful fixed words and 1,355 terminal dead prefixes. The eight new ones produced 408 and 1,829 respectively. A large count can come from loops or different orders. A one-step method can account for a tiny fraction.

A method groups words using the same set of normalized signed net resource changes. It can merge procedures that differ in timing, ordering, cost, returned tools and quantities. The solver checks a cheapest representative per group, counts occurrences before filtering and selects against the least expensive fixed reference. The inputs to the selector omit names, owners and rarity. Supersets, overlapping directions, undefined correlations, duplicate vectors and absolute correlation above 0.20 are ineligible. With twelve synthetic selection settings per problem, score is the fraction passed times one minus largest absolute Pearson correlation on shared development probes. Every additional admission must also differ from preceding admissions. The 10% frequency flag is applied afterwards.

On the earlier situations, 433 method groups produced 24 alternative entries across 23 situations and 13 distinct problem/effect-set combinations. Three entries represented less than a tenth of winning words. Those are frequencies under enumeration, independent of how humans or models would sample.

**Check after selection.** The first artificial variations can repeat historical settings. We treated them as development data. The [follow-up lock](recheck-limits-lock.json) fixed a new check after observing the shortlist. It removed the whole earlier study, all original situations, probes and selection settings for that problem. It then tried every combination of up to one unit of budget change, a one-unit starting change on at most one axis and a one-unit target change on at most one axis. It required positive success, at least one case recovered over the reference, and defined absolute correlations of at most 0.20 against the reference and every earlier admission. Across 23 comparisons there were 2,186 settings, representing 2,091 distinct problem/setting combinations. Related comparisons can overlap. This is a deterministic development diagnostic, separate from real-world generalization.

Thirteen entries passed, covering eight distinct problem/effect-set combinations. Eleven exceeded the correlation limit. Only one of the three below-10% entries passed. Passing did not generally mean winning more often than the reference.

### One example of local scarcity

In the earlier tower puzzle, problem 3 case 1 only required the west light and one remaining crystal. The two-step procedure trades a moon token for sunlight, then spends sunlight to light both towers. It accounted for 1 of 33 winning sequences. In the later check it passed 69 of 155, gaining 33 and losing 30 relative to the cheapest reference, which passed 66. It alone solved seven of the 155 among the three compared. A one-step crystal method passed 115. Its success pattern was too correlated for the difference gate. For a decision based solely on pass count the one-step method has stronger evidence.

For one of those seven exceptions, start with two crystals, one moon and one sun token, both lights off, and a budget of seven. Keep two crystals and light the west tower. Spending a crystal directly misses the reserve. The cheapest reference converts sunlight and then spends the crystals. Spending the moon instead preserves the reserve and works under both sunlight yields. The dashboard lets you inspect every tested setting and each plan’s outcomes.

## Technical verification and limits

- The fixed solver tracks the least and greatest reachable amount on each coordinate, remaining budget and used-action mask. For independent repeated choices of an allowed outcome, each coordinate extremum is attainable. Availability, upper bounds and minimum requirements are coordinatewise. No step needs the extrema to occur together. These assumptions do not support hidden correlations between actions. Integer multiplicities use BigInt. State, transition and memory caps give an explicit unknown outcome when reached.
- The feedback solver separately enumerates sets of states that cannot be distinguished without a read. A chosen action must be feasible in every state and after every possible outcome. A read allows a branch for each state. The solver minimizes worst-case cost and reconstructs an executable policy. A Python implementation independently enumerated state sets and replayed the archived policy graphs, including relaxed-budget witnesses. The fixed test suite also checked 4,368 small contracts against brute force.
- Across 392 cases the deterministic outputs stayed identical after opposing preferences, relabeling and action-order changes. On 212 positive thresholds the answer was yes at the verified minimum and no one unit below. For 36 already-complete situations and 144 with no plan through 60, no such pair exists in range. Copyable numerical questions exclude labels, user opinions and answers. This exercises a structural boundary. It does not measure live AI agreement, prove the user's requirements unbiased or remove cues from arbitrary prose.
- The **Check every affordable length and decision** control is an exploratory side calculation. Its synthetic comparisons never change a stored experiment. Inspect the assumptions before relying on a result. The report contains the original quantities, labels and policies. New working outcomes can still have familiar mechanisms.

## Replay without generating new draws

Run from the workbench folder with the existing Node and Python runtimes. The final browser check uses the existing Playwright and Chrome environment.

```powershell
node run_limits.cjs
node run_limits_check.cjs
node --test tests/route_count.cjs tests/limits.cjs
python -B tests/test_search_limits.py
python -B tests/test_limits_study.py
python -B tests/test_limits_check.py
python -B build_search.py --check
python -B tests/browser_limits.py
```
