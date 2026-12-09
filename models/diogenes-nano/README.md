# Diogenes Nano

The smallest Diogenes: an own language model trained from scratch, small enough to fit in a single email attachment many times over.

| | Nano | v0 |
|---|---|---|
| Parameters | 106,816 | 2,164,416 |
| File | 125 KB (8-bit, Q8_0) | 4.3 MB (f16) |
| Layers / hidden size | 2 / 64 | 4 / 192 |
| Tokenizer | own SentencePiece BPE, 384 tokens | own SentencePiece BPE, 1,024 tokens |
| Training | 8,000 steps, 2 CPU cores, ~10 min, loss 0.05 | 3,000 steps, ~13 min, loss 0.10 |

For scale: Karpathy's smallest llama2.c demo model has 260K parameters. Nano has 107K.

Trained on public corvus.gent facts only, with the exact token layout llama.cpp and Ollama produce from the chat template, so it answers the same in Ollama as in training.

## Run it

```
ollama create diogenes-nano -f Modelfile
ollama run diogenes-nano "What are the ranks?"
```

## Rebuild

```
cd ../diogenes-v0
OUT=nano ARCH=64,128,2,4 TIE=1 python3 train.py 384 8000
python3 "$LLAMA_CPP/convert_hf_to_gguf.py" nano --outfile nano-f16.gguf --outtype f16
python3 fix_tokens.py nano-f16.gguf
"$LLAMA_CPP/build/bin/llama-quantize" nano-f16.gguf ../diogenes-nano/diogenes-nano.gguf Q8_0
```
