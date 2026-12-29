# One discovery decision

**Keep the ordinary scheduling rule.** On a new timing trace for the test PC, no proposed order was good enough to replace it. The scheduling question and the AI input workflow below have separate evidence.

## What was tested

The workbench evaluates two ways of fitting each rule. Can a different execution order finish all those jobs sooner with two workers, without changing any results?

The [written contract](FORWARD-DIRECTIVE.md) required a 1% time saving against the best fixed control and absolute residual correlation at most 0.20 with each control and retained solution. It rejects missing correlations. These thresholds are choices for this experiment. Residual here means excess batch time over the larger of the longest job and half the work.

| Order selection | Eligible | Different order sets | Best modeled finish | Passing behaviors |
| --- | ---: | ---: | ---: | ---: |
| Five ordinary policies | 5 | 5 | 3.721478 s | Reference |
| Seeded software shuffles | 100 | 100 | 3.758174 s | 0 per 100 |
| Structural combinations | 100 | 95 | 3.704704 s | 0 per 100 |

The ordinary winner put larger estimated split counts first. The fastest proposed rule alternated between the estimated split count and that count weighted by training disagreement. It saved 16.77 ms, or 0.451%. Its largest absolute residual correlation was 0.415. Three of the 95 different structured order sets also matched a control exactly. Every eligible occurrence received the complete replay before redundancy checks. No rule met the saving requirement.

The clock measured 480 actual calls on the test PC after the orders were frozen. These ran sequentially on previously used development inputs. The two-worker finish times are simulations on those fixed costs. Reordering can change real cache behavior and concurrency costs. This does not establish a deployment speedup, performance on novel AI prompts or a model's rate of original discovery. There were no model calls. The plain arm measures shuffling. The ordinary unprompted model rate remains unknown.

As a diagnostic after scoring, a separate calculation enumerated possible worker loads in each 16-job batch. Even an ideal split with advance knowledge of every duration would take at least 3.670463 s in this model, at most 1.371% faster than the ordinary winner. The small margin makes further ordering experiments a low priority. The next practical question is whether the solver can avoid recomputing equivalent splits while preserving every valid decision and witness.

### Reproduce and inspect

Run `node forward-dispatch.cjs replay` from this directory. It rechecks the frozen files and reconstructs all decisions without measuring again. The [contract](forward-dispatch-v1/contract.json) precedes [order generation](forward-dispatch-v1/orders.json), the [start record](forward-dispatch-v1/started.json), [raw durations and output hashes](forward-dispatch-v1/trace.json) and [scored residuals](forward-dispatch-v1/results.json). The local record is tamper-evident against its recorded hashes. It cannot independently certify time or authorship. Both complete sets of solver outputs matched their pre-existing reference hashes. No project holdout was opened.

The [older three-problem replay](INDEPENDENT-ROUNDS.md) has 67 unique eligible plans, 16 passes and 51 failures. The passes form 13 behaviors. Ten fit the display budget. Neither the ten displayed results nor the underlying 13 behaviors are commensurate with time residuals here.

## Use the prompts

Under **Find different solutions → Get a prompt I can use**, choose [Daily questions and discovery](discovery-daily.md) for a personal chat or [One real problem only](discovery-redirect.md) for an agent. Edit, copy or download. Earlier prompts and results retain their original wording. The two new texts have no live model comparison.

### Send plans to the numerical verifier

1. In [Blind discovery](https://phatcobra.github.io/ai-discovery-workbench/#flow), choose **My problem**. Supply quantities, costs, limits and actions. Disable prohibited actions. Select **Use these rules in blind discovery**.
2. Enter any personal proposal as step numbers. Set the validation requirement and similarity limit. Open **Ask an AI for plans without giving it my opinion → Make two requests**. Inspect the numbers before sharing. The first request asks for straightforward plans. The second starts at the goal and works backward across all outcomes. Keep the two chats separate.
3. Paste both JSON replies. Each is exactly `["contract ID", [[0,1],[2]]]` with the actual ID from the request and up to eight plans of one to six enabled moves. The array indices in the requests start at zero. The dashboard converts them to its own step numbers. The example shows syntax only. Leave both blank to use just the existing software.
4. Select **Generate and freeze proposals**. Add fresh observations after the freeze. Choose **Verify every eligible plan**, inspect the failure traces, then **Save full archive**. Simulated cases are practice. The software cannot certify when supplied observations were collected. A final confirmation must use separate data after selection.

The [adapter](blind-packet.js) never sends text from the goal, names, preferences or current submissions to a generator. It uses numerical transitions, problem limits, optional historical anomalies and compact anonymous patterns. The controls and user plans face the [same verifier](flow-current.js). Claims of quality or source are outside the JSON format. The saved group “submitted” combines hand-entered and imported occurrences. Source-specific model rankings cannot be inferred from it.

For automation, `await BlindPacket.generate(problem, settings, previous, askFresh)` takes a caller-provided function that accepts one prompt and returns raw JSON text in a new, isolated context. It returns the frozen packet. Only then supply new numeric cases to `await FlowCurrent.finish(packet, cases, "supplied")`. No provider is selected automatically. The model cannot replace the grader. This path uses the existing flow gate, with binary development probes and separate supplied validation rates. It does not apply the scheduling experiment's continuous residual metric to arbitrary prose.

Run `node --test tests/forward_discovery.cjs` for the adapter, archive and timing replay checks. These use scripted replies. Numeric fields may still carry unintended signals, and blindness to a label cannot demonstrate universal resistance to persuasion.
