# Local comparison attempts

**Overall, three requests started and no usable answer arrived.** Three other slots were left unused. No retries or cloud inference. These are resource diagnostics. Neither model produced a score.

## Original Qwen plan

**No scored pair.** Two Ollama requests were attempted out of six authorized. Zero usable replies arrived. This is a capacity finding. It gives no evidence for or against the prompt.

| Development task | Ordinary list | Same task with the pasted prompt |
| --- | --- | --- |
| Delivery routes | No reply by 180 s | No reply by 600 s |
| Community lunch supplies | Skipped | Skipped |
| Community news | Skipped | Skipped |

The client recorded generic local request failures at the respective deadlines. We increased only the client read timeout for the second request after observing slow loading. That timing difference and the missing outputs rule out a fair comparison. No retries, model changes, cloud inference or holdout. Four calls were left unused because the second request also failed under severe memory pressure.

## What was locked

One first reply per arm, ordinary first. Both get an ordinary slot and four alternatives under the same facts and exclusions. The second gets the original [instructions](independent-search.md) as a prefix. The primary measure is the number of distinct valid alternatives after excluding defaults and duplicates. [Scoring details](DISTRIBUTION.md#five-choice-practice-problems) describe the additional checks. Missing transport responses are unobserved. Do not convert them into a tie or zero performance.

* Ollama 0.32.6, `qwen3.5:4b`, local Q4_K_M, temperature 0.3, seed 42, 4096 context, 192 output token cap, thinking requested off.
* Model digest `d8b0f5e9760cd1682034f292d7ef72ec46f432149be0df7574bf2d6e92e38c04`.
* Prompt SHA-256 `c83374ab1ce2239e4926c2bd8708bf334522120f9f8d466a4ea99d5639f0e0ce` over the normalized prompt, excluding outer whitespace.
* Protocol SHA-256 `d35f85b9b2daa451394db907b209559b96bd4c2f2ed1702f2ed2771361113b85`. The attempt ledger and full pre-run protocol are private to the original PC under `.lab/paired-ollama/qwen35-dev-20261228-01/`. No live score is bundled in the examples.

## Resource check

Windows reported about 16 GB of RAM and a GTX 1080 with 8 GB of video memory. The local Ollama endpoint was served through WSL. The [running models endpoint](https://docs.ollama.com/api/ps) showed the loaded model using zero bytes of video memory. Windows reported as little as 97 MB of available physical memory in spot checks. Both Windows and WSL reported driver 560.94 and compute capability 6.1. The [Ollama GPU guide](https://docs.ollama.com/gpu) specifies driver 570 or newer for capabilities 5.0 through 6.2. This mismatch is consistent with the observed CPU run. The exact cause of the timeouts was not isolated.

A useful next check, after resolving compatibility and freeing memory, is a fresh authorized pair with equal timeouts. Inspect the loaded model's GPU use during the run. A clean result needs both first replies, their score traces and total time. Do not pool it with this incomplete attempt.

## Separate smaller-model capacity check

After the Qwen process exited and memory pressure subsided, I chose the smallest installed model for the two unattempted tasks within the six-request limit. The separate plan used `llama3.2:1b` (1,260 MiB on disk) with identical task text, checker, instructions and generation options. It did not reuse the delivery task. The smaller model does not advertise a thinking control. The client omitted that field. The Llama and Qwen attempts stay separate.

* Model digest `baf6a787fdffd633537aa2eb51cfd54cb93ff08e28040095462bb63daf552878`.
* New protocol SHA-256 `f9db5ebe7038e5a500f3ce1cd01f3ccc31e10080c80ca61e9b82bff5f189b788`. The original PC has the private ledger in `.lab/paired-ollama/llama32-1b-dev-20261228-01/`.
* The one-off runner set a 150-second ceiling and stopped if available physical memory stayed below 384 MiB for five one-second checks. These limits applied to this diagnostic only. They are not automatic dashboard protections.
* The ordinary lunch request began with 2,307 MiB available and reached a low reading of 213 MiB. The guard ended the client attempt after 12.11 seconds. Ollama reported zero GPU bytes for the loaded model. The prompted lunch request and both news requests were skipped. Transport interruption provides no evidence about answer quality.
