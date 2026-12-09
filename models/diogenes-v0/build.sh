#!/usr/bin/env bash
# Rebuild Diogenes v0 from scratch: dataset -> train (CPU, ~13 min on 2 cores) -> GGUF.
# Needs: pip install torch transformers sentencepiece gguf safetensors, and a llama.cpp checkout in $LLAMA_CPP.
set -euo pipefail
cd "$(dirname "$0")"
python3 data.py
python3 train.py 1024 3000
python3 "${LLAMA_CPP:?set LLAMA_CPP to a llama.cpp checkout}/convert_hf_to_gguf.py" hf --outfile diogenes-v0.gguf --outtype f16
python3 fix_tokens.py diogenes-v0.gguf
