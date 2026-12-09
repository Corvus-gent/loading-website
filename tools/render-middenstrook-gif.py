"""Paint the shared ANSI frames into a fixed-cell, indexed Pillow canvas."""
import hashlib
from contextlib import suppress
from http.client import HTTPException, HTTPSConnection
import json
import platform
import shutil
import tempfile
from time import perf_counter
import os
import re
import struct
import subprocess
import sys
import unicodedata
from io import BytesIO
from pathlib import Path
from threading import Thread

from PIL import __version__ as pillow_version, features, Image, ImageDraw, ImageFont, ImageSequence

from middenstrook_gif_codec import encode_frames, encode_gif, python_lzw

CELL_W, CELL_H = 6, 11
MARGIN, SCANLINE_PERIOD = 8, 3
COLORS = [
    "#05070b", "#626888", "#ff466d", "#8dff8d", "#ffe587",
    "#6989ff", "#ff69e8", "#68f8ff", "#efffff",
]
RGB = [tuple(bytes.fromhex(color[1:])) for color in COLORS]
PALETTE = [channel for rgb in RGB + [tuple(round(c * .76) for c in RGB[0])]
           for channel in rgb]
MONO = ImageFont.truetype(os.getenv("MIDDENSTROOK_MONO_FONT", "DejaVuSansMono.ttf"), 10)
CJK = ImageFont.truetype(os.getenv("MIDDENSTROOK_CJK_FONT", "NotoSansCJK-Regular.ttc"), 10)


