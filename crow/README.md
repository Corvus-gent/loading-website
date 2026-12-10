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
| Crow Wire L1, envelope and final newline included | 22 | 22 |
| Crow Wire L1, body only | 13 | 13 |
| Crow Wire L0 | 49 | 49 |

English omits the next task's numeric ID in the paper. TOON, JSON and Crow Wire carry the same eight facts. On this fixture, one-letter aliases saved one worst-case body token versus full project and platform names. Omitting the codebook-defined default risk saved two tokens. The zh form is three tokens cheaper on o200k. Wire is five tokens cheaper on cl100k. On the two-tokenizer minimax criterion, Wire uses 22 versus zh's 27. L0 is intentionally larger because it keeps the original bytes.

Local 25-run medians with Rust 1.100.1 and SWI-Prolog 9.2.9: Rust CLI version 1.344 ms, Prolog encode process 58.943 ms, wrapped encode 61.352 ms, decode 59.857 ms. Rust adds about 2.4 ms relative to this separate encoder baseline and rejects malformed envelopes before Prolog. Process startup is the dominant cost, so this is a CLI baseline rather than evidence for a high-throughput server.
