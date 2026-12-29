# Verifier speed experiment

Improve the numerical rule verifier on the workbench's PC. Preserve its entire observable result, including predictions, ordering of ties, support intervals, abstentions, witnesses, challenge selection, errors and the split limit. Do not relax the search or reuse a result across workloads.

Use the existing development replay to find expensive work. Compare fixed implementations of split scoring and rank calculation on development tasks. Reject candidates that change results before considering speed. Time complete requests, including construction of the fitted model and production of the requested predictions. No model calls or holdout data.

Freeze the reference, selected implementation, runner, input generator and conditions before drawing a new seed from the operating system. Generate new numerical workloads independently of the old proposal and replay archives. Store every generated input with its source seed. Test identical inputs in both implementations. Include ties and repeated values, 32 rows, missing outcomes, decimals, gaps, extrapolation, different budgets and all three feature modes.

Compare the full returned data with strict structural equality on each paired execution. Check input immutability. Verify saved hashes and independently check a small-case sample against the exhaustive Python oracle. Stop on any mismatch. Do not measure serialization, generating data, checking equality, loading modules, UI or I/O as solver time.

Use a short warmup on separate development data, then six timed paired rounds on the same fresh set. Alternate which implementation runs first. Use a monotonic high-resolution clock in the same Node process. Show the median total time for each implementation, their ratio, time saved, every paired total and stratified results, including regressions. Count repeated rounds separately from distinct tasks. Require identical results, a median time saving of at least 5% and faster total time in at least five of six rounds before switching the local dashboard. Do not tune or reroll after seeing the fresh results. Leave the frozen original available for historical replays. A machine-specific speedup does not establish new solution quality or faster model inference.

