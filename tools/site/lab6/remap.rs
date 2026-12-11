#![no_std]

use core::panic::PanicInfo;

#[panic_handler]
fn panic(_: &PanicInfo<'_>) -> ! {
    core::arch::wasm32::unreachable()
}

// The JS adapter allocates separate aligned buffers in Wasm linear memory.
// Each map value is an aligned byte offset into source, and shade is 0..=256.
#[no_mangle]
pub unsafe extern "C" fn remap(
    source: *const u8,
    map: *const u32,
    shade: *const u16,
    output: *mut u32,
    pixels: usize,
) {
    for index in 0..pixels {
        let rgba = *source.add(*map.add(index) as usize).cast::<u32>();
        let weight = u32::from(*shade.add(index));
        let rb = (((rgba & 0x00ff00ff) * weight) >> 8) & 0x00ff00ff;
        let green = (((rgba & 0x0000ff00) * weight) >> 8) & 0x0000ff00;
        *output.add(index) = 0xff000000 | rb | green;
    }
}
