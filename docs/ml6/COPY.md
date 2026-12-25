# /6/ml — final copy (source of truth)

Write these exactly. "Gent" and "F. Gabriel Van Langenhove A." are spelled exactly like this, everywhere.
Do not invent results. Empty numbers show "—" and the word `next`.

## Intro
I want to learn by doing AI research. I built my AI army. Next I train and release my own small language model.

## Board line
One GPU. One change at a time. Headline number: bits per byte (lower is better).

## The ten cubes (one sentence each)
1. **Data** — Deduplicate the corpus, then compare held-out bits per byte at equal token counts.
2. **Tokens** — Byte-level BPE against unigram on English and code, measured in bits per byte, with tokens per byte as the second number.
3. **Transformer** — Build the decoder block, then swap positional encoding, normalization or activation, one at a time.
4. **Attention** — Standard against grouped-query attention, measured in peak memory and step time.
5. **Context** — Stretch the context length and watch long-range retrieval and cache memory.
6. **Training** — Trade model size against training tokens at matched FLOPs, logging GPU-hours, bits per byte and throughput.
7. **Alignment** — Base against instruction-tuned checkpoints on task quality, format following and refusals.
8. **Inference** — Quantization and batching, measured in quality, memory and time to first token.
9. **Eval & release** — Freeze a held-out set, then release reproducible checkpoints with settings, costs and limitations.
10. **Crow code** — Can my own compression format, used as a tokenizer, beat BPE on bits per byte?

## Diogenes (own block under the board)
**Diogenes** — the voice of Corvus. Today a prompted model behind the curtain on corvus.gent. Next: my own small model speaks as Diogenes.
Link: the existing Diogenes chat on corvus.gent (find the route in `api/diogenes.js` / `js/terminal.js`). Persona source: `gabe-maxxing/corvus-noctis/diogenes/DIOGENES.md`.

## Release banner
**Coming soon:** Gent-1 on Hugging Face and Ollama.
(No links until the model exists. Show the two logos/names greyed out with "coming soon".)

## Private (behind the Lab 6 gate, never public)
- **Gent-1 demo** — my small model running in your browser.
- **Speedrun** — fixed target, fewest GPU-minutes. Leaderboard of my own runs.

## Profile
F. Gabriel Van Langenhove A. — Forward Deployed Engineer in Gent. Founder of Corvus.
