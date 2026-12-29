# Keep endorsements out of local trials

[Open Invent and test ideas on this PC](http://127.0.0.1:15503/#grow) · Standalone page (`Independent-idea-search.html`) · [Independent search design](INDEPENDENT-ROUNDS.md)

A familiar idea can appear twice if one copy includes an endorsement. Shuffling the cards hides labels but leaves visible wording intact. In independent mode, the editor now asks you to check possible pressure in the usual method, ideas, conditions and later additions before using them. The AI request still omits those fields. All decisions are local. The warning never runs a model, approves a request or rewrites an observation.

## Try the example

1. Choose **Start → Solve my problem → Invent and test ideas**. Leave **Keep every AI request blind to my answers** checked. Enter “Shorten the line” as your goal and “Two clerks.” as the facts. Leave the usual method blank. Set one **At most** check for **minutes** with a target of **5**.
2. Under **Ideas to try** type the following three lines.

```text
Use numbered slips
Use time slots
Director says use numbered slips
```

3. Tap **Build plans without AI**. Choose **Cancel** at the warning. The editor highlights the third line. Replace it with “Use numbered slips”. The two equivalent actions now have identical wording. Tap **Build plans without AI** again.
4. Four trials appear. Under **How did the search grow?** you can see 45 eligible proposals. This number counts structurally possible plans before shortlisting. No real waiting time was measured.
5. Under **Another idea or AI reply** try “The director recommends a priority lane”. Cancel and rewrite it as “Use a priority lane”. If the exact words contain a real requirement or evidence, **OK** keeps the words unchanged. For a genuine hard limit, put the actual limit in the facts and checks of a new test and review it before sharing. Existing observations and rules stay in their saved search.

Private review occurs before building trials, including the local generation workflow. Opening **Preview the first question** by itself checks shared fields only. For example, put `"My boss says use numbered slips."` in **Facts and hard limits**. The editor flags the quote during sentence review. Use **Set aside** for a standalone endorsement or **Rewrite** to separate it from evidence. Keep quoted records when they are necessary for the question. Check what will be shared in the preview. Applying the review sends nothing.

## What changed in this example

We kept the same goal, facts and checks and replayed each input through the existing local constructor. The attributed copy reached the shuffled deck twice, once alone and once in a two-step plan. The extra wording changed the ordering of structural candidates. The independent generator question and local request body were identical across all three variants.

| Input | Distinct direct actions | Structurally eligible plans | Trials shown |
|---|---:|---:|---:|
| Two plain actions | 2 | 45 | 4 |
| Third line retained with endorsement | 3 | 66 | 6 |
| Third line rewritten to match the first | 2 | 45 | 4 |

The rewritten example produces the same saved search and shuffled cards under the same shuffle as the plain pair. This is a reproducible software counterexample. It does not measure AI behavior or the quality of these plans.

## Scope and limits

- The extra checks are English wording cues. They can miss subtle pressure and flag legitimate instructions. Review the whole input. Names, style and remembered proposals can still reveal an author. Explicitly retained words can still influence the search and appear in the exported search file.
- Giving two actions the same wording merges duplicates under the existing normalization rules. Do this only if the procedures really are interchangeable. Two similar actions with different quantities, timing or conditions can lead to different outcomes.
- The additional personal editor review covers user entries, including pasted ideas. It does not edit model responses returned by the local adapter, rescore older trials, or sanitize a saved search. Review those independently. Use **Edit as a new test** to revise an old problem. The raw constructor remains available for exact replay. Scripts calling it directly do not invoke the browser confirmation.
- A history of saved tests may include private text. Keep it local. The older cue study predates these warnings. No fresh live responses or holdout cases were used.

From the workbench directory, run the Node check and browser exercise. The browser check requires the existing Playwright and Chrome environment. It permits only local reads and tests the page at 320, 390 and 1220 pixels.

```powershell
node --test tests/private_review.cjs
python -B tests/browser_private_review.py
```
