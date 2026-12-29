# Look for a working answer after every archived attempt failed

[Dashboard](http://127.0.0.1:15503/#rescue) · Portable page (`Find-a-rule.html`) · [Hands-on walkthrough](README.md) · [Initial plan](RESCUE-PLAN.md) · [Initial results](rescue-study.json) · [Follow-up checks](rescue-extra.json)

## What a minority vote tells us

The four practice examples leave eight exact rules. For 010101, only the rule allowing 0, 0, 1, 1 with gaps predicts yes. Under the subsequence definition it is correct. Requiring a continuous balanced group containing a nested pair makes the same prediction wrong. The identity of the person favoring either answer cannot settle which definition applies.

After seeing that example, we checked every binary sequence of length zero through ten except the four examples. That leaves 2,043. In 358, exactly one rule said yes. That yes was correct on **22 of 358** with gaps allowed, **0 of 358** under the continuous definition. These are different contracts, with equal weight per string. This measures local disagreement among eight related formulas. It does not estimate what human experts typically believe. The dashboard recomputes the counts. An independent check enumerates index combinations and uses a stack to verify the two definitions.

**Practical rule.** Test the proposals before counting how many look alike. Ask what happens where the successful rules disagree. The observation can disprove even the simplest rule. An unknown result cannot establish which answer is correct.

## Where the 25 programming tasks came from

We took all 25 tasks on which none of 16 archived attempts per task passed both basic and extended checks in the [pinned WONI-Correctness release](https://huggingface.co/datasets/euisuh/WONI-correctness/tree/f0c49d2d0e148c4207b8a77054cf427c1b0993a3). [The earlier replay](RECHECK.md) covers the parent set of 132 tasks. These 400 rows included 384 distinct task-local source hashes and 15 basic passes. There were eight ChatGPT and eight StarCoder samples for each task. We did not rerun those submissions. The archive's own split names have no connection to this project's sealed holdout.

We used the inputs from [HumanEval+ v0.1.9](https://github.com/evalplus/humanevalplus_release/releases/tag/v0.1.9). The decompressed data match the fingerprint in both result files. Release code and saved AI submissions were never executed. Two coding assistants divided the tasks between them, each writing a plain and an alternate implementation for the assigned tasks from restated specifications. They received no expected outputs, examples, reference code or user preference. A separate assistant read the public reference as text and reconstructed its behavior. The study designer had inspected public descriptions and data characteristics. Familiarity with these public tasks, common model training, errors in restatement and shared reasoning can influence the results.

We recorded [file hashes](rescue-lock.json) before scoring the two implementations per task. Both passed the same **21 of 25** tasks under the initial local comparison. Pairing the two gained zero additional full tasks. Each faced 301 basic and 18,269 extra inputs, including repeats, with 18,528 distinct task-local inputs. The additional return-type check on task 137 matched on all 1,008 inputs. The replay checks values, tolerances and input mutation. It does not recreate worker timeouts, memory limits, Python versions or the official execution harness. There is no direct success-rate comparison between these conditions and archived AI replies.

| Task | First and alternate results | What happened after inspection |
|---|---|---|
| 32 · polynomial | 759 and 661 of 888 compatible | Separate mathematical checks below |
| 91 · first word | Both 1,005/1,006 | A sentence consisting of I alone was counted. Requiring a following space and text matched all saved cases. |
| 132 · brackets | Both 984/1,014 | Looking for a continuous nested group matched all. The original answers follow the written subsequence definition. |
| 151 · odd squares | Both 1,004/1,006 | Including Python's true boolean as the integer 1 matched all cases. |

The repairs used feedback from the same data. They cannot be added to the frozen score. The stripped inputs protect some choices against overt preference, while designer choices of representations, scoring rules and examples still matter.

## What the automatic search found

We chose four tasks with compact representations. The rule grammar was frozen with the first study. The adapter and benchmark replay were implemented afterwards. For training we generated all permutations through size six or event strings through length six. Direct training labels used rotations, neighbor checks, four-index subsequences or the final token. We collapsed repeated event strings after checking for conflicting labels. We tested every rule against every distinct training string. The cost and enumeration order break ties. Contiguous rules here include prefix and suffix checks. Both restricted pools include constant rules.

| Task | Rules | Different training strings | Count misses | Contiguous misses | Best overall rule | Longer cases correct | Public correct | Public correct outside training strings |
|---|---:|---:|---:|---:|---|---:|---:|---:|
| 109 | 258 | 116 | 0 | 19 | Fewer than two drops on a ring | 5,040/5,040 | 958/958 | 495/495 |
| 118 | 258 | 127 | 40 | 0 | 010 together | 1,920/1,920 | 1,013/1,013 | 904/904 |
| 132 | 258 | 127 | 29 | 12 | 0011 with gaps allowed | 1,920/1,920 | 984/1,014 | 941/968 |
| 134 | 986 | 1,093 | 122 | 0 | Ends with 01 | 8,748/8,748 | 1,001/1,001 | 797/797 |

Training permutations include 874 raw examples. Longer cases cover all permutations of seven distinct elements, binary lengths 7–10 and ternary lengths 7–8. All exact fits were checked. Task 109 had two equivalent forms and the other tasks one each. Closing the ring, mapping vowels to 1, returning the centre of the last matching triple, translating brackets and prepending a boundary to the space/letter/other alphabet are supplied human design choices. Public cases outside training are classified by the projected event string, with repeated cases retained. All four longer tests use the same constructed definitions as training. Strong scores there do not resolve an ambiguous external requirement.

For continuous nesting, a matched outer pair that contains a pair implies two consecutive opening brackets somewhere before two consecutive closing brackets. Conversely, take the last adjacent opens before the first following adjacent closes. The intervening symbols must alternate starting with a close and ending with an open, or be empty. This produces a balanced nested block. The six-character sequence [][][] is a shortest counterexample to equating this test with a subsequence. The latter can use positions 1, 3, 4 and 6.

### Using your own event data

Only an alphabet and labeled event sequences enter the fit. The optional test sequence is excluded from training. Without a query, the program looks for a shortest disagreement up to length six, preferring a balanced split. The result form hides predictions until you give the observed outcome or mark it unknown. This is a local interface convention. A user can inspect the page or fill in any answer. No server enforces a blind trial.

The JSON export records sorted distinct training data, every rule's structural key, training output vector, misses, first counterexample, costs, the chosen test and every exact fit's prediction. The original order stays in the file after the screen groups correct predictions first. The export is for inspection. Rerun by entering the examples again. The finite grammar cannot express most programs. A perfect fit does not prove uniqueness. This experiment keeps every competing fit for falsification. For a separate archive using validation and a similarity threshold see [Blind discovery](FLOW.md) and [the audit of excluded plans](ROTATION.md).

## A verifier can be wrong

For task 32 we approximated the [EvalPlus 0.2.1 comparison](https://github.com/evalplus/evalplus/blob/v0.2.1/evalplus/eval/__init__.py) and its [polynomial calculation](https://github.com/evalplus/evalplus/blob/v0.2.1/evalplus/eval/_special_oracle.py). We required proximity to a specific reconstructed Newton result within 0.0001 plus 0.0000001 times its magnitude, and a signed residual no larger than 0.0001. A negative residual can pass the signed check even when its magnitude is large. A different root can meet the mathematical requirement while missing the chosen point. The exact original interpreter is unknown. We used explicit left-to-right binary64 summation. Other summation methods can change the result. Do not interpret the reconstructed reference points as saved model outputs.

Using floating-point absolute error alone, the original two implementations met the limit on 882 and 805 of 888. The highest coefficient was zero in 62 inputs despite the stated restriction. After trimming, 44 had an even degree and two had all coefficients zero. The alternate implementation raised exceptions in those 62 cases.

**After inspection** we tried bracketing by powers of two in both directions and bisecting with integer arithmetic. An independent power sum checks the result as a fraction. All 888 fractions met an absolute error of 0.00000001 or smaller. After rounding the answers to 64-bit floating point, 885 met 0.0001 under exact checking, 887 met it with floating-point evaluation and 803 passed the local compatibility test. The fraction output changes the representation. A benchmark expecting a float may reject it.

The reconstructed Newton outputs met the exact limit on 884/888. On the four misses, the naive calculation reported zero. For each we verified the following with exact integers and fractions.

1. Bound the derivative term by term on a positive interval centered on the reference with ten times the comparison radius. The bounds have the same strict sign.
2. Find two adjacent representable numbers in that interval whose exact residuals have opposite signs. Both absolute residuals exceed 0.0001.
3. Monotonicity means every representable number in that interval fails. The proof is local. A different root can succeed elsewhere.

For example, the computed answer 7999.418311588737 has exact residual approximately −6.54 × 10²⁰. The fraction −57019370230339733 / 72057594037927936 is close to a different root and gives about +5.43 × 10⁻⁹. The four coefficient lists, intervals, derivative bounds, adjacent numbers and exact errors are in [the follow-up record](rescue-extra.json). The browser checks stored decimal numbers by decoding the binary representation, or directly checks a fraction. It takes 1–32 integer coefficients of up to 18 digits each, constant first. The search is bounded and can miss double roots and crossings between probes. Failure to find an answer leaves existence open.

## Reproduce

Use Python and Node in the workbench folder. The dashboard and unit tests use the included small result files. For the two full replays only, place the uncompressed [v0.1.9 data](https://github.com/evalplus/humanevalplus_release/releases/download/v0.1.9/HumanEvalPlus.jsonl.gz) at `../work/eval-data/HumanEvalPlus.jsonl`. The SHA-256 of the raw decompressed file must be `50d50fda1ecf4c9168d762456ae29c1d8b8b922e68c66964f7891c98d93a04b7`. Preserve bytes and line endings. The portable workbench omits the raw dataset.

```text
python -B rescue_replay.py
python -B rescue_extended.py
python -B tests/test_rescue.py
node --test tests/rescue.cjs tests/root-exact.cjs
python -B build_search.py --check
python -B tests/browser_rescue.py
```

The last check uses an existing Playwright environment and Chrome. The first two replay only the pinned data and compare with saved results. An initial floating-point solver assumes this fixed contract. Do not expose these research functions to arbitrary code or unbounded user input. The browser uses separate bounded code. No local checksum establishes independence, historical novelty or the elimination of sycophancy.
