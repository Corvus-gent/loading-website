#![no_std]

#[cfg(target_feature = "simd128")]
use core::arch::wasm32::*;
use core::panic::PanicInfo;

#[panic_handler]
fn panic(_: &PanicInfo<'_>) -> ! {
    core::arch::wasm32::unreachable()
}

fn shade(pixel: u32, weight: u32) -> u32 {
    let rb = (((pixel & 0x00ff00ff) * weight) >> 8) & 0x00ff00ff;
    let green = (((pixel & 0x0000ff00) * weight) >> 8) & 0x0000ff00;
    0xff000000 | rb | green
}

// The host supplies disjoint, aligned buffers and checks map indices against the source length.
#[no_mangle]
pub unsafe extern "C" fn remap(
    source: *const u32,
    map: *const u32,
    weights: *const u16,
    output: *mut u32,
    pixels: usize,
) {
    let mut i = 0;
    #[cfg(target_feature = "simd128")]
    while pixels - i >= 4 {
        // Wasm SIMD has no gather. Fetch four pixels by index, then shade and store all lanes.
        let rgba = u32x4(
            *source.add(*map.add(i) as usize),
            *source.add(*map.add(i + 1) as usize),
            *source.add(*map.add(i + 2) as usize),
            *source.add(*map.add(i + 3) as usize),
        );
        let weight = u32x4(
            u32::from(*weights.add(i)),
            u32::from(*weights.add(i + 1)),
            u32::from(*weights.add(i + 2)),
            u32::from(*weights.add(i + 3)),
        );
        let rb = u32x4_splat(0x00ff00ff);
        let green = u32x4_splat(0x0000ff00);
        let rgb = v128_or(
            v128_and(u32x4_shr(i32x4_mul(v128_and(rgba, rb), weight), 8), rb),
            v128_and(
                u32x4_shr(i32x4_mul(v128_and(rgba, green), weight), 8),
                green,
            ),
        );
        v128_store(output.add(i).cast(), v128_or(rgb, u32x4_splat(0xff000000)));
        i += 4;
    }
    while i < pixels {
        *output.add(i) = shade(
            *source.add(*map.add(i) as usize),
            u32::from(*weights.add(i)),
        );
        i += 1;
    }
}
