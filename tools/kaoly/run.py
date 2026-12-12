"""Install the pinned private build tool and compile into a fresh output directory."""
import hashlib
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from urllib.request import urlopen


HERE = Path(__file__).resolve().parent
WHEEL = "kaoly-1.2.0-py3-none-any.whl"
SHA256 = "ddf3d54722ff24f0d0d7d72cee07551592b512d022b0ec166b0b72186eb7b41b"


def install():
    cache = HERE.parents[1] / "node_modules" / ".cache" / "kaoly"
    target = cache / SHA256
    if target.is_dir():
        return target
    local = os.environ.get("KAOLY_WHEEL")
    url = os.environ.get("KAOLY_WHEEL_URL", "")
    if local:
        blob = Path(local).read_bytes()
    elif url.startswith("https://"):
        try:
            with urlopen(url, timeout=30) as response:
                blob = response.read()
        except OSError:
            sys.exit("Unable to download the private Kaoly 1.2 wheel.")
    else:
        sys.exit("Set KAOLY_WHEEL to the local Kaoly 1.2 wheel or configure KAOLY_WHEEL_URL.")
    if hashlib.sha256(blob).hexdigest() != SHA256:
        sys.exit("Kaoly wheel SHA-256 mismatch.")
    cache.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=cache) as tmp:
        wheel = Path(tmp) / WHEEL
        wheel.write_bytes(blob)
        stage = Path(tmp) / "package"
        subprocess.run([sys.executable, "-m", "pip", "--disable-pip-version-check", "install",
                        "--quiet", "--no-deps", "--no-index", "--target", str(stage), str(wheel)],
                       stdout=sys.stderr, check=True)
        try:
            stage.rename(target)
        except OSError:
            if not target.is_dir():
                raise
    return target


def run(module, *args):
    source = HERE / (module + ".kao")
    with tempfile.TemporaryDirectory(prefix="merch-kaoly-") as tmp:
        generated = Path(tmp) / (module + ".py")
        compiler_env = dict(os.environ, PYTHONPATH=str(install()))
        sources = [source]
        if module in {"storefront", "library", "design_pages", "studio_pages"}:
            sources.insert(0, HERE / "asset_pack.kao")
        for path in sources:
            output = Path(tmp) / (path.stem + ".py")
            subprocess.run([sys.executable, "-m", "kaoly", "build", str(path), "-o", str(output)],
                           env=compiler_env, stdout=sys.stderr, check=True)
        subprocess.run([sys.executable, str(generated), *args], check=True)


if __name__ == "__main__":
    run(*sys.argv[1:])
