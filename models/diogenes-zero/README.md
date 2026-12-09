# Diogenes Zero

No neural network at all. A deterministic automaton: the read head moves right over the question one character per step, then halts in an answer state. Technically a Turing machine whose head only moves right, which makes it a finite automaton (Aho–Corasick).

| | |
|---|---|
| States | 569 |
| Machine + all answers | 16 KB JSON, 6 KB gzipped |
| Runtime | `zero.mjs`, ~30 lines, no dependencies |
| Steps per answer | one per character of the question |

Runs anywhere JavaScript runs: browser, edge function, curl endpoint. Port the table to C and it fits on a microcontroller.

```
node zero.mjs "Wat is Corvus?"
```

Rebuild: `python3 zero.py` (reads the questions and answers from `../diogenes-v0/data.py`).

It is not a language model: it can only return answers it holds. Use it as the instant first layer, and let Nano or v0 (plus RAG) take the rest.
