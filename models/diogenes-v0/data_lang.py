"""Builds dataset_<lang>.json (pairs + plain text) from lang/<lang>.json. Public facts only."""
import json, random, sys, pathlib
ROOT = pathlib.Path(__file__).parent
lang = sys.argv[1]
L = json.load(open(ROOT / 'lang' / f'{lang}.json'))
pairs = []
for iid, it in L['intents'].items():
    for q in it['q']:
        if it['a'] is None:
            pairs += [(q, L['fact_prefix'] + t) for t in L['tips']]
        else:
            pairs.append((q, it['a']))
random.Random(0).shuffle(pairs)
plain = L['tips'] + [it['a'] for it in L['intents'].values() if it['a']]
json.dump({'pairs': pairs, 'plain': plain}, open(ROOT / f'dataset_{lang}.json', 'w'), ensure_ascii=False, indent=1)
print(lang, len(pairs), 'pairs')
