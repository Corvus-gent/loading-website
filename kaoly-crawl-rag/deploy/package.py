"""Package publication stages from the static site builder for timed serving."""
from __future__ import annotations

import argparse
import hashlib
import json
import mimetypes
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
# Use explicit offsets so publication is identical in any hosting region.
STAGES = [
    (None, "2026-12-13T23:59:59+01:00"),
    ("2026-12-14T09:00:00+01:00", "2026-12-14T09:00:00+01:00"),
    ("2026-12-14T19:00:00+01:00", "2026-12-14T19:00:00+01:00"),
]


def package(target: Path, evening: bool) -> None:
    if target.exists() and any(target.iterdir()):
        raise ValueError(f"Choose an empty output directory: {target}")
    target.mkdir(parents=True, exist_ok=True)
    (target / "api").mkdir()
    (target / "public").mkdir()
    # Tell Vercel where public build output lives. All timed files are private
    # function inputs; no draft HTML or undocumented blob path is a public file.
    (target / "public" / ".gitkeep").touch()
    blobs = target / "private" / "files"
    blobs.mkdir(parents=True)
    releases = []
    with tempfile.TemporaryDirectory() as temp:
        for index, (starts, as_of) in enumerate(STAGES if evening else STAGES[:2]):
            site = Path(temp) / str(index)
            subprocess.run(
                [sys.executable, str(ROOT / "site/build.py"),
                 "--output", str(site), "--as-of", as_of],
                check=True, cwd=ROOT,
            )
            urls = {}
            for file in sorted(site.rglob("*")):
                if not file.is_file() or file.name.startswith("."):
                    continue
                data = file.read_bytes()
                ident = hashlib.sha256(data).hexdigest()
                blob = blobs / ident
                if not blob.exists():
                    blob.write_bytes(data)
                url = "/" + file.relative_to(site).as_posix()
                mime = mimetypes.guess_type(file.name)[0] or "application/octet-stream"
                if mime.startswith("text/") or mime in {"application/xml","application/json"}:
                    mime += "; charset=utf-8"
                entry = {"id": ident, "type": mime, "size": len(data)}
                urls[url] = entry
                if url.endswith("/index.html"):
                    directory = url.removesuffix("index.html")
                    urls[directory] = entry
                    if directory != "/":
                        urls[directory[:-1]] = entry
            if "/" not in urls:
                raise RuntimeError("The site builder did not produce a home page")
            releases.append({"from": starts, "paths": urls})
    (target / "private/releases.json").write_text(json.dumps(releases,separators=(",",":"))+"\n")
    shutil.copyfile(ROOT / "deploy/serve.cjs", target / "api/serve.js")
    config = {
        "$schema": "https://openapi.vercel.sh/vercel.json",
        "framework": None, "outputDirectory": "public",
        "functions": {"api/serve.js": {"includeFiles": "private/**"}},
        "rewrites": [{"source": "/:rest*", "destination": "/api/serve?__kaoly_path=:rest*"}],
    }
    (target / "vercel.json").write_text(json.dumps(config, indent=2)+"\n")
    print(f"Packaged {len(releases)} release stages in {target}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--public-release", action="store_true",
                        help="Include the evening announcement after the public repository is verified.")
    args = parser.parse_args()
    package(args.output.resolve(), args.public_release)
