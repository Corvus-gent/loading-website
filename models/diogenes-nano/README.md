# Diogenes Nano

Corvus' own language models, trained from scratch, one per language. No pretrained weights, no borrowed base model. Each language gets its own tokenizer, so each model stays tiny.

| Tag | Language | Parameters | File (Q8_0) | Tokenizer | Final loss |
|---|---|---|---|---|---|
| `en` | English | 106,816 | 125 KB | own BPE, 384 tokens | 0.06 |
| `nl` | Nederlands | 106,816 | 125 KB | own BPE, 384 tokens | 0.06 |
| `crow` | Crow code | 131,392 | 159 KB | own BPE, 768 tokens | 0.14 |

Architecture for all: Llama-style decoder, 2 layers, hidden size 64, 4 heads, tied embeddings, 256-token context. 8,000 training steps each on 2 CPU cores, 4 to 11 minutes per language.

For scale: Karpathy's smallest llama2.c demo model has 260K parameters.

**Crow code** is Corvus' compact agent language (see `/crow-code/`). Diogenes answers in its fields (知 known, 想 idea, 议 plan, 问 question, 疑 risk, 码 task) with a small codebook (鸦 Corvus, 盖 Gabe, 灯 Diogenes, 军 the Legion, 征 quest, 中 middenstrook…), defined in `../diogenes-v0/lang/crow.json`. Its answers are the shortest of the three: at most 93 tokens against 221 for English.

Trained on public corvus.gent facts only, with the exact token layout llama.cpp and Ollama produce from the chat template. Questions close to the training set get exact answers; questions it never saw can drift. Diogenes Zero handles those as the first layer.

## Run

```
ollama create diogenes-nano:crow -f Modelfile.crow
ollama run diogenes-nano:crow "问 鸦?"
```

## Publish

- English only, as Diogenes Flyweight v0: `OLLAMA_USER=<name> ./publish-flyweight.sh`
- All languages as tags: `OLLAMA_USER=<name> ./publish.sh`

## Rebuild

`cd ../diogenes-v0 && ./run_langs.sh` (needs llama.cpp built at the path in the script).
