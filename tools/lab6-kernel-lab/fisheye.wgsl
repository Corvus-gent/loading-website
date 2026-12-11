struct Frame {
  width: u32,
  height: u32,
}

@group(0) @binding(0) var<storage, read> source: array<u32>;
@group(0) @binding(1) var<storage, read> lens: array<u32>;
@group(0) @binding(2) var<storage, read_write> output: array<u32>;
@group(0) @binding(3) var<uniform> frame: Frame;

override TILE_X: u32 = 16u;
override TILE_Y: u32 = 8u;

override PIXELS_PER_LANE: u32 = 1u;

fn shade(index: u32) {
  // 19 bits identify one of 872×536 source pixels. The next 9 hold the shade.
  let entry = lens[index];
  let pixel = source[entry & 0x7ffffu];
  let weight = entry >> 19u;
  let rb = (((pixel & 0x00ff00ffu) * weight) >> 8u) & 0x00ff00ffu;
  let green = (((pixel & 0x0000ff00u) * weight) >> 8u) & 0x0000ff00u;
  output[index] = 0xff000000u | rb | green;
}

@compute @workgroup_size(TILE_X, TILE_Y)
fn remap(@builtin(global_invocation_id) id: vec3<u32>) {
  let x = id.x * PIXELS_PER_LANE;
  if (x >= frame.width || id.y >= frame.height) { return; }
  let start = id.y * frame.width + x;
  let end = min(frame.width - x, PIXELS_PER_LANE);
  for (var i = 0u; i < end; i++) {
    shade(start + i);
  }
}

@group(0) @binding(4) var<storage, read> lens4: array<vec4<u32>>;
@group(0) @binding(5) var<storage, read_write> output4: array<vec4<u32>>;

@compute @workgroup_size(TILE_X, TILE_Y)
fn remap4(@builtin(global_invocation_id) id: vec3<u32>) {
  // This entry uses four aligned pixels per vector. The host checks width % 4.
  let row = frame.width / 4u;
  let x = id.x * PIXELS_PER_LANE;
  if (x >= row || id.y >= frame.height) { return; }
  let end = min(row - x, PIXELS_PER_LANE);
  for (var i = 0u; i < end; i++) {
    let index = id.y * row + x + i;
    let entry = lens4[index];
    let at = entry & vec4<u32>(0x7ffffu);
    let p = vec4<u32>(source[at.x], source[at.y], source[at.z], source[at.w]);
    let w = entry >> vec4<u32>(19u);
    let rbMask = vec4<u32>(0x00ff00ffu);
    let gMask = vec4<u32>(0x0000ff00u);
    let rb = (((p & rbMask) * w) >> vec4<u32>(8u)) & rbMask;
    let green = (((p & gMask) * w) >> vec4<u32>(8u)) & gMask;
    output4[index] = vec4<u32>(0xff000000u) | rb | green;
  }
}
