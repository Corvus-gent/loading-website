"""Paint the shared ANSI frames into a fixed-cell, indexed Pillow canvas."""
import json
import os
import re
import sys
import unicodedata
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

CELL_W, CELL_H = 8, 15
MARGIN = 12
COLORS = [
    "#05070b", "#626888", "#ff466d", "#8dff8d", "#ffe587",
    "#6989ff", "#ff69e8", "#68f8ff", "#efffff",
]
RGB = [tuple(bytes.fromhex(color[1:])) for color in COLORS]
PALETTE = [channel for rgb in RGB + [tuple(round(c * .76) for c in rgb) for rgb in RGB]
           for channel in rgb]
MONO = ImageFont.truetype(os.getenv("MIDDENSTROOK_MONO_FONT", "DejaVuSansMono.ttf"), 13)
CJK = ImageFont.truetype(os.getenv("MIDDENSTROOK_CJK_FONT", "NotoSansCJK-Regular.ttc"), 14)


def draw_frame(frame, columns, rows, glyphs):
    size = (columns * CELL_W + MARGIN * 2, rows * CELL_H + MARGIN * 2)
    image = Image.new("P", size, 0)
    image.putpalette(PALETTE)
    draw = ImageDraw.Draw(image)
    for y in range(1, size[1], 3):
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
                        ImageDraw.Draw(mask).text((advance // 2, 12), char, font=font, anchor="ms", fill=1)
                        glyphs[char] = [(gx, gy) for gy in range(CELL_H) for gx in range(advance)
                                        if mask.getpixel((gx, gy))]
                    for gx, gy in glyphs[char]:
                        shade = len(RGB) if (y + gy) % 3 == 1 else 0
                        image.putpixel((x + gx, y + gy), color + shade)
                x += advance
        if x != MARGIN + columns * CELL_W:
            raise ValueError(f"Row {row + 1} has incorrect terminal width")
    return image


def main():
    source = json.load(sys.stdin)
    glyphs = {}
    images = [draw_frame(frame, source["columns"], source["rows"], glyphs)
              for frame in source["frames"]]
    milliseconds = [round(index * 100 / source["fps"]) * 10
                    for index in range(len(images) + 1)]
    durations = [end - start for start, end in zip(milliseconds, milliseconds[1:])]
    output = BytesIO()
    images[0].save(output, format="GIF", save_all=True, append_images=images[1:],
                   duration=durations, loop=0, optimize=True)
    data = output.getvalue()
    if len(data) >= 2_000_000:
        raise ValueError(f"GIF exceeds the 2 MB budget ({len(data)} bytes)")
    Path(sys.argv[1]).write_bytes(data)
    print(f"middenstrook.gif: {len(data):,} bytes")


if __name__ == "__main__":
    main()
