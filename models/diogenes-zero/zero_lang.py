"""Diogenes Zero, one pack per language: only keywords + answers ship.
The automaton (the 'Turing machine' table) is rebuilt at load time by zero.mjs."""
import json, sys, pathlib, gzip, unicodedata

def fold(k):
    k = unicodedata.normalize('NFKD', k.lower())
    return unicodedata.normalize('NFKC', ''.join(c for c in k if not unicodedata.combining(c)))

ROOT = pathlib.Path(__file__).parent
for lang in sys.argv[1:]:
    L = json.load(open(ROOT.parent / 'diogenes-v0' / 'lang' / f'{lang}.json'))
    ids = [i for i, it in L['intents'].items() if it['k']]
    pack = {
        'lang': lang,
        'keys': [[n, fold(k)] for n, i in enumerate(ids) for k in L['intents'][i]['k']],
        'answers': [L['intents'][i]['a'] for i in ids],
        'fact': ids.index('fact'),
        'fact_prefix': L['fact_prefix'],
        'tips': L['tips'],
        'default': L['default'],
    }
    raw = json.dumps(pack, ensure_ascii=False, separators=(',', ':')).encode()
    out = ROOT / f'zero-{lang}.json'
    out.write_bytes(raw)
    print(f'{lang}: {len(pack["keys"])} keywords, {len(raw)} bytes, {len(gzip.compress(raw, 9))} gzipped')
