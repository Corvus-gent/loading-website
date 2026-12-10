# Diogenes Zero

No neural network at all. A deterministic automaton: the read head moves right over the question one character per step, then halts in an answer state. Technically a Turing machine whose head only moves right, which makes it a finite automaton (Aho–Corasick).

Only keywords and answers ship. `zero.mjs` rebuilds the machine when it loads.

| Pack | Keywords | Machine states | Size (gzip) |
|---|---|---|---|
| `zero-en.json` | 113 | 569 | 3.3 KB |
| `zero-nl.json` | 99 | 543 | 2.7 KB |
| `zero-crow.json` | 51 | 100 | 1.6 KB |

It reads characters, not words, so every script works: Latin, CJK (no spaces needed), Arabic. Input is folded first (lowercase, accents stripped, full-width forms like `？` normalised), so `问 盖？` and `问 盖?` are the same question.

```
node zero.mjs nl "Wat is Corvus?"
node zero.mjs crow "问 鸦?"
```

Rebuild the packs: `python3 zero_lang.py en nl crow` (reads `../diogenes-v0/lang/*.json`).

It is not a language model: it only returns answers it holds. Use it as the instant first layer, and let Nano take the rest.
