"""Compare complete frames against references, deltas and templates."""

import argparse
import json
from pathlib import Path
import subprocess

from tokenizers import load_paper, token_counts

HERE = Path(__file__).resolve().parent


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('tokbench')
    parser.add_argument('--crow', default=HERE.parent / 'target/release/crow', type=Path)
    args = parser.parse_args()
    _, encoders = load_paper(args.tokbench)
    status = json.loads((HERE / 'status.json').read_text(encoding='utf-8'))

    def cli(command, data):
        return subprocess.check_output([args.crow, command], input=json.dumps(data), text=True)

    base = cli('encode', status)
    template = cli('template', status)
    assert json.loads(subprocess.check_output([args.crow, 'decode'], input=template, text=True)) == status
    cases = {
        'unchanged': status,
        'CI changes': {**status, 'ci': 'red'},
        'all row groups change': {
            **status, 'task': 8, 'ci': 'red', 'next_task': 7, 'risk': 'review',
        },
    }
    rows = {'template': token_counts(encoders, template)}
    for label, updated in cases.items():
        delta = cli('delta', {'id': 41, 'base': base, 'status': updated})
        assert json.loads(cli('resolve', {'id': 41, 'base': base, 'wire': delta})) == updated
        rows[label] = {'full': token_counts(encoders, cli('encode', updated)),
                       'delta': token_counts(encoders, delta)}
    print(json.dumps(rows, indent=2))


if __name__ == '__main__':
    main()