def draw_frame(frame, columns, rows, glyphs):
    size = (columns * CELL_W + MARGIN * 2, rows * CELL_H + MARGIN * 2)
    image = Image.new("P", size, 0)
    image.putpalette(PALETTE)
    draw = ImageDraw.Draw(image)
    for y in range(1, size[1], SCANLINE_PERIOD):
        draw.line((0, y, size[0] - 1, y), fill=len(RGB))
    for row, line in enumerate(frame.splitlines()):
        x = MARGIN
        y = MARGIN + row * CELL_H
        color = 3
        for index, part in enumerate(re.split(r"\x1b\[([0-9]+)m", line)):
            if index % 2:
                code = int(part)
                color = 3 if code == 0 else code - 89
                continue
            for char in part:
                wide = unicodedata.east_asian_width(char) in {"W", "F"}
                advance = CELL_W * (2 if wide else 1)
                if char != " ":
                    if char not in glyphs:
                        mask = Image.new("1", (advance, CELL_H))
                        font = CJK if wide else MONO
                        ImageDraw.Draw(mask).text((advance // 2, 9), char, font=font, anchor="ms", fill=1)
                        glyphs[char] = [(gx, gy) for gy in range(CELL_H) for gx in range(advance)
                                        if mask.getpixel((gx, gy))]
                    for gx, gy in glyphs[char]:
                        image.putpixel((x + gx, y + gy), color)
                x += advance
        if x != MARGIN + columns * CELL_W:
            raise ValueError(f"Row {row + 1} has incorrect terminal width")
    return image


def atomic_write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as temp:
        temp.write(data)
    try:
        os.replace(temp.name, path)
    finally:
        Path(temp.name).unlink(missing_ok=True)


def write_still(output_path, gif):
    still = BytesIO()
    with Image.open(BytesIO(gif)) as first_frame:
        first_frame.save(still, format="PNG", optimize=True)
    still_path = output_path.with_name(output_path.stem + "-still.png")
    data = still.getvalue()
    if not still_path.is_file() or still_path.read_bytes() != data:
        atomic_write(still_path, data)


def rust_worker(cache_dir, key, manifest, metrics):
    name = "middenstrook-lzw.exe" if os.name == "nt" else "middenstrook-lzw"
    worker = cache_dir / "workers" / key / name
    if worker.is_file():
        metrics["worker_cache"] = "hit"
        return worker
    cargo = shutil.which("cargo")
    if not cargo:
        metrics["worker_cache"] = "unavailable"
        metrics["fallback"] = "cargo_missing"
        return None

    metrics["worker_cache"] = "miss"
    started = perf_counter()
    worker.parent.mkdir(parents=True, exist_ok=True)
    try:
        with tempfile.TemporaryDirectory(dir=worker.parent) as stage:
            subprocess.run(
                [cargo, "build", "--quiet", "--release", "--locked", "--offline",
                 "--manifest-path", str(manifest), "--target-dir", stage],
                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True, timeout=2,
            )
            # Publish the executable in one rename so concurrent readers see a complete file.
            os.replace(Path(stage) / "release" / name, worker)
    finally:
        metrics["worker_build_ms"] = round((perf_counter() - started) * 1000)
    return worker


def report_build(metrics, started, data):
    metrics.update(total_ms=round((perf_counter() - started) * 1000), bytes=len(data))
    project_key = os.getenv("MIDDENSTROOK_POSTHOG_PROJECT_KEY")
    if not project_key:
        return
    payload = json.dumps({
        "api_key": project_key,
        "event": "middenstrook_gif_build",
        "distinct_id": "corvus-middenstrook-build",
        "properties": {**metrics, "$process_person_profile": False, "$geoip_disable": True},
    })

    def send():
        connection = HTTPSConnection("eu.i.posthog.com", timeout=0.35)
        try:
            connection.request("POST", "/capture/", payload, {"Content-Type": "application/json"})
            connection.getresponse().close()
        except (OSError, HTTPException):
            pass
        finally:
            connection.close()

    # Analytics has a hard wait budget even when DNS or the collector stalls.
    sender = Thread(target=send, daemon=True)
    sender.start()
    sender.join(0.35)


def main():
    started = perf_counter()
    metrics = {"gif_cache": "miss", "worker_cache": "skipped"}
    raw = sys.stdin.buffer.read()
    output_path = Path(sys.argv[1])
    tool_dir = Path(__file__).parent
    crate = tool_dir / "middenstrook-lzw"
    worker_key = hashlib.sha256(repr((platform.system(), platform.machine(), platform.libc_ver())).encode())
    for path in (crate / "src/main.rs", crate / "Cargo.toml", crate / "Cargo.lock"):
        worker_key.update(hashlib.sha256(path.read_bytes()).digest())

    key = hashlib.sha256(raw)
    for path in (Path(__file__), tool_dir / "middenstrook_gif_codec.py",
                 Path(MONO.path), Path(CJK.path)):
        key.update(hashlib.sha256(path.read_bytes()).digest())
    key.update(worker_key.digest())
    key.update(repr((pillow_version, features.version("freetype2"), platform.platform(),
                     sys.version)).encode())
    cache_dir = tool_dir.parent / ".runtime/middenstrook"
    entry = cache_dir / key.hexdigest()
    if entry.is_file():
        blob = entry.read_bytes()
        digest, data = blob[:32], blob[32:]
        if hashlib.sha256(data).digest() == digest:
            if not output_path.is_file() or output_path.read_bytes() != data:
                atomic_write(output_path, data)
            write_still(output_path, data)
            print(f"GIF cache hit: {len(data):,} bytes")
            metrics["gif_cache"] = "hit"
            report_build(metrics, started, data)
            return
        metrics["gif_cache"] = "corrupt"
    source = json.loads(raw)
    glyphs = {}
    # Sample the road at 4 fps, increasing to 8 fps during the leftward slide.
    # Read the HUD cue so storyboard timing can move without retuning the encoder.
    ticks = []
    tick = 0
    while tick < len(source["frames"]):
        ticks.append(tick)
        if "BLINKER: ON" in source["frames"][tick]:
            tick += 1 if tick % 3 == 0 else 2
        else:
            tick += 3
    if ticks[-1] != len(source["frames"]) - 1:
        ticks.append(len(source["frames"]) - 1)
    images = [draw_frame(source["frames"][tick], source["columns"], source["rows"], glyphs)
              for tick in ticks]
    milliseconds = [round(tick * 100 / source["fps"]) * 10
                    for tick in ticks + [len(source["frames"])]]
    durations = [end - start for start, end in zip(milliseconds, milliseconds[1:])]
    output = BytesIO()
    pillow_start = perf_counter()
    images[0].save(output, format="GIF", save_all=True, append_images=images[1:],
                   duration=durations, loop=0, optimize=True)
    baseline = output.getvalue()
    pillow_elapsed = perf_counter() - pillow_start
    settings = dict(palette=PALETTE, cell=(CELL_W, CELL_H), scanline_period=SCANLINE_PERIOD, margin=MARGIN)
    # Select by encoded size first, then elapsed time for equivalent results.
    candidates = []
    def measure(name, encode):
        start = perf_counter()
        data = encode()
        elapsed = perf_counter() - start
        candidates.append((len(data), elapsed, name, data))
        print(f"{name}: {len(data):,} bytes in {elapsed:.3f}s")

    # Both LZW implementations emit the same bytes. Only run Python as a fallback.
    worker = None
    try:
        worker = rust_worker(cache_dir, worker_key.hexdigest(), crate / "Cargo.toml", metrics)
        if worker:
            rust_started = perf_counter()
            try:
                measure("Rust LZW", lambda: encode_gif(images, durations, executable=worker, **settings))
            finally:
                metrics["worker_ms"] = round((perf_counter() - rust_started) * 1000)
    except (OSError, EOFError, struct.error, subprocess.SubprocessError) as error:
        metrics["fallback"] = "timeout" if isinstance(error, (TimeoutError, subprocess.TimeoutExpired)) else "worker_error"
        if worker:
            with suppress(OSError):
                worker.unlink(missing_ok=True)
        print(f"Rust worker unavailable ({metrics['fallback']})", file=sys.stderr)
    if not candidates:
        measure("Python LZW", lambda: encode_frames(images, durations, **settings, lzw=python_lzw))
    candidates.append((len(baseline), pillow_elapsed, "Pillow", baseline))
    _, _, winner, data = min(candidates)
    print(f"Selected {winner}")

    # Decode the chosen bytes and compare every timed source frame, including holds.
    source_index = 0
    with Image.open(BytesIO(data)) as decoded:
        assert decoded.info["loop"] == 0
        for frame in ImageSequence.Iterator(decoded):
            remaining = frame.info["duration"]
            pixels = frame.convert("RGB").tobytes()
            while remaining > 0:
                if pixels != images[source_index].convert("RGB").tobytes():
                    raise ValueError(f"GIF changed the source image at frame {source_index}")
                remaining -= durations[source_index]
                source_index += 1
            if remaining != 0:
                raise ValueError("GIF frame timing differs from the source")
    if source_index != len(durations):
        raise ValueError("GIF omits source frames")
    if len(data) > 35_898:
        raise ValueError(f"GIF exceeds 40% of the previous 89,745-byte GIF ({len(data)} bytes)")
    atomic_write(output_path, data)
    write_still(output_path, data)
    atomic_write(entry, hashlib.sha256(data).digest() + data)
    print(f"middenstrook.gif: {len(data):,} bytes")
    metrics["encoder"] = winner
    report_build(metrics, started, data)


if __name__ == "__main__":
    main()
