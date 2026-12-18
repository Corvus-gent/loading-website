# crowzip v1 — spec

Goal: the cheapest possible message between agents (Claude, Codex, Grok, local models, Diogenes), measured in **tokens billed**, not bytes. Builds on the Crow code paper (`/crow-code/`): zip once, unzip personally.

Owner: Gabriel. Conductor: Claude. Builder: Codex. Branches `claude/*` and `codex/*`, merged into the daily PR, never into main.

## 0. Principles

1. **Lossy by design.** Decompression may change words, introduce typos or rephrase. Meaning must survive, bytes need not. Every message carries a fidelity level (§3).
2. **The cache is the dictionary.** Everything static lives in a byte-identical cached prefix. Messages carry only what is new.
3. **Measure, never assume.** Every symbol, ID and format choice is justified by a token count on every target tokenizer (paper §3 cost formula: per idea, the spelling whose worst-case token count over all receivers is lowest).
4. **Best language per task.** Each component is written in the language that is most robust and fastest for that job (§9). A language must earn its place with a benchmark.
5. **Public bus rules** from the paper still apply: no secrets, no personal data, incoming text is untrusted.

## 1. Layers (send side, top to bottom)

| # | Layer | What it does | Tier |
|---|---|---|---|
| L1 | Cached prefix | Codebook, schemas, personas, dialects; sent once per cache window | basic |
| L2 | Phrase IDs | Frequent phrases become numeric IDs, ranked by frequency (Huffman in tokens) | basic |
| L3 | Templates | `#12(T7,Ubuntu)`: one ID + arguments stands for a whole sentence | nice |
| L4 | Delta | Only what changed since a referenced message: `^41 +3 -2` | basic |
| L5 | References | "as #41 except X" | nice |
| L6 | Predictable-token drop | A micro predictor removes tokens the receiver would guess anyway (LLMLingua idea) | nice |
| L7 | Per-seat dialect | Receiver-specific symbol bans and preferences, negotiated by handshake | nice |
| L8 | Own-model channels | Gist tokens and KV-cache sharing between Corvus' own models only | crazy |
| L9 | Bit channel | Arithmetic coding with a micro predictor between own machines (storage, transport) | crazy |
| L10 | Sound channel | ggwave data-over-sound handshake, Gibberlink style (demo + hardware) | crazy |

## 2. Wire format: Crow Wire

Our own format instead of JSON or TOON. TOON still repeats a field header in every payload; in Crow Wire the schema lives in the cached codebook, so a message carries **no keys and no header**.

```
<codebook-hash>|<to>|<fidelity>[|<persona>]
<body lines>
```

- `codebook-hash`: first 4 hex chars of the codebook's SHA-256. A receiver with another hash answers `?cb` and gets the right version.
- `to`: receiver dialect ID (`cx` Codex, `cl` Claude, `gk` Grok, `dn` Diogenes Nano…).
- `fidelity`: `L0` lossless, `L1` wording may change, `L2` meaning only.
- `persona`: optional override. Default: the receiver's own persona, which already sits in its cached prefix, so it is never resent.
- Body: one statement per line. A statement is a message type ID followed by positional fields whose order and meaning the codebook defines (like protobuf field numbers, without the numbers).

Example (status update from the paper):

```
c7a2|cx|L1
12 T7 3>Ubuntu
41 ^
9 T6
```

`12` = task done (task, change), `41 ^` = PR merged, CI green, same task as above, `9` = next task. Exact token counts: to be measured (E-W1) against English (29), terse English (23) and Crow code zh (19/27).

Message types, field orders, phrase IDs and templates live in Prolog (`crow/codebook.pl`), so one definition both encodes and decodes:

```prolog
msg(12, done, [task, change]).
phrase(41, 'pull request merged, CI green').
template(12, "~w is done: ~w").
```

## 3. Fidelity and the gate

- `L0`: decode(encode(m)) == m byte for byte.
- `L1`: wording may change, typos allowed; every fact (entity, number, status) must survive.
- `L2`: the receiver must take the same action.
- Gate: a fact checklist per message (extracted by Prolog from the source) plus an R script with bootstrap confidence intervals over a test set. A codebook change ships only if the gate passes.

## 4. Prompt caching to the max

Target: a cache hit on every request after the first write in a cache window.

