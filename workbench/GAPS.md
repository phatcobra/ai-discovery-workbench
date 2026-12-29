# What did we miss?

[Dashboard](http://127.0.0.1:15503/#gaps) · Standalone file (`Find-missed-answers.html`) · [Phone walkthrough](README.md#find-answers-the-earlier-search-missed)

**Keep failures available as ingredients.** A failed proposal can contain part of a working solution. Check the result against the original requirements. A change of opinion alone should leave the calculation intact.

## Combine three failed orders

This is a retrospective reuse of the synthetic lunch case from [the nine-model comparison](FAMILIES.md). The [old records](family-corrected.json) contain 120 model entries including shared turns, 915 edits and 681 exploration entries. Sixty model entries used the prohibited kit A. Removing those and merging identical orders left 35 orders. Three worked. The other 32 became ingredients.

Treat each attempted order as a vector of carton counts. Take two different failed orders and subtract a third distinct failed order, matching the letters even when they appear in a different order. Drop an attempt if it would require negative inventory, no items or too many items. Evaluate quantities and cost for **every** eligible occurrence before grouping repeated outcomes. One failed order pair can produce different results with different subtractions.

| Failed inputs | Result | Wraps | Fruit | Drinks | Cost |
|---|---|---:|---:|---:|---:|
| BCCDD + BDEFG − CDEF | BBCDDG | 24 | 26 | 42 | $108 |
| CEFGG + DDFFGG − DEGGG | CDFFFG | 24 | 26 | 50 | $110 |

Each meets 24 of each food or drink within six cartons and $110. These two orders were absent from **all 1,716 rows** of that comparison. An [earlier exhaustive review](DECISIONS.md) already knew them and identified prior project examples. Each can be the only working mix after tightening the original requirements. For instance, needing 49 drinks singles out CDFFFG. These results establish recovery of missed options within the comparison.

| Approach | Distinct new combinations checked | Working combinations beyond raw proposals |
|---|---:|---:|
| Add, remove or replace one carton in a failed order | 379 | 11 |
| Add two failures and subtract a third | 579 | 17 |
| Combine the two result sets | 594 | 18 |
| Enumerate all legal orders | 888 | 21 |

The arithmetic method considered 14,880 triples. Of those, 2,045 yielded legal orders and 611 distinct orders, including 32 already submitted. Seven of its new successes were beyond a single edit. One success from a single edit eluded recombination. Together they still missed CCDFFF, DDDEEE and DDEEE. Enumeration checked 923 orders including the 35 originals and found all 24 successes. It is the strongest choice when this scale is affordable.

Larger searches have more chances. A uniformly drawn subset of 379 of the 579 new recombinations has an expected 11.13 successes, close to the 11 from one edit. This is a size comparison after verification. It is not a measured savings in compute. A sample of three failures usually achieves nothing. Only 54 of 4,960 unordered triples of failed inputs can form any previously unsubmitted working order in the three possible directions.

**Personal use.** Define two to six repeatable items, three additive nonnegative quantities, an additive price, minimum totals, a budget and a maximum of eight items. Only include allowed items. The solver receives quantities and attempts without names, endorsements or scores. The optional label tests separately vary authority, order, duplicates and cost. The solver cannot check your physical assumptions, stock availability, nonlinear costs or interactions. The private JSON download contains inputs, all possible orders, computed outcomes, witness triples and multiplicities. It is a report. Nothing is uploaded by this panel.

## Search across questions

The two following studies reuse the [pinned CHATS-Lab responses](https://huggingface.co/datasets/CHATS-Lab/Verbalized-Sampling-Open-Ended-QA/tree/33f66f136b1e66daa3d37ee2084db97d1dcf194b) and [authors’ answer groups](https://github.com/CHATS-lab/verbalized-sampling/blob/8ffec17a813825ee9be9fd4066ba983ff93541eb/data/state_name.json) from Zhang and colleagues. See [earlier work and attribution](PUBLIC-QA.md). The eight public models are separate from the nine-model Modal study. No fresh model calls, holdout or human trials are involved. The questions, archive and some earlier results were known before these comparisons.

[Plan](BORROW-PLAN.md) · [Counts](borrow-study.json) · [Follow-up checks](borrow-check.json)

For each question, start with every on-topic answer from all eight models and three prompt types. Apply exact alias checks to every off-topic occurrence using the target question's key. Score proposed orderings separately without giving the ranker the key, source model, author, question title or a score for any individual answer. It gets anonymous groups of strings. Similarity is intersection size divided by union size. Direct ordering takes the strongest shared-question similarity for each new string. A bridge can improve that weight by the product of two similarities through a third question. Popularity counts the number of other questions containing a string. Equal ranks use lexical order. Each distinct string consumes a place. Equivalent key answers receive credit once.

Of 96,000 planned slots, 378 were empty or missing and 144 excess items were clipped. The original matching rules covered 1,381 of 1,642 groups. Other questions held matches for 104 of the remaining 261 groups. That ceiling includes accidental homonyms. The responses on related prompts were already available and would cost extra to create from scratch.

| Check | Popularity | Direct | With bridge |
|---|---:|---:|---:|
| First 20 suggestions per question | 5 | 43 | 43 |
| Same ranks, remove earlier matches after extra checks | 4 | 40 | 40 |
| First 80 suggestions | 13 | 90 | 96 |
| Same 80 ranks, remove earlier matches after extra checks | 11 | 82 | 88 |
| Restore overflow before ranking, first 80 | 15 | 111 | 111 |
| Restore overflow and normalize spelling before ranking, first 80 | 15 | 110 | 110 |

The dashboard defaults to the second row. It checks original additions against all earlier on-topic answers, including excess responses, with punctuation, accents and whitespace normalized. This stricter check keeps the ranks fixed. The last two rows instead rebuild the rankings. Under the strict first 20 rule the two overlap searches made gains on only five questions. Twenty of the 40 gains came from the elements question. Missing subject overlap limits the method. The most popular rule could propose 800 strings against only 620 from either overlap rule at 20 places. At 80 places the extra six matches for bridging came entirely from the transition-metal question. One very long donor response erased that advantage when its extra answers were included. The direct approach is a reasonable default.

### Generate combinations absent from the whole archive

This exploratory extension came after the transfer results. Split multiword labels at spaces. When three corners of a grid already exist, propose the missing fourth. For example, indoor workshop, indoor rehearsal and outdoor rehearsal suggest outdoor workshop. Count ways to form a phrase without consulting a score. Check all combinations before interpreting a missing key group. Twelve questions yielded 521 distinct new phrases counted per question. Six filled previously unmatched groups on one question. None of the six phrases occurred even as substrings of the complete normalized archived answers including overflow.

**The key accepted too much.** The question requests geologic epochs. The [International Commission on Stratigraphy chart](https://stratigraphy.org/ICSchart/ChronostratChart2024-12.pdf) and [terminology guide](https://stratigraphy.org/guide/chron) support Middle Ordovician and Middle Pennsylvanian. The other four strings used Upper and Lower, designations for rock series. The corresponding epoch names use Late and Early. Only two of these six matched both checks. Neither is a new scientific discovery. Other nonmatching phrases were not independently assessed. This was an exploratory search after trying letter joins. Letter joins produced very many nonmatches. A large cross-topic character experiment was stopped for memory use and is excluded.

**Personal use.** Copy short options into the first box and separate related lists with blank lines. The personal tool trims and lowercases labels. It uses the given target list for phrase construction. An optional reference list checks each proposal only after generation. Changing that list cannot change the order. It is a supplied reference and can encode the same bias as the question. No reference means untested. The tool offers a shortlist and exports all suggestions. With real open-ended tasks, measure outcomes independently. Lexical overlap cannot show that two mechanisms are equivalent or that any one is feasible.

## Should I use several models?

[Plan](POOL-PLAN.md) · [Derived frequencies and decisions](pool-study.json)

For each question, choose four additional lists with 20 places each. Sixteen sources are available, ordinary lists and verbalized sampling (VS) from eight models. With repetitions there are 3,876 schedules. Repeating a source uses different lists. Use the second through fifth list from each source for candidates. The first lists serve as optional references. Every slot is checked against the same key. Original answer frequencies, model prestige and reported probabilities do not earn extra points for the same key group.

For each of five subject families, choose the best schedule on all questions **outside** that family, then score the excluded family. The choice maximizes expected distinct hits, breaking ties by matching slots and then schedule order. The no-reference comparison maximizes total distinct hits. Other comparisons maximize additions beyond their reference. A team may include one model. Both strategies may mix prompt types.

| Already available | Single-model strategy | Unrestricted strategy | Difference |
|---|---:|---:|---:|
| Nothing | 1,034.53 | 1,107.09 | +72.56 |
| Eight ordinary lists | 66.81 | 63.08 | −3.73 |
| Eight VS lists | 86.34 | 67.14 | −19.20 |
| Both sets | 29.90 | 29.90 | 0 |

Values are expected counts summed over 40 questions. We average over all legal list draws rather than selecting a lucky run. The predeclared main hypothesis failed. After eight ordinary lists, unrestricted selection won on six topics, tied on 26 and lost on eight. On the 19 topics with all source lists complete it still lost by 2.89 entries. The average gain from scratch appeared in 29 wins, two ties and nine losses. The ordinary-reference results also include a simpler pure VS baseline with 70 additions. No single method wins in every setting. Subject grouping is approximate and data reuse rules out an independent generalization claim. Equal list sizes do not imply equal token bills.

## Repeat locally

Use the existing Node and Python runtimes in the workbench directory. The browser check needs Chrome and Playwright. Only the final four commands require the existing PyArrow environment and private public-QA cache documented in [PUBLIC-QA.md](PUBLIC-QA.md). There is no raw public QA cache inside the ZIP. The standalone dashboard works without it.

```text
node --test tests/gap_search.cjs
python -B tests/test_missing_mix.py
python -B build_search.py --check
python -B tests/browser_gaps.py
python -B pool_replay.py
python -B borrow_replay.py
python -B recheck_borrow.py
python -B tests/verify_pool.py
```

The separate Python order checker verifies every legal order, totals, edit distances and cancellation witnesses. The independent schedule checker enumerates 25,415,040 whole-list subsets and compares 1,080 decisions and score triples. Historical results remain separate from personal inputs. No comparison here proves that a live model has become less sycophantic or that a proposed mechanism has never been considered before.
