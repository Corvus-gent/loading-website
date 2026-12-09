"""Diogenes v0: a tiny Llama-architecture model trained from scratch on public Corvus facts."""
import json, math, random, time, pathlib, sys
import sentencepiece as spm
import torch
from transformers import LlamaConfig, LlamaForCausalLM, LlamaTokenizer

ROOT = pathlib.Path(__file__).parent
import os
OUT = ROOT / os.environ.get('OUT', 'hf')
OUT.mkdir(exist_ok=True)
torch.manual_seed(0); random.seed(0)
torch.set_num_threads(2)

d = json.load(open(ROOT / os.environ.get('DATA', 'dataset.json')))
pairs, plain = d['pairs'], d['plain']
fmt = lambda q, a: f"<|user|>\n{q}\n<|assistant|>\n{a}"

# 1. tokenizer (SentencePiece BPE with byte fallback, so llama.cpp/Ollama read it natively)
corpus = ROOT / 'corpus.txt'
corpus.write_text('\n'.join([fmt(q, a) for q, a in pairs] + plain))
spm.SentencePieceTrainer.train(
    input=str(corpus), model_prefix=str(OUT / 'tokenizer'), model_type='bpe', vocab_size=int(sys.argv[1]) if len(sys.argv) > 1 else 1024,
    hard_vocab_limit=False, byte_fallback=True, character_coverage=1.0, normalization_rule_name='identity',
    remove_extra_whitespaces=False, split_digits=True, user_defined_symbols=['<|user|>', '<|assistant|>'],
    unk_id=0, bos_id=1, eos_id=2, pad_id=3, max_sentence_length=8192)
sp = spm.SentencePieceProcessor(model_file=str(OUT / 'tokenizer.model'))
V = sp.get_piece_size()

def enc(text, eos=True):
    return [1] + sp.encode(text) + ([2] if eos else [])

USER, ASSIST = sp.piece_to_id('<|user|>'), sp.piece_to_id('<|assistant|>')
# same ids llama.cpp/Ollama produce from the template: control token, then '\n...' with SentencePiece's space prefix
enc_pair = lambda q, a=None: [1, USER] + sp.encode('\n' + q + '\n') + [ASSIST] + (sp.encode('\n' + a) + [2] if a is not None else sp.encode('\n'))
seqs = [enc_pair(q, a) for q, a in pairs] * 3 + [enc(p) for p in plain]
CTX = 256
seqs = [c for s in seqs for c in ([s] if len(s) <= 128 or s[1] == USER else [s[i:i+128] for i in range(0, len(s), 96)])]
print('vocab', V, 'samples', len(seqs), 'max len', max(map(len, seqs)), flush=True)

# 2. model
H, I, NL, NH = (int(x) for x in os.environ.get('ARCH', '192,512,4,6').split(','))
cfg = LlamaConfig(vocab_size=V, hidden_size=H, intermediate_size=I, num_hidden_layers=NL, num_attention_heads=NH,
                  num_key_value_heads=NH, max_position_embeddings=CTX, rms_norm_eps=1e-5, rope_theta=10000.0,
                  bos_token_id=1, eos_token_id=2, pad_token_id=3, tie_word_embeddings=os.environ.get('TIE') == '1')
model = LlamaForCausalLM(cfg)
print('params', sum(p.numel() for p in model.parameters()), flush=True)

# 3. train
STEPS, BS, LR = int(sys.argv[2]) if len(sys.argv) > 2 else 2500, 24, 3e-3
opt = torch.optim.AdamW(model.parameters(), lr=LR, weight_decay=0.05, betas=(0.9, 0.95))
sched = lambda s: LR * min(1, s / 100) * (0.1 + 0.9 * 0.5 * (1 + math.cos(math.pi * s / STEPS)))
model.train(); t0 = time.time()
for step in range(STEPS):
    batch = random.sample(seqs, BS)
    L = max(map(len, batch))
    ids = torch.full((BS, L), 3); lab = torch.full((BS, L), -100)
    for i, s in enumerate(batch):
        ids[i, :len(s)] = torch.tensor(s); lab[i, :len(s)] = torch.tensor(s)
    for g in opt.param_groups: g['lr'] = sched(step)
    loss = model(input_ids=ids, attention_mask=(ids != 3).long(), labels=lab).loss
    opt.zero_grad(); loss.backward(); torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0); opt.step()
    if step % 100 == 0 or step == STEPS - 1:
        print(f'step {step} loss {loss.item():.3f} {time.time()-t0:.0f}s', flush=True)

# 4. save HF folder (config + weights + SentencePiece tokenizer) for convert_hf_to_gguf.py
model.eval(); model.save_pretrained(OUT, safe_serialization=True)
tok = LlamaTokenizer(vocab_file=str(OUT / 'tokenizer.model'), add_bos_token=True, add_eos_token=False, legacy=True)
tok.save_pretrained(OUT)

for q in ['What is Corvus?', 'Wie is Gabe?', 'How do I join?', 'Give me a fun fact.', 'I build robots.']:
    ids = torch.tensor([enc_pair(q)])
    out = model.generate(ids, max_new_tokens=200, do_sample=False, eos_token_id=2, pad_token_id=3)
    print('Q:', q, '\nA:', sp.decode(out[0, ids.shape[1]:].tolist()), '\n', flush=True)
