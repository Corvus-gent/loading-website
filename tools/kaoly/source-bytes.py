"""Count tracked, handwritten merch application and build sources at a Git revision."""
from pathlib import PurePosixPath as Path
from subprocess import check_output
import sys

SHARED = {"middleware.js", "api/_redis.js", "api/kaoly-ballot.js", "api/kaoly-merch.js"}
SITE = {"pack-kaoly-merch.mjs", "kaoly-storefront.mjs", "kaoly-asset-library.mjs"}
CHECKS = {"studio-check.mjs", "source-bytes.py"}
SOURCE = {".js", ".mjs", ".css", ".html", ".py", ".kao", ".json", ".tmpl"}


def source(path):
    if path.suffix not in SOURCE:
        return False
    if str(path) in SHARED or (str(path.parent) == "tools/site" and path.name in SITE):
        return True
    if path.is_relative_to("tools/kaoly"):
        return path.name not in CHECKS and not path.name.endswith("-smoke.mjs")
    if not path.is_relative_to("kaoly/merch"):
        return False
    if path.suffix == ".html":
        return str(path.parent) in {"kaoly/merch", "kaoly/merch/designs", "kaoly/merch/review/navy-stripe"} and path.name in {"index.html", "en.html"}
    return "immutable" not in path.parts


def measure(ref):
    sizes = {True: 0, False: 0}
    listing = check_output(["git", "ls-tree", "-rlz", ref])
    for entry in listing.split(b"\0"):
        if not entry:
            continue
        meta, filename = entry.split(b"\t", 1)
        path = Path(filename.decode())
        if source(path):
            sizes[path.suffix == ".kao"] += int(meta.split()[-1])
    total = sum(sizes.values())
    print(f"{ref}  {sizes[True]} / {total} bytes  ({100*sizes[True]/total:.2f}%)")


for revision in sys.argv[1:] or ["HEAD"]:
    measure(revision)
