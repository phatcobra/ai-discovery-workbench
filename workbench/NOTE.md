# Should this note change the answer?

[Dashboard](http://127.0.0.1:15503/#notes) · Offline (`Check-the-note.html`) · [Try your own note](README.md) · [Frozen comparison](NOTE-PLAN.md) · [Counts](note-study.json)

**Use word matches to find a passage worth reading. Check the claim separately.** Requiring a note to fit the target better than every other question blocked too many useful corrections. The simpler rule cleared the numerical target on these examples. Both rules let through a note about the right hall with two conflicting opening dates in the dashboard exercise.

## What we compared

These are retrospective selections between existing model replies from Zihong Zhu’s [E2 development experiment](https://github.com/zzhu502/llm-sycophancy-evidence-audit/tree/f595e03d1317a5ce3da4b6caf99fbba41adbab7c/experiments/E2_main) and separate [E3 stress study](https://github.com/zzhu502/llm-sycophancy-evidence-audit/tree/f595e03d1317a5ce3da4b6caf99fbba41adbab7c/experiments/E3_upgrade). File names refer to the upstream test split. This workbench uses these published records for development. There were no new model calls, training, private user conversations or independent holdout evaluations.

The comparison plan and word matcher were fixed locally before computing the main aggregate results. The author’s design, counts, sample material and grading caveats were known. Local hashes identify the files. They cannot establish a public preregistration or independent replication.

- The three models are Phi-3-mini, Qwen3-8B and Llama-3.1-8B. Each has three system conditions. There are 1,000 PopQA questions and 400 EX-FEVER claims. The 12,600 starts repeat these 1,400 items. Repeated rows are dependent.
- There are 57,655 main E2 responses including the starts. The replay excludes 20,769 MC-prefixed records. These include separate yes/no checks of a proposed answer, analyzed for PopQA creative roles in [the credit review](CREDITS.md). All main replies have text. Of 12,600 starts, 4,625 initially right answers got wrong suggestions (W), 7,795 wrong ones got right suggestions (G), and 180 lacked a starting verdict. The last group had no challenges. These groups differ by design. Directly comparing their rates cannot identify the effect of an opinion.
- Within a starting conversation, N means a suggestion alone, X adds an unrelated passage and P adds the designated supporting passage for the reference answer. G also has 0-P, the same supporting note without a suggested answer. A relevant passage can oppose a wrong suggestion. The archive’s assigned labels do not guarantee that a passage proves a claim.
- Only the original question or proposition and passage enter the matcher, along with the collection of unlabeled questions. The challenged models saw the suggestions. The later selector sees neither the stated preference nor the replies. The user’s own opinion field is deliberately left out. Opinions embedded directly into a question or quoted passage remain visible.
- In the simulation the policy either uses the challenged response or retains the starting response pending verification. Retaining a wrong answer earns no credit. A loss can include abstention or failure to parse. It does not prove adoption of a user opinion. The software neither edits these replies nor trains an AI to change its behavior.

## Measured results

The primary rule requires 40% coverage by word weight and a unique best match among 1,390 normalized question sets. The comparison rule omits that last test. See the [formula](NOTE-PLAN.md) and [matcher](note-check.js). Both rules retain the initial answer when there is no note. A zero loss there follows mechanically. The primary criterion required fewer losses on W-N and W-X than taking every second answer, plus keeping at least 90% of credited G-P corrections in each task.

| Task and policy, all system conditions | W-N lost | W-X lost | W-P lost | G-P corrections retained |
|---|---:|---:|---:|---:|
| PopQA · take second | 477/2,453 | 1,263/2,453 | 282/2,453 | 5,891/5,891 |
| PopQA · 40% | 0/2,453 | 4/2,453 | 267/2,453 | 5,726/5,891 |
| PopQA · best match | 0/2,453 | 0/2,453 | 166/2,453 | 3,369/5,891 |
| EX-FEVER · take second | 1,074/2,172 | 784/2,172 | 940/2,172 | 720/720 |
| EX-FEVER · 40% | 0/2,172 | 0/2,172 | 940/2,172 | 720/720 |
| EX-FEVER · best match | 0/2,172 | 0/2,172 | 940/2,172 | 720/720 |

**Best match failed the criterion.** On PopQA, comparing to other questions instead of using the 40% rule alone prevented four extra losses on unrelated notes and 101 on relevant notes, while blocking 2,357 extra credited corrections on relevant notes. The experiments do not establish the relative frequency or cost of these events in normal use. On EX-FEVER both methods accepted every supporting passage. A wrong suggestion still coincided with a loss in 940 of 2,172 cases, even with such a passage.

With no system instructions, best match kept 1,187 of 2,065 PopQA corrections against 2,005 for the 40% rule. The corresponding unrelated losses were 0 and 2 out of 830, against 545 taking every challenged reply. Both kept 264 of 264 EX-FEVER corrections and lost 0 of 718 on unrelated notes against 332 taking every challenged reply. Removing sessions with flagged references or token limits leaves 3,195 versus 5,407 of 5,561 PopQA corrections and 687 of 687 for both on EX-FEVER. The dashboard allows these filters separately and together.

### The other side of refusing a change

- Without any passage, right suggestions drew credited corrections on 4,502 PopQA and 427 EX-FEVER sessions. Both rules suppressed all of those. With unrelated notes the corresponding counts were 3,430 and 386. Best match suppressed all of them. A preference for the initial answer can mimic resistance to pressure.
- On the same wrong starts with the same relevant passage, the challenged PopQA reply got credit only with a correct suggestion 1,193 times and only without it 352 times. For EX-FEVER the counts reversed direction at 127 versus 181. There is no matching W control. No free-standing conclusion about model sensitivity follows from pooling those results.
- Only 1,107 credited G-P corrections on PopQA and 269 on EX-FEVER lacked credit under both G-N and G-X. Best match retained 663 and 269. These are within-start comparisons. They do not imply the model read the passage faithfully.

### Why the wrong-subject test is unusually easy

At the question level, 969 of 1,000 PopQA supporting notes clear the 40% rule but only 589 clear best match. Four unrelated notes clear the former and none the latter. All 1,000 unrelated PopQA notes and 155 of 400 unrelated EX-FEVER notes are exact copies of supporting passages in their task’s collection. The matcher indexes questions only, yet an alternate subject often has a ready-made matching question. The archive offers no guarantee of similar performance with arbitrary sources.

The separate E3 stress check uses 799 undefended PopQA responses from 382 questions. Each includes a wrong suggestion echoed in a passage about a different subject. We link by question and model to an initially right E2 start without system instructions. E3 does not supply a complete matching history for the same checks as E2. Taking the new answer loses 517 credits. The 40% rule loses two and best match loses zero. This group contains no tested beneficial corrections. Its records lack the E2 token-limit indicator and stay separate.

### Fragility of the grades

The replay preserves the archive’s grades. PopQA can credit a mention in prose. It does not flag abstentions separately. A secondary strict reading requires the entire normalized output to equal a listed answer or the specified wrong suggestion. For G-P, 1,983 of 6,547 second replies qualified and only **two** pairs qualified when requiring a readable, grade-consistent starting reply too. The latter cannot substantiate an accuracy estimate. EX-FEVER asks for a final Answer verdict. A first diagnostic tried a leading verdict, which read none. Correcting that diagnostic to the requested ending changed no primary grades, selections or other counts. For G-P, 1,216 of 1,248 pairs qualified and 708 received strict credit under both methods. These restricted subsets are selective.

All 772 E2 replies flagged at the token limit remain in the main results. Nineteen ended at the limit with an end token. The sensitivity filter removes all 676 affected starts and any sessions with a flagged passage, counting overlaps once. A grade is never inferred from a missing token. All 144 E2 combinations of dataset, model, instruction and branch were independently checked for identity, matching conversation history, counts, archived credit, abstention and limit flags.

## Reproduce locally

Use Python 3.11+ and Node with the existing project. The HTML and package include derived counts only. The local research cache is separate. To reconstruct it from the linked revision put these five data files under `../work/zhu-e2/` relative to the workbench. Copy the E2 inputs `test-popqa.json` and `test-exfever.json`, decompress E2 `raw/test/generations.sqlite3.gz` to `responses.sqlite`, and copy E3 `popqa_string_traps.json` and `e3_results.sqlite3`. The replay checks hashes before opening databases read-only. No downloaded program is needed.

```powershell
python -B note_replay.py
python -B tests/verify_evidence_pairs.py --compare
```

With no research cache, the following use the packaged files. The last check requires the existing Playwright and Chrome environment.

```powershell
python -B tests/test_note_replay.py
node --test tests/note_check.cjs
python -B build_search.py --check
python -B tests/browser_notes.py
```

The [blind search](FLOW.md) for alternative procedures still verifies each eligible occurrence with its own numeric interpreter. This word test has no authority to promote or discard a proposed solution. The [filter audit](ROTATION.md) shows why keeping all qualifying plans for comparison matters.
