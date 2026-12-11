use std::{collections::HashMap, error::Error, fs, io::BufWriter, path::PathBuf, process::Command};

fn indexed_png(
    file: &std::path::Path,
    width: u32,
    height: u32,
    rgba: &[u8],
) -> Result<(), Box<dyn Error>> {
    let mut ids = HashMap::new();
    let mut palette = Vec::new();
    let mut alpha = Vec::new();
    let mut pixels = Vec::with_capacity(rgba.len() / 4);
    for pixel in rgba.chunks_exact(4) {
        let color = if pixel[3] == 0 {
            [0; 4]
        } else {
            pixel.try_into()?
        };
        let next = ids.len();
        let id = *ids.entry(color).or_insert(next);
        if id > 255 {
            return Err("The door atlas exceeds 256 colours".into());
        }
        if next == id {
            palette.extend_from_slice(&color[..3]);
            alpha.push(color[3]);
        }
        pixels.push(id as u8);
    }
    let mut png = png::Encoder::new(BufWriter::new(fs::File::create(file)?), width, height);
    png.set_color(png::ColorType::Indexed);
    png.set_palette(palette);
    png.set_trns(alpha);
    png.set_compression(png::Compression::Best);
    png.write_header()?.write_image_data(&pixels)?;
    Ok(())
}

fn poster(source: &[u8], width: usize, height: usize, focus_y: f64) -> Vec<u8> {
    let mut output = Vec::with_capacity(width * height * 16);
    for y in 0..height * 2 {
        for x in 0..width * 2 {
            let dx = (x as f64 + 0.5) * 0.5 - width as f64 * 0.5;
            let dy = (y as f64 + 0.5) * 0.5 - focus_y;
            let m = 0.78 * (1.0 + 0.42 * (dx * dx + dy * dy) / 25600.0);
            let sx = ((218.0 + dx * m) * 2.0).floor().clamp(0.0, 871.0) as usize;
            let sy = ((136.0 + dy * m) * 2.0).floor().clamp(0.0, 535.0) as usize;
            let distance = dx.hypot(dy) / (width as f64 / 2.0);
            let v = ((distance - 0.65) / 0.7).clamp(0.0, 1.0);
            let shade = (256.0 * (1.0 - 0.45 * v * v * (3.0 - 2.0 * v))).round() as u16;
            let start = (sy * 872 + sx) * 4;
            output.extend(
                source[start..start + 3]
                    .iter()
                    .map(|&c| (u16::from(c) * shade >> 8) as u8),
            );
            output.push(255);
        }
    }
    output
}

fn main() -> Result<(), Box<dyn Error>> {
    let mut args = std::env::args_os().skip(1);
    let work = PathBuf::from(args.next().ok_or("Expected a scratch directory")?);
    let font = args.next();
    if let Some(font) = font {
        let output = work.join("dotgothic16.woff2");
        if !Command::new("pyftsubset")
            .arg(font)
            .args(["--text=麻雀館研究室會員六大順發福LAB 6", "--flavor=woff2"])
            .arg(format!("--output-file={}", output.display()))
            .status()?
            .success()
        {
            return Err("DotGothic16 subsetting failed".into());
        }
    }
    if !Command::new("node")
        .arg("tools/lab6-bake/capture.mjs")
        .arg(&work)
        .status()?
        .success()
    {
        return Err("Reference rasterization failed".into());
    }
    let atlas = fs::read(work.join("atlas.rgba"))?;
    if atlas.len() != 936 * 1288 * 4 {
        return Err("Unexpected atlas raster dimensions".into());
    }
    let atlas_png = work.join("atlas.png");
    indexed_png(&atlas_png, 936, 1288, &atlas)?;
    if fs::metadata(atlas_png)?.len() >= 40_000 {
        return Err("The door atlas exceeds 40 KB".into());
    }
    for (name, width, height, fy) in [("wide", 320, 180, 96.0), ("narrow", 200, 236, 124.0)] {
        let source = fs::read(work.join("source.rgba"))?;
        if source.len() != 872 * 536 * 4 {
            return Err("Unexpected poster source dimensions".into());
        }
        let rgba = poster(&source, width, height, fy);
        let reference = fs::read(work.join(format!("{name}.rgba")))?;
        if rgba != reference {
            return Err(format!("Rust poster pixels differ from reference: {name}").into());
        }
        fs::write(work.join(format!("rust-{name}.rgba")), rgba)?;
    }
    if !Command::new("node")
        .arg("tools/lab6-bake/finish.mjs")
        .arg(&work)
        .status()?
        .success()
    {
        return Err("Poster PNG encoding failed".into());
    }
    Ok(())
}
