# Pick a lower-carbon window for a computing job

At 02:00 UTC choose whether to start a flexible, constant-power three-hour run now or at 12:00 UTC in Great Britain. The goal is the lowest mean grid intensity per kWh across all eligible days. Finish either way before 15:00 UTC inclusive. This is a historical timing decision with real national data. No workload will be dispatched. Never use the chosen day's values to choose its slot.

## Evidence boundary

Use NESO's national Carbon Intensity API, the metered-generation estimate called actual, in gCO₂/kWh. Use half-hours by UTC start. Each slot is the mean of six readings. The latest allowed input ends at midnight, two hours before deciding. Historical readings can be revised. We have no original publication timestamps. Do not use stored forecast fields, infer marginal emissions, claim realized savings or claim to have beaten an operator's live forecast.

November and December 2022 provide warmup. Use 2023 for fitting. Freeze the contract, generator, seven ordinary controls and verification code before acquiring 2024. Use 2024 to select one challenger and one incumbent. Lock the selections before acquiring 2025. Apply both unchanged, with trailing measurements updated from strictly earlier calendar days. Never retune on 2025 or substitute a better-looking challenger. All periods are separate from the project's private evaluation vault.

Require both complete outcome slots, a complete prior day, four paired observations in the last seven days and fourteen in the last 28. Use paired complete dates for averages. If the same weekday last week is missing, that comparator uses the fixed rule. No imputation of target values. Report omissions and joint failures. Ties between slots earn credit for either, but no exclusive win.

## Search and acceptance

Compare the best fixed slot in training, yesterday's winner, the same weekday last week, trailing seven and 28 day averages, the best slot by training month, and a regularized linear forecast of the difference. Choose the lowest 2024 mean as the conventional incumbent. These controls use the same observation cutoff.

Search 100 combinations of state signals and tree structure. Use only numerical inputs and lower-intensity labels in the fast verifier. Preserve all tied trees. Split the training set across 12 interleaved folds so each solver receives no more than 32 records. Require three decisive votes and two-thirds agreement among decisive votes. Otherwise use the linear forecast and count the fallback. Record all 100 attempts and outcomes before eliminating repeated decision vectors. Select the lowest 2024 total, breaking ties by candidate ID. Compute a separate diversity test on daily regret relative to the better realized slot. Reject identical behavior, undefined correlation or absolute Pearson correlation above 0.20 with any control for claims of behavioral novelty. A cheaper schedule alone cannot establish novelty.

For a practical win require at least 240 eligible confirmation dates, at least 1% lower mean intensity than the strongest conventional result in 2025, a strict advantage over the frozen incumbent in at least three quarters, and a positive lower limit in a paired seven-day block bootstrap against the frozen incumbent. Resample 4,000 times with a fixed seed, preserving gaps on the 365-day calendar, and use the central 95% interval. These are preselected decision thresholds. Report the interval as descriptive and conditional on this year, the two offered slots, the power profile and the controls. Report separately the days exclusively rescued, days exclusively spoiled, the simpler result of always using either slot, and the best possible schedule with hindsight. Keep the incumbent if the practical test fails.
