"""Measure cold processes and the overhead of the Rust wrapper on the same input."""

import argparse
import os
from pathlib import Path
import statistics
import subprocess
from time import perf_counter_ns

CROW = Path(__file__).resolve().parents[1]


def measure(command, data, repeats):
    times = []
    for _ in range(repeats):
        start = perf_counter_ns()
        subprocess.run(command, input=data, stdout=subprocess.DEVNULL, check=True)
        times.append((perf_counter_ns() - start) / 1e6)
    return statistics.median(times)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--crow', default=CROW / 'target/release/crow', type=Path)
    parser.add_argument('--repeats', default=25, type=int)
    args = parser.parse_args()
    source = (CROW / 'experiments/status.json').read_bytes()
    wire = subprocess.check_output([args.crow, 'encode'], input=source)
    engine = os.getenv('SWIPL', 'swipl')
    prolog = [engine, '-q', '-f', 'none', '-s', CROW / 'codebook.pl', '-g', 'main', '-t', 'halt', '--', 'encode']
    samples = {
        'Rust CLI only (version)': ([args.crow, 'version'], b''),
        'Prolog process and encode': (prolog, source),
        'Rust + Prolog encode': ([args.crow, 'encode'], source),
        'Rust + Prolog decode': ([args.crow, 'decode'], wire),
    }
    for label, (command, data) in samples.items():
        print(f'{label}: {measure(command, data, args.repeats):.3f} ms median')


if __name__ == '__main__':
    main()
