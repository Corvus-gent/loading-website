"""Marks <|user|> and <|assistant|> as control tokens in the GGUF, so llama.cpp and Ollama read them as one token each."""
import sys
from gguf import GGUFReader
r = GGUFReader(sys.argv[1] if len(sys.argv) > 1 else 'diogenes-v0.gguf', 'r+')
toks, tt = r.fields['tokenizer.ggml.tokens'], r.fields['tokenizer.ggml.token_type']
for i in range(len(tt.data)):
    if bytes(toks.parts[toks.data[i]]).decode() in ('<|user|>', '<|assistant|>'):
        tt.parts[tt.data[i]][0] = 3
print('control tokens set')
