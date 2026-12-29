# Did the prompt find a different solution that worked?

[Open the dashboard](http://127.0.0.1:15503/#search) · Open offline (`Find-different-solutions.html`) · Try your own plans (`Independent-idea-search.html`)

## A two-reply practice run

This exercise uses handwritten inputs. It costs nothing and sends nothing to a provider.

1. On a paired phone choose **Start → Find different solutions → Explore any question**. Enter “Get returned books back onto shelves.” Give it two people on duty and exclude “Add workers”. Tap **Compare measured results**.
2. Set “Minutes per cart” below 5. Use “Written example” for the settings and choose 1 idea per chat. Leave the standard comparison selected. Tap **Lock the test & make prompts**. To try an edited prompt later, start a new comparison and choose **Add other instructions I enter here**.
3. Enter `Sort books by aisle.` in the first reply. Enter `1. Sort books by aisle. p=.03` in the second. Advance after each one. The groups stay hidden during review.
4. Give the method the name “Aisle sorting”. Select **No** for using an excluded method. For this example enter 4 and give “Cart 41” as the observation ID. Tap **Apply this test to identical replies**. Use **Next idea** instead if you actually ran two tests.
5. **Which methods were actually different?** shows two proposals, one distinct text, one cited test and no exclusive method. Both slots passed the target. One observation cannot tell us which prompt performs better. Tap **Save comparison**. To test a real difference, start a new comparison with a second procedure, such as staging one cart at each floor. Test both under comparable loads. Leave missing measurements blank.

## What counts

* **Offered** means a group proposed the method, even if it failed. A passing alternative must be absent from the other group's proposals through the selected round to count as gained. The same test runs in reverse for losses. A reference method cannot earn this credit. A missing reply gives no evidence about what the model would otherwise have offered.
* **Passed** means the supplied readings meet all locked requirements with a source. A slot is a reply position. Copies retain their own slot results. The count of cited tests uses the pair of normalized proposal text and observation ID. It does not establish how many independent experiments ran. Never use a generic label like “clock” for different readings of the same method.
* **Disputed** means a proposal and observation ID have different numerical readings on at least one common measure. Conflicting results for the same test withhold the affected label from selection. A genuine later trial gets a fresh ID. A failure on the later trial remains visible even if the method passed earlier. Blank values never fill in another row. Decimal comparisons use exact arithmetic.
* **Exclusive** means only one group offered that labeled method and a reviewed, allowed example passed. An exact matching proposal in another group also counts as an offer, even without a label. The expanded review shows missing and failed slots. In the reminder experiment a first pass can belong to an idea both groups had already proposed.
* **Same text** ignores case, list numbering, some punctuation, spacing and a trailing rarity estimate. A real parameter written like `p=.03` at the end might be hidden. State it inside the mechanism. Review copied readings only for genuinely identical tests. Use the same short label for paraphrases. A person can mislabel two equivalent proposals or two different ones. This process cannot establish novelty outside the record.

Old comparison files retain their original hash chain. For versions 2 and 3 the displayed audit recomputes judgments from the observations through the chosen cutoff. The all-round summary can therefore withdraw an earlier result after a conflict. Older source fields might have been log names. Check the underlying records before interpreting a warning. Version 1 is read-only with its original scoring. New measured comparisons from the dashboard carry `trialIds:true`. For scripted studies set that option explicitly. For a current audit of an earlier file use `EvidenceStudy.inspect(study).view`. Original hashes detect edits against a known record and cannot authenticate the underlying measurements.

## Try a plan with a fallback

[Invent and test ideas](http://127.0.0.1:15503/#grow) starts with independent requests enabled. Put opinions and proposed answers outside the question and facts. Review each passage before sharing. The usual method is a comparator. Put ideas you want treated as peers together under **Ideas to try**. The search now sorts the pool before applying its construction limits. Duplicate votes and model labels have no weight in that ordering. A fixed ordering can still favor some strings. Shuffling hides labels for each eligible round with two or more ideas while that option is on. Wording and remembered inputs can still reveal a source.

For new independent searches, select which conditions actually occurred. A plan must have one complete passing observation per yes/no combination. The same trial ID cannot be assigned to two different paths of one plan. A missing path stays open. An unassigned failure still counts against the plan. Opposite outcomes on the same check within a path show disagreement. Success on one path and failure on another is a failed plan. If a combination is physically impossible, revise the conditions. The software cannot infer which combinations are possible from prose. Older searches retain their historical grading with a coverage warning. Save the original and edit as a new independent test to use the new rule.

## What the screenshots describe

The five images supply a proposed workflow. The numerical [Blind discovery](FLOW.md) page already transforms bounded actions into anonymous quantity changes, adds controls, searches forward and backward, and evaluates every eligible occurrence before selecting. It records structural effects, pass vectors, counterexamples and a grid of promising procedures. The anomaly track needs five aligned historical loss series. No such measured history was supplied here. The grid uses probe pass patterns and a similarity threshold. Low similarity cannot establish statistical independence. The simulated comparison uses new settings within the same problem, separate from the project's locked holdout.

The [archived model replay](INDEPENDENT-ROUNDS.md) has 324 slots. Of 67 distinct eligible candidates, 16 passed and 51 failed. The 16 covered 13 stress behaviors. At four display places per task the popularity order showed five behaviors, rarity showed one and checking all 67 showed ten. Subtracting ten displayed behaviors from 67 candidates would mix units. The last strategy also tested more candidates. [A later audit](ROTATION.md) found that the diversity filter sometimes hid a useful plan. Keep the full result ledger. In the [separate 12-case comparison](FLOW.md), the ordinary plan won 7 to 6, including two cases only the ordinary plan handled and one only the alternative handled. That result favors keeping the baseline for that example.

The open-ended path cannot simulate arbitrary work from text. Its outcomes come from your checks or observations, with the proposal identities hidden during a shuffled review. It does not measure residual correlation for prose, infer what a model was trained on, or prove that a new idea is unprecedented. The new tests check specific failure modes in the software. They do not estimate a model's sycophancy rate.

## Reproduce the checks

From `workbench` with the existing runtimes, run the following commands. Browser checks need an environment that already has Playwright and Chrome.

```powershell
node --test tests/blind_pool.cjs tests/discovery_audit.cjs tests/branch_evidence.cjs
python -B build_search.py --check
python -B tests/browser_discovery_audit.py
python -B tests/browser_branch_evidence.py
```

The tests vary spreadsheet-style labels A through P over 16 rotations and their reversals. They also change metadata and duplicated votes over 12 rounds. The two-path exercise checks all 16 pairs drawn from absent, complete pass, failure and partial evidence. The comparison matrix has 288 synthetic pairs from two mechanism relations, two citation choices, three readings per side, four rarity suffixes and two group orders. Of these, 160 lack a reading, 16 contain conflicting readings on one trial and 112 are complete and consistent. The former pass-set difference would count 16 same-method wins. The current rule counts zero and retains 16 directionally favorable, genuinely different labeled examples. These counts are deterministic checks with many related variations. The saved `tests/prior-duplicate.json` is a pre-change synthetic regression fixture. No independent holdout, paid provider or live model was used.

