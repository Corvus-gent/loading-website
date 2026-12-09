# Diogenes v0

Smaller siblings: [Diogenes Nano](../diogenes-nano/) (107K parameters, 125 KB) and [Diogenes Zero](../diogenes-zero/) (no neural net, 6 KB).

Corvus' own language model, trained from scratch. No pretrained weights, no borrowed base model.

| | |
|---|---|
| Architecture | Llama-style decoder, 4 layers, hidden size 192, 6 heads |
| Parameters | 2.16 M |
| Tokenizer | Own SentencePiece BPE, 1,024 tokens, byte fallback |
| Context | 256 tokens |
| Training | 3,000 steps on 2 CPU cores, about 13 minutes, final loss 0.10 |
| Data | Public corvus.gent facts only: `lib/diogenes/knowledge.js`, the Diogenes lines and the loading tips |
| File | `diogenes-v0.gguf`, 4.3 MB, f16 |

## What it is

A tiny model that speaks as Diogenes, the guard at the corvus.gent curtain. It has learned the public facts by heart. It answers questions close to the ones it was trained on well, and drifts on anything new. Knowledge for open questions should come from retrieval (RAG) in `api/diogenes.js`, not from the weights.

## Run it

```
ollama create diogenes -f Modelfile
ollama run diogenes "What is Corvus?"
```

## Publish

`OLLAMA_USER=<name> ./publish.sh`

## Rebuild

`LLAMA_CPP=/path/to/llama.cpp ./build.sh`

Privacy: the training set is public facts only. Never add private notes, contacts or plans. A small model can repeat its training data word for word.
