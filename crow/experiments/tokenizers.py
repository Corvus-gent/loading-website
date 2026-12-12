"""Load the immutable paper benchmark without changing its inputs or encoders."""

from contextlib import redirect_stdout
from hashlib import sha256
from io import StringIO
from pathlib import Path
import runpy

import tiktoken

PAPER_COMMIT = '255310b7c891cf15ab7ebef8e43492f5933ba157'
SCRIPT_SHA256 = '18c99351b71bfca1f8cffc749762b614398f39ed17e1a39639804f05cff390ff'


def load_paper(path):
    if tiktoken.__version__ != '0.14.0':
        raise ValueError('Install tiktoken==0.14.0 from the paper')
    if sha256(Path(path).read_bytes()).hexdigest() != SCRIPT_SHA256:
        raise ValueError('Use the unmodified tokbench.py at ' + PAPER_COMMIT)
    with redirect_stdout(StringIO()):
        result = runpy.run_path(path)
    return result['S'], result['enc']


def token_counts(encoders, value):
    return {name: len(encoding.encode(value)) for name, encoding in encoders.items()}
