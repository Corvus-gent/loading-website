"""Measure the paper's exact examples beside lossless and semantic Crow Wire."""

import argparse
import json
from pathlib import Path
import subprocess

from tokenizers import load_paper, token_counts

HERE = Path(__file__).resolve().parent


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('tokbench', help='Unmodified pinned tokbench.py from the Crow code paper')
    parser.add_argument('--crow', default=HERE.parent / 'target/release/crow', type=Path)
    args = parser.parse_args()
    samples, encoders = load_paper(args.tokbench)
    source = (HERE / 'status.json').read_text(encoding='utf-8')
    record = json.dumps(json.loads(source), ensure_ascii=False, separators=(',', ':'))
    toon = subprocess.check_output(['node', HERE / 'toon.mjs'], input=record, text=True)
    wire = subprocess.check_output([args.crow, 'encode'], input=record, text=True)
    lossless = subprocess.check_output([args.crow, 'encode', '--fidelity', 'L0'], input=record, text=True)
    assert json.loads(subprocess.check_output([args.crow, 'decode'], input=wire, text=True)) == json.loads(source)
    assert subprocess.check_output([args.crow, 'decode'], input=lossless, text=True) == record
    rows = {name: samples[name] for name in ('English', 'English terse', 'Crow code (zh)')}
    rows.update({'TOON': toon, 'JSON': record, 'Crow Wire L1': wire,
                 'Crow Wire L1 body only': wire.partition('\n')[2], 'Crow Wire L0': lossless})
    print(json.dumps({name: token_counts(encoders, value) for name, value in rows.items()}, indent=2))


if __name__ == '__main__':
    main()
