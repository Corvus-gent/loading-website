// One persistent worker encodes every candidate rectangle in a GIF build.
use std::io::{self, BufReader, BufWriter, Read, Write};

#[derive(Default)]
struct Bits {
    bytes: Vec<u8>,
    pending: u32,
    used: u8,
}

impl Bits {
    fn emit(&mut self, code: u16, width: u8) {
        self.pending |= u32::from(code) << self.used;
        self.used += width;
        while self.used >= 8 {
            self.bytes.push(self.pending as u8);
            self.pending >>= 8;
            self.used -= 8;
        }
    }
}

fn encode<const MINIMUM: u8>(pixels: &[u8]) -> Vec<u8> {
    let minimum = MINIMUM;
    let alphabet = 1usize << MINIMUM;
    let clear = alphabet as u16;
    // The small CRT palette lets (prefix, pixel) address a dense table directly.
    let mut table = vec![0u16; 4096 * alphabet];
    let mut next = clear + 2;
    let mut width = minimum + 1;
    let mut bits = Bits::default();
    bits.emit(clear, width);
    let mut prefix = u16::from(pixels[0]);
    // A flat background dominates terminal frames. Its LZW entries form a
    // chain (one, two, three ... background pixels). Jump directly to an
    // existing phrase while keeping the ordinary dictionary and emitted codes.
    let background = pixels[0];
    let mut runs = vec![u16::from(background)];
    let mut position = 1;
    let mut run_end = 0;
    while position < pixels.len() {
        let mut extend_run = false;
        if prefix == u16::from(background) && pixels[position] == background {
            if position >= run_end {
                run_end = position + pixels[position..].iter()
                    .position(|&pixel| pixel != background).unwrap_or(pixels.len()-position);
            }
            let length = runs.len().min(run_end - position + 1);
            prefix = runs[length - 1];
            position += length - 1;
            if position == pixels.len() { break; }
            extend_run = position < run_end;
        }
        let pixel = pixels[position];
        position += 1;
        let slot = usize::from(prefix) * alphabet + usize::from(pixel);
        if table[slot] != 0 {
            prefix = table[slot];
            continue;
        }
        bits.emit(prefix, width);
        if next == 1 << width && width < 12 {
            width += 1;
        }
        if next == 4096 {
            bits.emit(clear, width);
            table.fill(0);
            runs.truncate(1);
            next = clear + 2;
            width = minimum + 1;
        } else {
            if extend_run { runs.push(next); }
            table[slot] = next;
            next += 1;
        }
        prefix = u16::from(pixel);
    }
    bits.emit(prefix, width);
    if next == 1 << width && width < 12 {
        width += 1;
    }
    bits.emit(clear + 1, width);
    if bits.used != 0 {
        bits.bytes.push(bits.pending as u8);
    }

    let mut blocks = vec![minimum];
    for block in bits.bytes.chunks(255) {
        blocks.push(block.len() as u8);
        blocks.extend_from_slice(block);
    }
    blocks.push(0);
    blocks
}

fn main() -> io::Result<()> {
    let mut input = BufReader::new(io::stdin().lock());
    let mut output = BufWriter::new(io::stdout().lock());
    let mut minimum = [0];
    while input.read(&mut minimum)? != 0 {
        let mut size = [0; 4];
        input.read_exact(&mut size)?;
        let mut pixels = vec![0; u32::from_le_bytes(size) as usize];
        input.read_exact(&mut pixels)?;
        if !(2..=8).contains(&minimum[0]) || pixels.is_empty()
            || pixels.iter().any(|&p| u16::from(p) >= 1u16 << minimum[0]) {
            return Err(io::Error::new(io::ErrorKind::InvalidData, "invalid palette or patch"));
        }
        // Specialize the dictionary stride so the inner loop uses a constant shift.
        let block = match minimum[0] {
            2 => encode::<2>(&pixels),
            3 => encode::<3>(&pixels),
            4 => encode::<4>(&pixels),
            5 => encode::<5>(&pixels),
            6 => encode::<6>(&pixels),
            7 => encode::<7>(&pixels),
            8 => encode::<8>(&pixels),
            _ => unreachable!(),
        };
        output.write_all(&(block.len() as u32).to_le_bytes())?;
        output.write_all(&block)?;
        output.flush()?;
    }
    Ok(())
}
