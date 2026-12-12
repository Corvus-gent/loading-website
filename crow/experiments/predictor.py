"""Compare the C predictor against order zero on held-out public wires."""

import argparse
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

from fidelity import cases

HERE = Path(__file__).resolve().parent


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--crow', default=HERE.parent / 'target/release/crow', type=Path)
    parser.add_argument('--cc', default='cc')
    args = parser.parse_args()
    with TemporaryDirectory() as temp_dir:
        root = Path(temp_dir)
        program = root / 'ppm'
        subprocess.run([args.cc, '-O3', '-std=c11', '-Wall', '-Wextra', '-Werror',
                        HERE / 'ppm.c', '-lm', '-o', program], check=True)
        for size in (0, 65537):
            invalid = root / 'invalid'
            invalid.write_bytes(b' ' * size)
            result = subprocess.run([program, invalid, invalid], capture_output=True)
            assert result.returncode == 2

        train, test = [], []
        for i, status in enumerate(cases()):
            wire = subprocess.check_output([args.crow, 'encode'], input=json.dumps(status), text=True)
            corpus = test if i % 4 == 0 else train
            corpus.append(wire)
        train_path, test_path = root / 'train', root / 'test'
        for variant in ('body', 'full'):
            for path, corpus in zip((train_path, test_path), (train, test)):
                values = [value.partition('\n')[2] if variant == 'body' else value for value in corpus]
                path.write_bytes(''.join(values).encode('ascii'))
            print(f'{variant}: {train_path.stat().st_size} train bytes, {test_path.stat().st_size} held-out bytes', flush=True)
            result = subprocess.check_output([program, train_path, test_path], text=True)
            size, _, baseline, predictor = result.splitlines()
            assert int(size.split('\t')[1]) <= 6144
            assert baseline.startswith('0\t') and predictor.startswith('3\t')
            assert 0 < float(predictor.split('\t')[1]) < float(baseline.split('\t')[1])
            print(result, end='')


if __name__ == '__main__':
    main()
