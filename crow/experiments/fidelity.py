"""Execute the finite public status gate with Prolog and R."""

import argparse
from itertools import product
import json
import os
from pathlib import Path
import subprocess

HERE = Path(__file__).resolve().parent


def cases():
    seed = json.loads((HERE / 'status.json').read_text(encoding='utf-8'))
    combinations = product(('Whitney', 'Harrie'), ('Ubuntu', 'Debian'),
                           ('merged', 'pending'), ('green', 'red', 'pending'),
                           ('none', 'blocked', 'review'))
    for i, (project, platform, pr, ci, risk) in enumerate(combinations, 1):
        yield {
            **seed, 'task': i, 'project': project, 'platform': platform,
            'pr': pr, 'ci': ci, 'risk': risk, 'next_task': 100 + i,
            'next_project': 'Harrie' if project == 'Whitney' else 'Whitney',
        }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--crow', default=HERE.parent / 'target/release/crow', type=Path)
    parser.add_argument('--inject-regression', action='store_true',
                        help='Change the first decoded action, so the R gate must reject it')
    args = parser.parse_args()

    def cli(commands, data):
        return subprocess.check_output([args.crow, *commands], input=data, text=True)

    def decode(text, tier):
        return cli(['decode'], cli(['encode', '--fidelity', tier], text))

    def facts(text):
        return json.loads(cli(['facts'], text))

    observations = []
    for index, source in enumerate(cases()):
        text = json.dumps(source, indent=2) + '\n\n'
        expected = facts(text)
        looked_up = facts(decode(text, 'L1'))
        l2 = decode(text, 'L2')
        if args.inject_regression and index == 0:
            changed = json.loads(l2)
            changed['risk'] = 'blocked'
            l2 = json.dumps(changed)
        observations.append((
            decode(text, 'L0') == text, looked_up['facts'] == expected['facts'],
            facts(l2)['action'] == expected['action'],
        ))

    rows = 'L0\tL1\tL2\n' + ''.join('\t'.join(str(int(v)) for v in row) + '\n' for row in observations)
    result = subprocess.run([os.environ.get('RSCRIPT', 'Rscript'), HERE.parent / 'fidelity.R'],
                            input=rows, text=True, check=False)
    return result.returncode


if __name__ == '__main__':
    raise SystemExit(main())
