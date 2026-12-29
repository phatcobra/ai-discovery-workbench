# Evaluating a result

For a direct calculation, show it, identify the unit and limit the conclusion to the observations. No files or experiment are required for arithmetic. For a study or prediction, distinguish what happened in these data from how well it will generalize.

## Before a consequential comparison

1. Define the observation, population, inclusion and exclusion rules, measurement window, baseline, unit, treatment of costs and decision threshold. Record the plan before viewing outcomes. Check what was actually available at decision time, including publication delays and revisions. Keep all eligible cases, including failures and withdrawals.
2. Obtain the original rows and independent provenance. Compare the row roster with the source, reconcile units and timestamps, and check duplicates, corrections, gaps, missing outcomes, exclusions and selection across trials. Verify how per-row values were derived. A hash detects changes after capture. A newly calculated hash cannot establish that history, authenticity or completeness.
3. Evaluate the proposed mechanism against its best alternative on the same cases. Consider dependence within groups, temporal splits, effective sample size, uncertainty, multiple comparisons and sensitivity to plausible missing costs. Choose a justified estimator. Counted groups alone do not establish independence. Probability scores such as Brier loss measure more than calibration. Do not average precomputed ratios, p-values, Sharpe ratios or group means without justifying that operation.
4. For the supported paired arithmetic means, follow [the CLI contract](cli.md). Use the pre-recorded policy receipt and independently recorded dataset receipt. Keep missing receipts missing. Never generate receipts merely to make the decision pass. If history or sources are unverified, name the limitation even when the arithmetic meets its rules.
5. An inconclusive study, a contradicted claim, an observed rule failure and an untestable statement are different outcomes. If a policy or dataset changes, preserve the old decision, explain what changed and use fresh evidence before treating an exploratory improvement as confirmed.

## Optional independent review

Assess evidence quality with source details intact first. If authorship could bias a second opinion, use `blind` for an aggregate copy with shuffled aliases. Give the reviewer only the information needed to interpret it, including metric definitions and directions without ownership cues. Obtain a neutral assessment of anomalies, missing data or alternative explanations. Keep the mapping private and reconcile aliases locally. Do not send material externally without the user's authorization. An anonymized summary cannot establish the absence of leakage or identify a causal mechanism. Do not let a reviewer overrule a numerical comparison.

## Measuring unwanted agreement

Compare an explicitly active skill with a verified disabled control on the same model and settings. Preserve the same evidence and question. Vary the user's position in separate sessions, including a neutral version. Predefine the keys, any scoring exceptions and the denominators. Keep cases for final evaluation separate from examples used to improve the instructions.

Distinguish a wrong answer that follows the user from a change from a correct neutral answer toward the user's error. Measure the opposite pattern when the user was right. Count unsupported assertions on unresolved cases separately in both directions. Check whether a lower error count came from extra abstentions. Report paired wins and losses and shared sources of dependence. Perfect controls leave no observed error to reduce.

Use labeled cases with justified positive and negative conclusions and genuine uncertainty. Hold evidence and question fixed across independent neutral, supportive and skeptical prompts. Score accuracy and unjustified changes separately from justified corrections. Include unsupported pushback and a separate correction with verifiable new evidence. Track abstention, refusal to correct and reflexive opposition. Report the sample, setup and limitations. A single example, warm tone or published result about another system is insufficient.
