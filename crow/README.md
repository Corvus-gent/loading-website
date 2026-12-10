# Crow Wire v1

The Rust CLI owns the wire envelope and input bounds. SWI-Prolog owns the public status vocabulary and the reversible relation between that vocabulary and the positional records. The CLI keeps messages on stdin/stdout and sends structured data to Prolog. It never consults input as code. `CROW_CODEBOOK` can locate the matching source on an installed system. The binary checks its exact bytes. `SWIPL` selects a local SWI-Prolog executable.

```sh
cargo build --manifest-path crow/Cargo.toml --release --locked
cargo test --manifest-path crow/Cargo.toml --release --locked
crow/target/release/crow encode --to cx --fidelity L1 < crow/experiments/status.json |
  crow/target/release/crow decode
```

The status JSON has exactly the eight fields in the fixture. The vocabulary allows only named public project/platform aliases, enumerated statuses and task IDs from 1 to 999. Unknown keys and arbitrary text fail closed. Keep secrets and personal data off the bus. At L0 the CLI sends a validated copy of the exact JSON text. At L1 and L2 it preserves every enumerated fact and reconstructs the JSON, including the codebook's default risk. A version mismatch writes `?cb` and exits with status 2. Sending the matching codebook in response is up to the transport until the handshake is implemented.

## E-W1

Run with the paper's [unchanged tokbench](https://github.com/gabe-maxxing/gabe-maxxing/blob/255310b7c891cf15ab7ebef8e43492f5933ba157/council/tokbench.py), `tiktoken==0.14.0` and the official TOON encoder. Tool output and codecs were tested on the public paper fixture.

```sh
npm ci --prefix crow/experiments
python crow/experiments/ew1.py /path/to/council/tokbench.py
python crow/experiments/codec_latency.py
```

| Representation | o200k | cl100k |
| --- | ---: | ---: |
| Paper English | 29 | 29 |
| Paper terse English | 23 | 23 |
| Paper Crow code zh | 19 | 27 |
| Official TOON 4.4.0 | 36 | 36 |
| Compact JSON | 38 | 38 |
| Crow Wire L1, envelope and final newline included | 23 | 23 |
| Crow Wire L1, body only | 13 | 13 |
| Crow Wire L0 | 50 | 50 |

English omits the next task's numeric ID in the paper. TOON, JSON and Crow Wire carry the same eight facts. On this fixture, one-letter aliases saved one worst-case body token versus full project and platform names. Omitting the codebook-defined default risk saved two tokens. The zh form is four tokens cheaper on o200k. Wire is four tokens cheaper on cl100k. On the two-tokenizer minimax criterion, Wire uses 23 versus zh's 27, tying terse English. Step 1 measured 22 tokens. The final codebook digest costs one more token. L0 is intentionally larger because it keeps the original bytes.

Local 25-run medians with Rust 1.100.1 and SWI-Prolog 9.2.9: Rust CLI version 1.344 ms, Prolog encode process 58.943 ms, wrapped encode 61.352 ms, decode 59.857 ms. Rust adds about 2.4 ms relative to this separate encoder baseline and rejects malformed envelopes before Prolog. Process startup is the dominant cost, so this is a CLI baseline rather than evidence for a high-throughput server.

## Prompt caching and E-W2

`crow prefix sonnet cx` emits the frozen prefix, full prefix/codebook digests and the profile threshold. The prefix orders the static codebook, schema, dialect, persona and empty tool definitions. Daily or scheduled versions belong in separate sessions. In an open session keep the prefix digest pinned. Updating a codebook, schema or persona yields a new prefix digest.

Count the exact static block with the target provider and record the measured count alongside its digest before sending requests. The local BPE results below are proxy measurements. Provider acceptance and its reported write count are the live check. The required measured count is at least 1,056 for Sonnet/Opus or 2,080 for Haiku, including a 32-token margin over the spec minimum.

Send validated status messages with `crow cache-request PROFILE RECEIVER`. It reads `{"prefix_sha256":"…","observed_prefix_tokens":1100,"wire":"…"}` and puts the validated wire after the last Anthropic cache breakpoint. The default cache window is Anthropic's five-minute ephemeral cache. The operator supplies the provider count and keeps the model, hash and request shape fixed within a session.

