"""Paint the shared ANSI frames into a fixed-cell, indexed Pillow canvas."""
import json
import os
import re
import sys
import unicodedata
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageSequence

from middenstrook_gif_codec import encode_gif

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


def main():
    source = json.load(sys.stdin)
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
    images[0].save(output, format="GIF", save_all=True, append_images=images[1:],
                   duration=durations, loop=0, optimize=True)
    baseline = output.getvalue()
    candidate = encode_gif(images, durations, palette=PALETTE, cell=(CELL_W, CELL_H),
                           scanline_period=SCANLINE_PERIOD, margin=MARGIN)
    data = min(baseline, candidate, key=len)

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
    print(f"CRT codec: {len(candidate):,} bytes; Pillow baseline: {len(baseline):,} bytes")
    if len(data) > 35_898:
        raise ValueError(f"GIF exceeds 40% of the previous 89,745-byte GIF ({len(data)} bytes)")
    Path(sys.argv[1]).write_bytes(data)
    print(f"middenstrook.gif: {len(data):,} bytes")


if __name__ == "__main__":
    main()
