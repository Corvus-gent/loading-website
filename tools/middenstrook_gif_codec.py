"""GIF-compatible temporal compression for a fixed-color terminal canvas."""
from math import lcm
from struct import error as struct_error, pack, unpack
from subprocess import PIPE, Popen
from threading import Event, Timer

from PIL import Image, ImageChops


def python_lzw(pixels, minimum_bits):
    """Emit GIF LZW codes in least-significant-bit order."""
    clear = 1 << minimum_bits
    first = clear + 2
    table = {}
    next_code = first
    bits = minimum_bits + 1
    pending = 0
    used = 0
    output = bytearray()

    def emit(code):
        nonlocal pending, used
        pending |= code << used
        used += bits
        while used >= 8:
            output.append(pending & 255)
            pending >>= 8
            used -= 8

    emit(clear)
    prefix = pixels[0]
    for pixel in pixels[1:]:
        key = (prefix << 8) | pixel
        match = table.get(key)
        if match is not None:
            prefix = match
            continue
        emit(prefix)
        if next_code > (1 << bits) - 1 and bits < 12:
            bits += 1
        if next_code == 4096:
            emit(clear)
            table.clear()
            next_code = first
            bits = minimum_bits + 1
        else:
            table[key] = next_code
            next_code += 1
        prefix = pixel

    emit(prefix)
    if next_code > (1 << bits) - 1 and bits < 12:
        bits += 1
    emit(clear + 1)
    if used:
        output.append(pending)
    return bytes([minimum_bits]) + b"".join(
        bytes([len(block)]) + block for start in range(0, len(output), 255)
        if (block := output[start:start + 255])
    ) + b"\0"


def encode_gif(frames, durations, *, executable, palette, cell, scanline_period, margin):
    with Popen([executable], stdin=PIPE, stdout=PIPE) as worker:
        def lzw(pixels, minimum_bits):
            worker.stdin.write(pack("<BI", minimum_bits, len(pixels)))
            worker.stdin.write(pixels)
            worker.stdin.flush()
            size, = unpack("<I", worker.stdout.read(4))
            if not 0 < size <= len(pixels) * 2 + 16:
                raise EOFError("Rust encoder returned an invalid patch size")
            block = worker.stdout.read(size)
            if len(block) != size:
                raise EOFError("Rust encoder returned a truncated patch")
            return block

        # Bound both startup and pipe I/O, including a worker that never answers.
        timed_out = Event()

        def terminate():
            timed_out.set()
            worker.kill()

        deadline = Timer(2, terminate)
        deadline.start()
        try:
            data = encode_frames(frames, durations, palette, cell, scanline_period, margin, lzw)
            worker.stdin.close()
            if worker.wait():
                raise EOFError("Rust encoder exited unsuccessfully")
            return data
        except (OSError, EOFError, struct_error) as error:
            if timed_out.is_set():
                raise TimeoutError("Rust encoder exceeded its runtime budget") from error
            raise
        finally:
            deadline.cancel()
            if worker.poll() is None:
                worker.kill()


def encode_frames(frames, durations, palette, cell, scanline_period, margin, lzw):
    width, height = frames[0].size
    transparent = len(palette) // 3
    minimum_bits = max(2, transparent.bit_length())
    palette_size = 1 << minimum_bits
    header = b"GIF89a" + pack("<HHBBB", width, height, 0x80 | (minimum_bits - 1), 0, 0)
    header += bytes(palette).ljust(palette_size * 3, b"\0")
    header += b"!\xff\x0bNETSCAPE2.0\x03\x01\0\0\0"

    def record(image, box, delay, sparse=False):
        left, top, right, bottom = box
        flags = 0x04 | int(sparse)  # Keep the previous composite for delta frames.
        control = b"!\xf9\x04" + pack("<BHB", flags, delay // 10, transparent) + b"\0"
        descriptor = b"," + pack("<HHHHB", left, top, right - left, bottom - top, 0)
        return control + descriptor + lzw(image.tobytes(), minimum_bits)

    def align(start, stop, step, limit):
        return (max(0, margin + (start - margin) // step * step),
                min(limit, margin + (stop - margin + step - 1) // step * step))

    unique = []
    for frame, delay in zip(frames, durations):
        indices = Image.frombytes("L", frame.size, frame.tobytes())
        if unique and unique[-1][0].tobytes() == indices.tobytes():
            previous, hold = unique[-1]
            unique[-1] = (previous, hold + delay)
        else:
            unique.append((indices, delay))

    first, delay = unique[0]
    data = [header, record(first, (0, 0, width, height), delay)]
    previous = first
    for current, delay in unique[1:]:
        difference = ImageChops.difference(current, previous)
        box = difference.getbbox()
        mask = difference.point([0] + [255] * 255)
        sparse = Image.composite(current, Image.new("L", current.size, transparent), mask)
        left, top, right, bottom = box
        x1, x2 = align(left, right, cell[0], width)
        y1, y2 = align(top, bottom, lcm(cell[1], scanline_period), height)
        aligned = (x1, y1, x2, y2)
        candidates = [
            record(current.crop(box), box, delay),
            record(sparse.crop(box), box, delay, sparse=True),
        ]
        if aligned != box:
            candidates.append(record(sparse.crop(aligned), aligned, delay, sparse=True))
        data.append(min(candidates, key=len))
        previous = current
    return b"".join(data) + b";"