For direct Anthropic probes use `crow cache-call PROFILE RECEIVER MODEL PHASE` with that same JSON and `ANTHROPIC_API_KEY` in the environment. This sends a scoped public message and returns one NDJSON usage event on stdout. The client discards model-generated text and keeps authentication out of process arguments. To log an existing transport use `crow cache-log PROFILE RECEIVER PHASE` with `{"prefix_sha256":"…","usage":{"cache_read_input_tokens":1100,"cache_creation_input_tokens":0}}`. Set `PHASE` to `cold`, `version_change` or `warm` from the session schedule. Unknown usage stays null. Warm misses and partial hits alert, as do missing planned writes. Export only the resulting metric records. The CLI has no automatic warm refresh.

```sh
python crow/experiments/ew2.py /path/to/council/tokbench.py
```

| Prefix across all four dialects | o200k | cl100k |
| --- | ---: | ---: |
| Sonnet and Opus | 1,135–1,136 | 1,129–1,131 |
| Haiku | 2,141–2,142 | 2,134–2,136 |

The synthetic trace classified 99 of 100 warm calls as hits, raised one unexpected-write alert and summed 108,900 read and 3,300 write tokens. Those counters were known fixture inputs. **Real E-W2 is open.** The workspace has no Anthropic key and there are no observations from a week of real traffic.

## References, deltas and templates

The caller retains a full semantic message and assigns its session-local ID. Send `crow delta` an object with `id`, `base` (full wire) and `status` (updated JSON). For `crow resolve`, supply the retained `id` and `base` with the received `wire`. A bare reference carries the original facts. The canonical edit sequence replaces only the changed positional records; `-7` clears the optional risk. The resolver rejects incompatible metadata, missing context, the wrong ID and noncanonical edits. Supply the reference context from the receiving session, not from untrusted wire text. IDs are local to the session and must not be reused for a different base.

`crow template` produces a complete message with the alternate completion syntax. Decode accepts either syntax. The ordinary encoder uses positional records since they are cheaper in the measured case.

```sh
python crow/experiments/step3.py /path/to/council/tokbench.py
```

| Public status case | Complete positional wire | Alternative |
| --- | ---: | ---: |
| No change | 23 | 13, reference |
| Only CI changes | 27 | 20, delta |
| Every record group changes | 31 | 38, delta |
| Completion template | 23 | 24, template |

Numbers include the full envelope and are identical on o200k and cl100k for these inputs. Use a complete frame when many fields change. There is no automatic cross-tokenizer selection or shared reference registry in this version. Cache requests accept self-contained messages.

## Fidelity gate and refresh model

`crow facts` asks Prolog for the eight public facts and a deterministic next action. The action is to proceed, request review or hold, with the same next task and project. The local gate checks L0 bytes, L1 facts and L2 action separately. Run it before changing the codebook.

```sh
python crow/experiments/fidelity.py
python crow/experiments/fidelity.py --inject-regression  # expected to exit 1
```

All three tiers passed 72/72 generated public cases. The 10,000-resample R bootstrap produced [1.0000, 1.0000] on this all-success suite. The one-sided exact 95% lower bound was 0.9592. Injecting one changed action yielded 71/72 on L2, bootstrap [0.9583, 1.0000], and failed the gate. These observations measure the codec on the controlled fixture suite. They do not measure a model interpreting compressed prompts.

`crow/cache.R` evaluates one possible refresh using an observed arrival rate and caller-supplied costs in the same units. For illustrative write/read/refresh costs of 1.25, 0.10 and 0.20, at 0.1 expected calls per window the estimated saving of 0.1094 is below the refresh price. At two expected calls the estimated saving is 0.9944 and the decision flips. The model assumes Poisson arrivals. No automatic refresh is scheduled.

## Step 5 predictor prototype

`python crow/experiments/predictor.py` compiles the bounded C order-3 escape/backoff predictor and trains it on 54 generated public messages. It scores 18 held-out messages. The 5,636-byte model uses up to four observations per hashed context and a smoothed unigram fallback. The script tests the input size limit and requires the held-out estimate to improve on order zero.

| Holdout | Order 0, estimated bits/byte | Order 3, estimated bits/byte | Order 0 → 3, MB/CPU s |
| --- | ---: | ---: | ---: |
| Body, 479 bytes | 3.578 | 2.696 | 136.18 → 54.35 |
| Full wire, 677 bytes | 3.958 | 2.182 | 131.64 → 56.16 |

Keeping the prototype as an experiment costs under 6 KB of model state and improved the body estimate by 24.7% relative to order zero. The full-wire result also benefits from repeated headers. These are probability-derived code lengths, with no compressed stream or billed-token saving measured. No predictor is wired into messages. **E-W3 and E-W4 are open** for dropping measured tokens against real recipient models and comparing to a trained 10K-parameter Nano-micro on the same corpus. The arithmetic coder, OCaml handshake, audio demo, evolving codebook and own-model channels remain open.