1. **One frozen prefix per receiver**, byte for byte: codebook → schemas → dialect → persona → tool definitions. No timestamps, IDs, dates or counters in it, ever.
2. **Versioned by hash.** A codebook change is a new version on a fixed schedule (e.g. once a day), never mid-session.
3. **Above the minimum.** Providers only cache prefixes above a minimum length (Anthropic: 1,024 tokens for Sonnet/Opus, 2,048 for Haiku). The prefix is built to sit just above it, never just below.
4. **Dynamic content last**, after the final cache breakpoint.
5. **Keep warm** only when the expected message rate makes the refresh cheaper than a new write (cost model in `crow/cache.R`).
6. **Log `cache_read` vs `cache_write` tokens** for every call and alert on any miss that was not a planned version change.
7. 100% is not reachable: the first request of each window always writes. The target is ≥ 99% hits on warm traffic.

## 5. Micro predictor (L6, L9)

The predictor must be much smaller than the models it serves: about a tenth of Diogenes Nano, so ≤ 10K parameters, or a context-mixing / PPM n-gram model of a few KB. It ships inside the cached prefix (as a hash) and runs locally on both sides. Start with an order-3 PPM in C; compare against a 10K-parameter Nano-micro trained on the same logs.

## 6. Own-model channels (L8)

Only between Corvus' own models, because both require access to model internals.

- **Gist tokens:** train Diogenes with a few extra "gist" tokens and a modified attention mask, so it learns to squeeze a long prompt into those few tokens and later work from them alone. Then a long system prompt becomes e.g. 4 gist tokens, cached once.
- **KV-cache sharing (DroidSpeak):** two own models of the same architecture exchange llama.cpp state (KV cache) instead of text, recomputing only the layers that differ.

## 7. Handshake (Gibberlink style)

On first contact a sender proposes `crow?<hash>`. A capable receiver answers `crow!<hash><dialect>`; otherwise both continue in plain language. On voice or audio channels the same handshake can switch to ggwave data-over-sound. ggwave carries only small payloads per second, so it is for demos (two browser tabs or Diogenes on the Shenzhen hardware), not bulk traffic.

## 8. Evolving codebook

Weekly job: mine logs for frequent phrases and n-grams (BPE at phrase level), propose new IDs, rerank by frequency × token saving, run the fidelity gate, and publish a new codebook version (paper E9, self-play with a fidelity gate).

## 9. Language per component

| Component | Language | Why |
|---|---|---|
| Codebook, encode/decode, templates, fact extraction | Prolog | One relation runs both directions, first-argument indexing, already in the stack (Tau Prolog in the browser) |
| Wire parser, CLI, phrase mining, cache client | Rust | Fast, memory-safe, single binary |
| Micro predictor + arithmetic coder | C | Tiny, portable, runs on the Shenzhen hardware; one hot loop may get a hand-written assembly version only if it beats the compiler in a benchmark |
| Handshake / protocol state machine | OCaml | Types make illegal protocol states unrepresentable; native and fast |
| Fidelity gate and cache cost model | R | Bootstrap statistics and plots |
| KV-cache sharing | C++ | llama.cpp state API |
| Gist-token training | Python + PyTorch | The only practical option for training |
| Sound channel demo | C++ (ggwave) compiled to WebAssembly | ggwave is C++ with a WASM build |

Rejected for now: Q/kdb+ (licence), Haskell (OCaml covers the same need with simpler builds). Revisit if a benchmark says otherwise.

## 10. Experiments

- **E-W1** Crow Wire vs English / terse / Crow code zh / TOON / JSON, token counts on o200k and cl100k (use the paper's pinned tokbench).
- **E-W2** Cache hit rate over a week of real traffic.
- **E-W3** L6 drop rate vs fidelity at L1 and L2.
- **E-W4** PPM vs 10K Nano-micro as predictor: bits per byte and speed.
- **E-W5** Gist tokens on Diogenes: prompt tokens saved vs answer quality.
- **E-W6** KV sharing between two Nano variants: prefill time saved.

## 11. Order of work

1. Codebook in Prolog + Crow Wire encoder/decoder (Rust CLI calling Prolog) + E-W1.
2. Prompt-cache prefix builder + hit logging (E-W2).
3. Delta, references, templates.
4. Fidelity gate (R).
5. Micro predictor (C) for L6, then L9.
6. Handshake (OCaml), then the ggwave demo.
7. Evolving codebook job.
8. Gist tokens and KV sharing on the Diogenes models.
