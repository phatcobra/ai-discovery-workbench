# Can spending time buy an option?

We explored FT06 after finding [53 orders](POSSIBLE.md). In a separate pilot we searched thousands of synthetic shops with shuffled machine visits, varying sizes and integer durations. We found a five-job four-station example that improved from 92 to 97 recoverable single-operation extensions when we allowed deliberate waiting. We then shortened it to an explanatory example. Both were selected because waiting helped. The pilot includes capped and unrecorded attempts, so it supplies no rate estimate.

## Rule and falsification

Choose one nominal schedule in advance. All jobs ready, integer time, fixed deadline, no setup, moving time or preemption. Each station handles one task at a time. One operation may run k whole ticks longer. The operator learns of this at its scheduled finish before dispatching starts at the same tick. The past is immutable. Count each operation and each positive k sustainable until the deadline once. Test through all feasible durations and report changes in guarantees for individual operations, including losses. Weighting each case equally favors operations with more room. Report sensitivity to capping k at five in the selected example. This is not an estimate of expected cost. No probability, owner, sponsor, historical answer or desired decision enters optimization.

Compare best fixed order, best earliest timing with unrestricted rescheduling after the event and best timing with the same recovery ability. Each maximum can choose its own initial order. Compute the ceiling with advance knowledge for each operation separately. Check the per-operation tolerance vectors, feasible repairs and the first impossible overrun. Keep all candidates through deterministic verification. No diversity threshold is used to certify coverage.

## Test beyond the observed improvement

Freeze engine, generator and inputs before these transfers. Keep the original and the shortened pilot separate.

1. Vary one duration by one unit in every possible direction, keeping durations positive. Report both the unchanged deadline 37 and the recomputed minimum deadline. These are local sensitivity results.
2. Take all 90 ways to drop one job and two stations from FT06, preserving remaining visits and lengths. Label the 5-by-4 projections as dependent. Use each minimum feasible deadline.
3. Generate 3,000 further 5-by-4 instances by Fisher–Yates shuffling each row, with independent pseudorandom draws of 1–9 duration units from a deterministic stream seeded with "reserve-time-v1". No withheld or private data. Exclude repeated exact problems, prior examples or overlaps across the transfer inputs. Use the minimum feasible deadline.
4. Limit each search to 150 feasible station orders, 12,000 order nodes and 18,000 timing nodes. Count all cutoffs as unknown, never as failures or ties. Include all completed searches. Report comparisons separately for each group. A positive result means a strict gain over the best earliest schedule, even allowing it to reorder after the incident. Also count strict gains over keeping a fixed order. Report at least one witness if available.

The search optimizes a finite theoretical contract. Ordinary job scheduling comparators may also allow deliberate idling. We cannot claim this is an unprecedented algorithm. Neither these development examples nor randomized instances are a sealed holdout or operational observations.
