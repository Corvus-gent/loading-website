"""Repack the first frames after replacing role GIFs. Run with Python and Pillow."""
from base64 import b64encode
from io import BytesIO
from pathlib import Path
import json
from PIL import Image

ROOT = Path(__file__).resolve().parents[2] / "kaoly/invite"
NAMES = ["organiser", "gtm", "approved"]
images = {name: Image.open(ROOT / (name + ".gif")).convert("RGB") for name in NAMES}
for name, image in images.items():
    assert image.size == (480, 600)
    image.resize((240, 300), Image.Resampling.LANCZOS).quantize(colors=48, dither=Image.Dither.NONE).convert("RGB").save(
        ROOT / (name + "-first.webp"), lossless=True, method=6)

def pack(size):
    ids, tiles, maps = {}, [], {}
    for name, image in images.items():
        indices = bytearray()
        for y in range(0, image.height, size):
            for x in range(0, image.width, size):
                tile = image.crop((x, y, x + size, y + size))
                key = tile.tobytes()
                if key not in ids:
                    ids[key] = len(tiles)
                    tiles.append(tile)
                indices.extend(ids[key].to_bytes(2, "little"))
        maps[name] = b64encode(indices).decode("ascii")
    cols = min(32, len(tiles))
    atlas = Image.new("RGB", (cols * size, ((len(tiles) + cols - 1) // cols) * size))
    for i, tile in enumerate(tiles):
        atlas.paste(tile, ((i % cols) * size, (i // cols) * size))
    output = BytesIO()
    atlas.save(output, format="WEBP", lossless=True, method=6)
    module = f"export const size={size}, columns={cols};\nexport const maps=" + json.dumps(maps, separators=(",", ":")) + ";\n"
    return output.getvalue(), module, atlas.width * atlas.height * 4

# Minimize packaged bytes among tile sizes that also beat three decoded originals.
options = [pack(size) for size in (8, 12, 16, 24)]
data, module, memory = min((v for v in options if v[2] < 480 * 600 * 4 * len(images)), key=lambda v: len(v[0]) + len(v[1]))
(ROOT / "role-tiles.webp").write_bytes(data)
(ROOT / "role-tiles.js").write_text(module)
print(f"Shared atlas: {len(data)} bytes + {len(module)} map bytes; decoded RGBA {memory} bytes")
