#!/usr/bin/env bash
# Train, convert, quantize and test one Nano per language, one after the other.
cd "$(dirname "$0")"
B=/home/claude/llamacpp/build/bin
for spec in ${LANGS:-en:384 nl:384 crow:768}; do
  l=${spec%%:*}; v=${spec##*:}
  echo "=== $l start $(date +%T)"
  DATA=dataset_$l.json OUT=nano_$l ARCH=64,128,2,4 TIE=1 python3 train.py $v 8000 > train_$l.log 2>&1 || { echo "train failed $l"; continue; }
  grep -E "^(vocab|params|step 7999)" train_$l.log
  python3 /home/claude/llamacpp/convert_hf_to_gguf.py nano_$l --outfile nano_$l-f16.gguf --outtype f16 > /dev/null 2>&1 && python3 fix_tokens.py nano_$l-f16.gguf && LD_LIBRARY_PATH=$B $B/llama-quantize nano_$l-f16.gguf diogenes-nano-$l.gguf Q8_0 > /dev/null 2>&1
  ls -la diogenes-nano-$l.gguf
  echo "=== $l done $(date +%T)"
done
echo ALL_DONE
