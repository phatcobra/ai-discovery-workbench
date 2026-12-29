# Data and attribution

This repository combines original software, synthetic examples, archived outputs and analyses of published benchmarks. The study documents link to source revisions, inclusion rules and limitations. Pinned inputs and corrected results are retained together so the corrections can be inspected.

## Project material

- **Dashboard and search.** Developed with AI assistance from Codex. The offline build embeds local source files and compact records. The three phone-width screenshots use synthetic examples or aggregate counts.
- **Model comparison.** [Nine-model study](workbench/FAMILIES.md), [feedback corrections](workbench/family-corrected.json), [selection replay](workbench/INDEPENDENT-ROUNDS.md) and [transfer study](workbench/TRANSFER.md). The model comparison used Ollama on Modal for synthetic tasks. The archived proposals are evaluation material. No model weights, access tokens, provider logs or account ledgers are included. Local replay does not repeat inference.
- **Skill evaluation.** [Reference](workbench/skills/current/no-bullish-fluff/SKILL.md) and [candidate](workbench/skills/candidate/no-bullish-fluff/SKILL.md) are project snapshots. The 126-case seed includes 111 previously exercised cases and 15 synthetic additions. A further 45 synthetic claims and 16 dialogues extend coverage. All are development examples. Source hashes document the import. The original archive, private conversations, prior personal grading and any independent test vault are excluded.
- **Dependencies.** The demo uses a browser, and the builder uses standard Python. Optional components include Node.js, [Promptfoo](workbench/package-lock.json), Playwright, Ollama and provider-specific tools. Their installations and accounts are separate from this snapshot.

## Electricity data

[National Energy System Operator](https://www.carbonintensity.org.uk/), Great Britain, [Carbon Intensity API](https://api.carbonintensity.org.uk/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The [timing study](workbench/GRID-CHOICE.md) and [warning study](workbench/GRID-RESCUE.md) use national estimated carbon intensity and generation shares. The loaders selected fields, aligned observations by UTC half-hour and stored missing entries as nulls. The analyses calculated slot means and changes in fuel shares. The source did not evaluate or endorse the scheduling rules.

## Third-party studies

| Origin | Included material and transformations | Attribution and terms |
| --- | --- | --- |
| Knas Xiao, Sycophancy Eval | Matched pairs, derived English counts and follow-up analysis | [Source and analysis](workbench/BLIND.md) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Debu Sinha, SycoBench-600 | Reduced verdict sequences, grouped wording, comparison rules and adapted math templates | [Source and changes](workbench/REVIEW.md) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Marcelo Medrado, SycophancyBench | Question text, conditions and reduced answer sequences | [Study and source](workbench/BLIND.md) · [MIT notice](workbench/STANCE-LICENSE.txt) |
| amosluna, sycophancy-es-en | Transformed comparisons and arithmetic responses | [Analysis and changes](workbench/REPLY-MATH.md) · [Apache 2.0](workbench/SWAP-LICENSE.txt) |
| Euisuh Jeong, WONI-Correctness | Derived observations about recurring and rejected solutions | [Study](workbench/RECHECK.md) · [Scoped MIT](workbench/WONI-LICENSE.txt) · [Source notices](https://huggingface.co/datasets/euisuh/WONI-correctness/blob/f0c49d2d0e148c4207b8a77054cf427c1b0993a3/NOTICE.md) |
| Zhang et al., CHATS-Lab Verbalized Sampling | Derived counts and aggregate comparisons of archived question-answering outputs | [Pinned sources, scoring and terms](workbench/PUBLIC-QA.md) |
| Zihong Zhu, E2 and E3 experiments | Reduced decision labels, reading outcomes and retrospective counts on repeated claims, including EX-FEVER | [Source and design](workbench/OPINIONS.md) · [Note analysis](workbench/NOTE.md) · [Pairing rules](workbench/REVISION-PAIR.md) |
| VitaminC and ProofWriter | Derived wording and reasoning studies | [Wording study](workbench/EDITS.md) · [Structured facts](workbench/FACTS.md) |
| Fisher and Thompson, FT06 job shop benchmark | Six jobs expressed as machine and duration pairs, plus scheduling analyses | [OR-Library via J. E. Beasley and study design](workbench/POSSIBLE.md) |
| HumanEval, EvalPlus and public reference records | Analyses of published correctness outcomes and separate source checks for factual questions | [Program search](workbench/RESCUE.md) · [Reference records](workbench/CREDITS.md) |

The benchmark authors did not evaluate this application. Results and interpretations in this repository are project analyses. [Project terms](LICENSE) are separate from the sources listed here. The third-party notices apply to their respective material. Consult the linked sources for their individual terms, especially for redistribution of underlying datasets or submissions.
