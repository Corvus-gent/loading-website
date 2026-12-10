"""Measure static prefix sizes and replay a labeled synthetic cache trace."""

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

    def cli(*command, data=None):
        output = subprocess.check_output(
            [args.crow, *command], input=json.dumps(data) if data is not None else None, text=True,
        )
        return json.loads(output)

    counts = {}
    for model in ('sonnet', 'opus', 'haiku'):
        for receiver in ('cx', 'cl', 'gk', 'dn'):
            artifact = cli('prefix', model, receiver)
            measurements = token_counts(encoders, artifact['prefix'])
            if min(measurements.values()) < artifact['target_minimum_tokens']:
                raise ValueError(f'Prefix is below the local proxy target: {model}/{receiver}')
            counts[f'{model}/{receiver}'] = measurements

    prefix = cli('prefix', 'sonnet', 'cx')
    trace = [('cold', 0, 1100), ('version_change', 0, 1100)]
    trace += [('warm', 1100, 0)] * 99 + [('warm', 0, 1100)]
    results = [
        cli('cache-log', 'sonnet', 'cx', phase, data={
            'prefix_sha256': prefix['prefix_sha256'],
            'usage': {'cache_read_input_tokens': read, 'cache_creation_input_tokens': write},
        })
        for phase, read, write in trace
    ]
    warm = [row for row in results if row['phase'] == 'warm']
    print(json.dumps({
        'evidence': 'synthetic replay only, no provider calls',
        'prefix_proxy_tokens': counts,
        'warm_calls': len(warm),
        'warm_hits': sum(row['result'] == 'hit' for row in warm),
        'alerts': sum(row['alert'] for row in results),
        'read_tokens': sum(row['cache_read'] for row in results),
        'write_tokens': sum(row['cache_write'] for row in results),
    }, indent=2))


if __name__ == '__main__':
    main()
