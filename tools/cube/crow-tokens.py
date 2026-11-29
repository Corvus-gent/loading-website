"""Generate public/crow-code/tokens.json from the paper's pinned council/tokbench.py.

Use CPython 3.12, zlib 1.3.1 and tiktoken==0.14.0:
python tools/cube/crow-tokens.py /path/to/council/tokbench.py
Source: gabe-maxxing/gabe-maxxing@255310b7c891cf15ab7ebef8e43492f5933ba157
"""
import argparse
import hashlib
import json
import runpy
from pathlib import Path
from unittest.mock import patch

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("tokbench", type=Path)
args = parser.parse_args()
if hashlib.sha256(args.tokbench.read_bytes()).hexdigest() != "18c99351b71bfca1f8cffc749762b614398f39ed17e1a39639804f05cff390ff":
    parser.error("Supply the pinned tokbench.py used by the paper.")

# Preserve the literal gzip header from the published measurement.
with patch("time.time", return_value=1795913413):
    bench = runpy.run_path(str(args.tokbench))
rows = []
for name, text in bench["S"].items():
    row = {"name": name, "text": text}
    for model, encoder in bench["enc"].items():
        ids = encoder.encode(text)
        pieces = [encoder.decode_single_token_bytes(i) for i in ids]
        assert b"".join(pieces) == text.encode("utf-8")
        row[model] = [[i, len(piece)] for i, piece in zip(ids, pieces)]
    rows.append(row)
path = Path(__file__).resolve().parents[2] / "public/crow-code/tokens.json"
path.write_text(json.dumps(rows, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
